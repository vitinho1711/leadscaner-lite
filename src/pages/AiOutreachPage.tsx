import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Star,
} from 'lucide-react';
import { InstagramIcon } from '../components/ui/Icons';
import { useApp } from '../context/AppContext';
import { ApiError, generateAiOutreach } from '../lib/api';
import { OUTREACH_TYPE_META, SOURCE_LABELS, STAGE_MAP } from '../lib/constants';
import { buildInstagramUrl, buildWhatsAppUrl, formatDateTime } from '../lib/utils';
import type { OutreachMessageType } from '../types';

const PRIMARY_TYPES: OutreachMessageType[] = [
  'curiosidade',
  'problema_oportunidade',
  'consultiva',
  'follow_up_1',
  'follow_up_2',
];

export const AiOutreachPage: React.FC = () => {
  const {
    leads,
    conversations,
    outreachMessages,
    integrations,
    selectedLeadIdForAi,
    setSelectedLeadIdForAi,
    saveOutreachMessages,
    markOutreachUsed,
    addConversation,
    updateLead,
    setActivePage,
    showToast,
  } = useApp();

  const [leadSearch, setLeadSearch] = useState('');
  const [onlyWithoutSite, setOnlyWithoutSite] = useState(false);
  const [customContext, setCustomContext] = useState('');

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingKeyError, setMissingKeyError] = useState(false);

  // Editable draft map for current generated/loaded messages
  const [drafts, setDrafts] = useState<Partial<Record<OutreachMessageType, { id?: string; text: string }>>>({});
  const [opportunitySummary, setOpportunitySummary] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredLeads = useMemo(() => {
    return leads
      .filter((l) => {
        if (onlyWithoutSite && l.has_website) return false;
        if (leadSearch.trim()) {
          const q = leadSearch.toLowerCase();
          return (
            l.company_name.toLowerCase().includes(q) ||
            (l.niche || '').toLowerCase().includes(q) ||
            (l.city || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.has_website !== b.has_website) return a.has_website ? 1 : -1;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [leads, leadSearch, onlyWithoutSite]);

  useEffect(() => {
    if (!selectedLeadIdForAi && filteredLeads.length > 0) {
      setSelectedLeadIdForAi(filteredLeads[0].id);
    }
  }, [selectedLeadIdForAi, filteredLeads, setSelectedLeadIdForAi]);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadIdForAi) || null,
    [leads, selectedLeadIdForAi]
  );

  const leadConversations = useMemo(
    () => (selectedLead ? conversations.filter((c) => c.lead_id === selectedLead.id) : []),
    [conversations, selectedLead]
  );

  const savedLeadOutreach = useMemo(
    () => (selectedLead ? outreachMessages.filter((m) => m.lead_id === selectedLead.id) : []),
    [outreachMessages, selectedLead]
  );

  // Sync latest saved messages for the selected lead
  useEffect(() => {
    if (!selectedLead) {
      setDrafts({});
      setOpportunitySummary(null);
      return;
    }

    const latestByType: Partial<Record<OutreachMessageType, { id?: string; text: string }>> = {};
    let latestOpportunity: string | null = null;

    for (const msg of savedLeadOutreach) {
      if (!latestByType[msg.message_type]) {
        latestByType[msg.message_type] = { id: msg.id, text: msg.content };
      }
      if (!latestOpportunity && msg.opportunity_summary) {
        latestOpportunity = msg.opportunity_summary;
      }
    }

    setDrafts(latestByType);
    setOpportunitySummary(latestOpportunity);
    setErrorMsg(null);
    setMissingKeyError(false);
  }, [selectedLead, savedLeadOutreach]);

  const handleGenerate = async () => {
    if (!selectedLead) return;
    setGenerating(true);
    setErrorMsg(null);
    setMissingKeyError(false);

    try {
      const bundle = await generateAiOutreach({
        lead: selectedLead,
        conversations: leadConversations,
        customContext: customContext.trim() || undefined,
      });

      const saved = await saveOutreachMessages(
        selectedLead.id,
        PRIMARY_TYPES.map((type) => ({
          message_type: type,
          opportunity_summary: bundle.opportunity_summary,
          content: bundle.messages[type as keyof typeof bundle.messages],
          ai_provider: `${bundle.provider}:${bundle.model}`,
        }))
      );

      const nextDrafts: Partial<Record<OutreachMessageType, { id?: string; text: string }>> = {};
      for (const row of saved) {
        nextDrafts[row.message_type] = { id: row.id, text: row.content };
      }
      setDrafts(nextDrafts);
      setOpportunitySummary(bundle.opportunity_summary);
      showToast('5 mensagens personalizadas geradas com IA.', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MISSING_API_KEY') {
        setMissingKeyError(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar abordagens.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async (key: OutreachMessageType, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showToast('Mensagem copiada para a área de transferência.', 'success');
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleMarkSent = async (
    _key: OutreachMessageType,
    channel: 'whatsapp' | 'instagram',
    text: string,
    messageId?: string
  ) => {
    if (!selectedLead || !text.trim()) return;
    try {
      await addConversation({
        lead_id: selectedLead.id,
        channel,
        direction: 'outbound',
        message: text,
      });
      if (messageId) {
        await markOutreachUsed(messageId);
      }
      if (selectedLead.status === 'novo_lead' || selectedLead.status === 'qualificado') {
        await updateLead(selectedLead.id, { status: 'abordagem_enviada' });
      }
      showToast('Contato registrado no histórico e etapa atualizada no CRM.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao registrar envio.', 'error');
    }
  };

  const handleOpenWhatsApp = async (key: OutreachMessageType, text: string, messageId?: string) => {
    if (!selectedLead) return;
    const url = buildWhatsAppUrl(selectedLead.phone, text);
    if (!url) {
      showToast('Este lead não possui telefone cadastrado.', 'error');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    await handleMarkSent(key, 'whatsapp', text, messageId);
  };

  const handleOpenInstagram = async (key: OutreachMessageType, text: string, messageId?: string) => {
    if (!selectedLead) return;
    const url = buildInstagramUrl(selectedLead.instagram_username || selectedLead.instagram_url);
    if (!url) {
      showToast('Este lead não possui Instagram cadastrado.', 'error');
      return;
    }
    await navigator.clipboard.writeText(text);
    window.open(url, '_blank', 'noopener,noreferrer');
    await handleMarkSent(key, 'instagram', text, messageId);
    showToast('Mensagem copiada e perfil aberto no Instagram.', 'info');
  };

  const hasGenerated = PRIMARY_TYPES.some((t) => Boolean(drafts[t]?.text));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
            Gerador de Abordagens com IA
          </h1>
          <p className="text-sm text-[#9299A3] mt-1">
            Analisa os dados reais da empresa e cria 5 mensagens humanas focadas em oferecer uma
            prévia gratuita do site.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs">
          <span
            className={`h-2 w-2 rounded-full ${
              integrations.ai.configured ? 'bg-[#4BA36E]' : 'bg-[#C5A46D]'
            }`}
          />
          <span className="text-[#9299A3]">
            Provedor IA:{' '}
            <strong className="text-[#F5F5F5] uppercase">
              {integrations.ai.provider || 'Não configurado'}
            </strong>
          </span>
        </div>
      </div>

      {/* Missing AI Key Notice */}
      {(!integrations.ai.configured || missingKeyError) && (
        <div className="rounded-xl border border-[#C5A46D]/35 bg-[#C5A46D]/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#C5A46D] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-[#F5F5F5]">
                Configure <code className="text-[#E5C996]">OPENAI_API_KEY</code> ou{' '}
                <code className="text-[#E5C996]">GEMINI_API_KEY</code>
              </p>
              <p className="text-xs text-[#9299A3] mt-1">
                Adicione uma chave de API de IA em Configurações para gerar análises e abordagens
                personalizadas em tempo real.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('settings')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] shrink-0 self-start sm:self-auto"
          >
            <Settings className="h-3.5 w-3.5" />
            Configurar IA
          </button>
        </div>
      )}

      {leads.length === 0 ? (
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-10 text-center">
          <p className="text-sm font-medium text-[#F5F5F5]">
            Cadastre ou importe leads primeiro para gerar abordagens
          </p>
          <p className="text-xs text-[#9299A3] mt-1">
            A IA utiliza os dados reais da empresa cadastrada no CRM (nome, nicho, cidade,
            avaliações ou bio).
          </p>
          <div className="flex items-center justify-center gap-2.5 mt-4">
            <button
              type="button"
              onClick={() => setActivePage('google-maps')}
              className="rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C]"
            >
              Prospectar no Google Maps
            </button>
            <button
              type="button"
              onClick={() => setActivePage('instagram')}
              className="rounded-lg border border-[#262A30] bg-[#090A0C] px-4 py-2 text-xs font-medium text-[#F5F5F5]"
            >
              Cadastrar do Instagram
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left column: Lead Picker */}
          <div className="lg:col-span-4 rounded-xl border border-[#262A30] bg-[#14161A] overflow-hidden">
            <div className="p-4 border-b border-[#262A30] space-y-2.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#9299A3] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                  placeholder="Filtrar leads..."
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] pl-8 pr-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#9299A3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyWithoutSite}
                  onChange={(e) => setOnlyWithoutSite(e.target.checked)}
                  className="rounded border-[#343A43] accent-[#C5A46D]"
                />
                Apenas empresas sem site
              </label>
            </div>

            <div className="max-h-[580px] overflow-y-auto divide-y divide-[#262A30]">
              {filteredLeads.map((lead) => {
                const active = selectedLead?.id === lead.id;
                const stage = STAGE_MAP[lead.status];
                return (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => setSelectedLeadIdForAi(lead.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      active ? 'bg-[#C5A46D]/10' : 'hover:bg-[#1A1D23]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[#F5F5F5] truncate">
                        {lead.company_name}
                      </p>
                      {!lead.has_website && (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996] shrink-0">
                          Sem site
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#9299A3] mt-1 truncate">
                      {[lead.niche, lead.city].filter(Boolean).join(' • ') ||
                        SOURCE_LABELS[lead.source]}
                    </p>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-[11px] text-[#68707C]">{stage.label}</span>
                      {lead.google_rating !== null && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-[#C5A46D]">
                          <Star className="h-3 w-3 fill-current" />
                          {lead.google_rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right column: Lead Context + Generator + 5 Messages */}
          <div className="lg:col-span-8 space-y-4">
            {selectedLead && (
              <>
                {/* Selected Lead Context Card */}
                <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-semibold text-[#F5F5F5]">
                          {selectedLead.company_name}
                        </h2>
                        {!selectedLead.has_website && (
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996]">
                            Sem site — Alta oportunidade
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#9299A3] mt-1">
                        {[
                          selectedLead.niche,
                          selectedLead.city
                            ? `${selectedLead.city}${selectedLead.state ? `, ${selectedLead.state}` : ''}`
                            : null,
                          selectedLead.phone,
                          selectedLead.instagram_username
                            ? `@${selectedLead.instagram_username}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                      {selectedLead.instagram_bio && (
                        <p className="text-xs text-[#9299A3] mt-2 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2">
                          <span className="text-[#68707C]">Bio:</span> {selectedLead.instagram_bio}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={generating}
                        onClick={handleGenerate}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#C5A46D] px-4 py-2.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] transition-colors disabled:opacity-50"
                      >
                        {generating ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Analisando lead...
                          </>
                        ) : hasGenerated ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" />
                            Gerar novamente
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Gerar abordagem
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#9299A3] mb-1">
                      Contexto opcional para a IA (ex: seu nome, detalhe observado no perfil)
                    </label>
                    <input
                      type="text"
                      value={customContext}
                      onChange={(e) => setCustomContext(e.target.value)}
                      placeholder="Ex: Meu nome é Rafael. Observei que respondem rápido no Instagram."
                      className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                    />
                  </div>

                  {errorMsg && !missingKeyError && (
                    <div className="rounded-lg border border-[#B55D5D]/40 bg-[#B55D5D]/10 px-3.5 py-2.5 text-xs text-[#DF9494]">
                      {errorMsg}
                    </div>
                  )}
                </div>

                {/* Opportunity Summary */}
                {opportunitySummary && (
                  <div className="rounded-xl border border-[#C5A46D]/30 bg-[#14161A] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A46D]">
                      Oportunidade comercial identificada
                    </p>
                    <p className="text-sm text-[#F5F5F5] mt-1.5 leading-relaxed">
                      {opportunitySummary}
                    </p>
                  </div>
                )}

                {/* 5 Message Cards */}
                <div className="space-y-3.5">
                  {PRIMARY_TYPES.map((type) => {
                    const meta = OUTREACH_TYPE_META[type];
                    const draft = drafts[type];
                    const text = draft?.text || '';

                    return (
                      <div
                        key={type}
                        className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-[#F5F5F5]">{meta.title}</h3>
                            <p className="text-xs text-[#9299A3] mt-0.5">{meta.subtitle}</p>
                          </div>
                          {text && (
                            <span className="text-[11px] text-[#68707C] tabular-nums shrink-0">
                              {text.length} caracteres
                            </span>
                          )}
                        </div>

                        <textarea
                          rows={3}
                          value={text}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [type]: { ...prev[type], text: e.target.value },
                            }))
                          }
                          placeholder='Clique em "Gerar abordagem" acima ou escreva manualmente sua mensagem...'
                          className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2.5 text-sm text-[#F5F5F5] placeholder:text-[#68707C] leading-relaxed focus:border-[#C5A46D] focus:outline-none"
                        />

                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              disabled={!text.trim()}
                              onClick={() => handleCopy(type, text)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] disabled:opacity-40"
                            >
                              {copiedKey === type ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[#7FD4A0]" />
                                  Copiada
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5 text-[#9299A3]" />
                                  Copiar mensagem
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={!text.trim() || !selectedLead.phone}
                              onClick={() => handleOpenWhatsApp(type, text, draft?.id)}
                              title={
                                selectedLead.phone
                                  ? 'Abrir WhatsApp com esta mensagem'
                                  : 'Lead sem telefone cadastrado'
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#4BA36E]/60 disabled:opacity-40"
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-[#7FD4A0]" />
                              Abrir WhatsApp
                            </button>

                            <button
                              type="button"
                              disabled={
                                !text.trim() ||
                                (!selectedLead.instagram_username && !selectedLead.instagram_url)
                              }
                              onClick={() => handleOpenInstagram(type, text, draft?.id)}
                              title={
                                selectedLead.instagram_username || selectedLead.instagram_url
                                  ? 'Copiar mensagem e abrir Instagram'
                                  : 'Lead sem Instagram cadastrado'
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#C5A46D]/60 disabled:opacity-40"
                            >
                              <InstagramIcon className="h-3.5 w-3.5 text-[#C5A46D]" />
                              Abrir Instagram
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={!text.trim()}
                            onClick={() =>
                              handleMarkSent(
                                type,
                                selectedLead.phone ? 'whatsapp' : 'instagram',
                                text,
                                draft?.id
                              )
                            }
                            className="inline-flex items-center gap-1.5 text-xs text-[#9299A3] hover:text-[#C5A46D] disabled:opacity-40"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Registrar envio no CRM
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Recent history note */}
                {leadConversations.length > 0 && (
                  <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-4">
                    <p className="text-xs font-medium text-[#9299A3] mb-2">
                      Último contato registrado com {selectedLead.company_name} (
                      {formatDateTime(leadConversations[0].sent_at)})
                    </p>
                    <p className="text-xs text-[#F5F5F5] line-clamp-2">
                      {leadConversations[0].message}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
