import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  Copy,
  FileText,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { InstagramIcon } from '../components/ui/Icons';
import { useApp } from '../context/AppContext';
import {
  ApiError,
  fetchWhatsAppQrStatus,
  generateAiOutreach,
  sendWhatsAppMessageApi,
} from '../lib/api';
import { SOURCE_LABELS, STAGE_MAP } from '../lib/constants';
import {
  EXAMPLE_MESSAGE_TEMPLATES,
  getSavedMessageTemplate,
  MESSAGE_TEMPLATE_VARIABLES,
  saveMessageTemplate,
} from '../lib/messageTemplate';
import { buildInstagramUrl, buildWhatsAppUrl, formatDateTime } from '../lib/utils';
import type { AlphaApproachItem, AlphaApproachKey, GeneratedOutreachBundle } from '../types';

export const AiOutreachPage: React.FC = () => {
  const {
    leads,
    conversations,
    integrations,
    selectedLeadIdForAi,
    setSelectedLeadIdForAi,
    saveOutreachMessages,
    addConversation,
    updateLead,
    setActivePage,
    showToast,
  } = useApp();

  const [leadSearch, setLeadSearch] = useState('');
  const [onlyWithoutSite, setOnlyWithoutSite] = useState(true);
  const [customContext, setCustomContext] = useState('');
  const [messageTemplate, setMessageTemplate] = useState<string>(() => getSavedMessageTemplate());
  const updateMessageTemplate = (next: string) => {
    setMessageTemplate(next);
    saveMessageTemplate(next);
  };
  const insertTemplateToken = (token: string) => {
    const sep = messageTemplate && !/\s$/.test(messageTemplate) ? ' ' : '';
    updateMessageTemplate(`${messageTemplate}${sep}${token}`);
  };
  const [qrConnected, setQrConnected] = useState(false);

  useEffect(() => {
    fetchWhatsAppQrStatus()
      .then((st) => setQrConnected(st.status === 'connected'))
      .catch(() => setQrConnected(false));
  }, []);

  const canAutoSendWa = qrConnected || integrations.whatsapp.configured;

  const [generating, setGenerating] = useState(false);
  const [sendingCloudKey, setSendingCloudKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingKeyError, setMissingKeyError] = useState(false);

  const [bundlesByLead, setBundlesByLead] = useState<Record<string, GeneratedOutreachBundle>>({});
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

  const currentBundle = selectedLead ? bundlesByLead[selectedLead.id] || null : null;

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
        messageTemplate: messageTemplate.trim() || undefined,
      });

      await saveOutreachMessages(selectedLead.id, [
        {
          message_type: 'curiosidade',
          opportunity_summary: `${bundle.servico_recomendado} | ${bundle.tecnica_escolhida} — ${bundle.oportunidade_identificada}`,
          content: bundle.messages.curiosidade,
          ai_provider: `${bundle.provider}:${bundle.model}`,
        },
        {
          message_type: 'problema_oportunidade',
          opportunity_summary: bundle.oportunidade_identificada,
          content: bundle.messages.problema_oportunidade,
          ai_provider: `${bundle.provider}:${bundle.model}`,
        },
        {
          message_type: 'consultiva',
          opportunity_summary: bundle.melhor_abordagem_justificativa,
          content: bundle.messages.consultiva,
          ai_provider: `${bundle.provider}:${bundle.model}`,
        },
        {
          message_type: 'follow_up_1',
          opportunity_summary: bundle.proximo_passo,
          content: bundle.follow_ups.primeiro,
          ai_provider: `${bundle.provider}:${bundle.model}`,
        },
        {
          message_type: 'follow_up_2',
          opportunity_summary: bundle.proximo_passo,
          content: bundle.follow_ups.segundo,
          ai_provider: `${bundle.provider}:${bundle.model}`,
        },
      ]);

      setBundlesByLead((prev) => ({ ...prev, [selectedLead.id]: bundle }));
      showToast('Diagnóstico ALPHA PROSPECT AI + 5 abordagens + 4 follow-ups gerados.', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MISSING_API_KEY') {
        setMissingKeyError(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar abordagens.');
    } finally {
      setGenerating(false);
    }
  };

  const updateApproachText = (key: AlphaApproachKey, newText: string) => {
    if (!selectedLead || !currentBundle) return;
    setBundlesByLead((prev) => ({
      ...prev,
      [selectedLead.id]: {
        ...currentBundle,
        abordagens: currentBundle.abordagens.map((ab) =>
          ab.key === key
            ? {
                ...ab,
                mensagem: newText,
                palavras: newText.trim().split(/\s+/).filter(Boolean).length,
              }
            : ab
        ),
      },
    }));
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(id);
    showToast('Mensagem copiada para a área de transferência.', 'success');
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleMarkSent = async (channel: 'whatsapp' | 'instagram', text: string) => {
    if (!selectedLead || !text.trim()) return;
    await addConversation({
      lead_id: selectedLead.id,
      channel,
      direction: 'outbound',
      message: text,
    });
    if (selectedLead.status === 'novo_lead' || selectedLead.status === 'qualificado') {
      await updateLead(selectedLead.id, { status: 'abordagem_enviada' });
    }
    showToast('Envio registrado no histórico e etapa atualizada no CRM.', 'success');
  };

  const handleOpenWhatsApp = async (text: string) => {
    if (!selectedLead) return;
    const url = buildWhatsAppUrl(selectedLead.phone, text);
    if (!url) {
      showToast('Este lead não possui telefone cadastrado.', 'error');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    await handleMarkSent('whatsapp', text);
  };

  const handleSendCloudWhatsApp = async (id: string, text: string) => {
    if (!selectedLead?.phone) {
      showToast('Este lead não possui telefone cadastrado.', 'error');
      return;
    }
    setSendingCloudKey(id);
    try {
      await sendWhatsAppMessageApi({ phone: selectedLead.phone, message: text });
      await handleMarkSent('whatsapp', text);
      showToast('Mensagem enviada automaticamente via WhatsApp Cloud API!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro no envio via Cloud API.', 'error');
    } finally {
      setSendingCloudKey(null);
    }
  };

  const handleOpenInstagram = async (text: string) => {
    if (!selectedLead) return;
    const url = buildInstagramUrl(selectedLead.instagram_username || selectedLead.instagram_url);
    if (!url) {
      showToast('Este lead não possui Instagram cadastrado.', 'error');
      return;
    }
    await navigator.clipboard.writeText(text);
    window.open(url, '_blank', 'noopener,noreferrer');
    await handleMarkSent('instagram', text);
    showToast('Mensagem copiada e perfil aberto no Instagram.', 'info');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
              ALPHA PROSPECT AI — Abordagens
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded border border-[#C5A46D]/40 bg-[#C5A46D]/12 text-[#E5C996]">
              ALPHA VORTEX
            </span>
          </div>
          <p className="text-sm text-[#9299A3] mt-1">
            Pesquisa comercial, motor de 20 técnicas, 5 abordagens pontuadas (0–100) e 4 follow-ups
            estratégicos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActivePage('whatsapp-auto')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A46D]/40 bg-[#C5A46D]/10 px-3 py-1.5 text-xs font-medium text-[#E5C996] hover:bg-[#C5A46D]/20"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Ir para WhatsApp Auto
          </button>
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                integrations.ai.configured ? 'bg-[#4BA36E]' : 'bg-[#C5A46D]'
              }`}
            />
            <span className="text-[#9299A3]">
              IA:{' '}
              <strong className="text-[#F5F5F5] uppercase">
                {integrations.ai.provider || 'Pendente'}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {(!integrations.ai.configured || missingKeyError) && (
        <div className="rounded-xl border border-[#C5A46D]/35 bg-[#C5A46D]/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#C5A46D] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-[#F5F5F5]">
                Configure <code className="text-[#E5C996]">GEMINI_API_KEY</code> ou{' '}
                <code className="text-[#E5C996]">OPENAI_API_KEY</code>
              </p>
              <p className="text-xs text-[#9299A3] mt-1">
                Adicione sua chave de IA em Configurações para ativar o motor ALPHA PROSPECT AI.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('settings')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] shrink-0"
          >
            <Settings className="h-3.5 w-3.5" />
            Configurar IA
          </button>
        </div>
      )}

      {leads.length === 0 ? (
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-10 text-center">
          <p className="text-sm font-medium text-[#F5F5F5]">
            Cadastre ou importe leads primeiro para executar o ALPHA PROSPECT AI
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

            <div className="max-h-[620px] overflow-y-auto divide-y divide-[#262A30]">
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

          {/* Right column: ALPHA VORTEX Output */}
          <div className="lg:col-span-8 space-y-4">
            {selectedLead && (
              <>
                <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-semibold text-[#F5F5F5]">
                          {selectedLead.company_name}
                        </h2>
                        {!selectedLead.has_website && (
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996]">
                            Sem site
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
                    </div>

                    <button
                      type="button"
                      disabled={generating}
                      onClick={handleGenerate}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#C5A46D] px-4 py-2.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50 shrink-0"
                    >
                      {generating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          ALPHA AI analisando...
                        </>
                      ) : currentBundle ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          Gerar novamente
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Gerar diagnóstico + 5 abordagens
                        </>
                      )}
                    </button>
                  </div>

                  {/* Estilo / Modelo de Mensagem do Usuário */}
                  <div className="rounded-lg border border-[#262A30] bg-[#090A0C]/80 p-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <FileText className="h-3.5 w-3.5 text-[#C5A46D]" />
                        <span className="text-xs font-medium text-[#F5F5F5]">
                          Estilo / Modelo de Mensagem (gera 5 variações)
                        </span>
                        {messageTemplate.trim() ? (
                          <span className="inline-flex items-center rounded-full border border-[#4BA36E]/40 bg-[#4BA36E]/12 px-2 py-0.5 text-[10px] font-medium text-[#7FD4A0]">
                            Ativo
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-[#262A30] bg-[#14161A] px-2 py-0.5 text-[10px] text-[#9299A3]">
                            Opcional
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {EXAMPLE_MESSAGE_TEMPLATES.map((ex) => (
                          <button
                            key={ex.label}
                            type="button"
                            onClick={() => updateMessageTemplate(ex.text)}
                            className="rounded-md border border-[#262A30] bg-[#14161A] px-2 py-1 text-[10px] text-[#9299A3] hover:border-[#C5A46D]/50 hover:text-[#E5C996] transition-colors"
                          >
                            Ex: {ex.label}
                          </button>
                        ))}
                        {messageTemplate.trim() && (
                          <button
                            type="button"
                            onClick={() => updateMessageTemplate('')}
                            className="inline-flex items-center gap-1 rounded-md border border-[#B55D5D]/35 bg-[#B55D5D]/10 px-2 py-1 text-[10px] text-[#DF9494] hover:bg-[#B55D5D]/20 transition-colors"
                          >
                            <Trash2 className="h-3 w-3" />
                            Limpar
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={3}
                      value={messageTemplate}
                      onChange={(e) => updateMessageTemplate(e.target.value)}
                      placeholder="Cole sua mensagem modelo aqui (ex: Opa, tudo bem? Vi a {empresa} em {cidade}...). O sistema gera 5 variações naturais seguindo o seu estilo e também usa este mesmo modelo no WhatsApp Auto!"
                      className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none leading-relaxed resize-y"
                    />

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] text-[#68707C]">Variáveis opcionais:</span>
                        {MESSAGE_TEMPLATE_VARIABLES.map((v) => (
                          <button
                            key={v.token}
                            type="button"
                            onClick={() => insertTemplateToken(v.token)}
                            title={`Inserir ${v.label}`}
                            className="rounded border border-[#262A30] bg-[#14161A] px-1.5 py-0.5 text-[10px] font-mono text-[#C5A46D] hover:border-[#C5A46D]/60 transition-colors"
                          >
                            +{v.token}
                          </button>
                        ))}
                      </div>
                      <span className="text-[10px] text-[#68707C]">
                        Sincronizado com o WhatsApp Auto
                      </span>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={customContext}
                    onChange={(e) => setCustomContext(e.target.value)}
                    placeholder="Observação extra opcional (ex: Vi que o cardápio deles está só nos destaques do Instagram)"
                    className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />

                  {errorMsg && !missingKeyError && (
                    <div className="rounded-lg border border-[#B55D5D]/40 bg-[#B55D5D]/10 px-3.5 py-2.5 text-xs text-[#DF9494]">
                      {errorMsg}
                    </div>
                  )}
                </div>

                {/* Section 13: Structured ALPHA VORTEX Report */}
                {currentBundle && (
                  <>
                    <div className="rounded-xl border border-[#C5A46D]/35 bg-[#14161A] p-5 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3">
                          <span className="text-[10px] uppercase tracking-wider text-[#9299A3]">
                            Segmento
                          </span>
                          <p className="text-xs font-semibold text-[#F5F5F5] mt-1">
                            {currentBundle.segmento}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3">
                          <span className="text-[10px] uppercase tracking-wider text-[#9299A3]">
                            Serviço recomendado
                          </span>
                          <p className="text-xs font-semibold text-[#C5A46D] mt-1">
                            {currentBundle.servico_recomendado}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3">
                          <span className="text-[10px] uppercase tracking-wider text-[#9299A3]">
                            Técnica escolhida
                          </span>
                          <p className="text-xs font-semibold text-[#F5F5F5] mt-1">
                            {currentBundle.tecnica_escolhida}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5 text-xs leading-relaxed">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#9299A3] font-semibold">
                            Análise (fatos observados vs hipóteses):
                          </span>
                          <p className="text-[#F5F5F5] mt-0.5">{currentBundle.analise}</p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#C5A46D] font-semibold">
                            Oportunidade identificada:
                          </span>
                          <p className="text-[#F5F5F5] mt-0.5">
                            {currentBundle.oportunidade_identificada}
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#262A30]">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-[#7FD4A0] font-semibold">
                              Melhor abordagem ({currentBundle.melhor_abordagem_key}):
                            </span>
                            <p className="text-[#9299A3] mt-0.5">
                              {currentBundle.melhor_abordagem_justificativa}
                            </p>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-[#9299A3] font-semibold">
                              Próximo passo:
                            </span>
                            <p className="text-[#9299A3] mt-0.5">{currentBundle.proximo_passo}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 5 Scored Approaches */}
                    <div className="space-y-3.5">
                      {currentBundle.abordagens.map((ab: AlphaApproachItem) => {
                        const isBest = ab.key === currentBundle.melhor_abordagem_key;
                        return (
                          <div
                            key={ab.key}
                            className={`rounded-xl border p-5 space-y-3 ${
                              isBest
                                ? 'border-[#C5A46D]/60 bg-[#14161A]'
                                : 'border-[#262A30] bg-[#14161A]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm font-semibold text-[#F5F5F5]">
                                  {ab.titulo}
                                </h3>
                                {isBest && (
                                  <span className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#C5A46D]/45 bg-[#C5A46D]/15 text-[#E5C996]">
                                    Melhor abordagem
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 text-[11px] tabular-nums">
                                <span className="text-[#9299A3]">{ab.palavras} palavras</span>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 font-semibold rounded border ${
                                    ab.pontuacao.total >= 75
                                      ? 'border-[#4BA36E]/35 bg-[#4BA36E]/12 text-[#7FD4A0]'
                                      : 'border-[#D49A5A]/40 bg-[#D49A5A]/12 text-[#E8BC8A]'
                                  }`}
                                >
                                  <Award className="h-3 w-3" />
                                  {ab.pontuacao.total}/100
                                </span>
                              </div>
                            </div>

                            <textarea
                              rows={3}
                              value={ab.mensagem}
                              onChange={(e) => updateApproachText(ab.key, e.target.value)}
                              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2.5 text-sm text-[#F5F5F5] leading-relaxed focus:border-[#C5A46D] focus:outline-none"
                            />

                            {/* Score breakdown bar */}
                            <div className="flex items-center gap-2 flex-wrap text-[10px] text-[#9299A3] tabular-nums">
                              <span>Pers. {ab.pontuacao.personalizacao}/20</span>
                              <span>•</span>
                              <span>Relev. {ab.pontuacao.relevancia}/20</span>
                              <span>•</span>
                              <span>Nat. {ab.pontuacao.naturalidade}/15</span>
                              <span>•</span>
                              <span>Curios. {ab.pontuacao.curiosidade}/15</span>
                              <span>•</span>
                              <span>Clar. {ab.pontuacao.clareza}/10</span>
                              <span>•</span>
                              <span>Resp. {ab.pontuacao.potencial_resposta}/10</span>
                              <span>•</span>
                              <span>CTA {ab.pontuacao.cta}/10</span>
                            </div>

                            <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(ab.key, ab.mensagem)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43]"
                                >
                                  {copiedKey === ab.key ? (
                                    <>
                                      <Check className="h-3.5 w-3.5 text-[#7FD4A0]" />
                                      Copiada
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3.5 w-3.5 text-[#9299A3]" />
                                      Copiar
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  disabled={!selectedLead.phone}
                                  onClick={() => handleOpenWhatsApp(ab.mensagem)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#4BA36E]/60 disabled:opacity-40"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 text-[#7FD4A0]" />
                                  Abrir WhatsApp
                                </button>

                                {canAutoSendWa && (
                                  <button
                                    type="button"
                                    disabled={!selectedLead.phone || sendingCloudKey === ab.key}
                                    onClick={() => handleSendCloudWhatsApp(ab.key, ab.mensagem)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4BA36E] px-3 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#5bb57f] disabled:opacity-40"
                                  >
                                    {sendingCloudKey === ab.key ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Send className="h-3.5 w-3.5" />
                                    )}
                                    Enviar automático
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={
                                    !selectedLead.instagram_username && !selectedLead.instagram_url
                                  }
                                  onClick={() => handleOpenInstagram(ab.mensagem)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#C5A46D]/60 disabled:opacity-40"
                                >
                                  <InstagramIcon className="h-3.5 w-3.5 text-[#C5A46D]" />
                                  Instagram
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Section 11: 4-Stage Follow-up Sequence */}
                    <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-[#F5F5F5]">
                        Sequência Estratégica de Follow-up (4 etapas)
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(
                          [
                            ['primeiro', '1º Follow-up — Retomar contato'],
                            ['segundo', '2º Follow-up — Novo argumento'],
                            ['terceiro', '3º Follow-up — Oferecer demonstração'],
                            ['ultimo', '4º Follow-up — Encerramento educado'],
                          ] as const
                        ).map(([k, label]) => {
                          const txt = currentBundle.follow_ups[k];
                          return (
                            <div
                              key={k}
                              className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3.5 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#C5A46D]">
                                  {label}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(`fu-${k}`, txt)}
                                    className="text-[11px] text-[#9299A3] hover:text-[#F5F5F5]"
                                  >
                                    {copiedKey === `fu-${k}` ? 'Copiado' : 'Copiar'}
                                  </button>
                                  {selectedLead.phone && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenWhatsApp(txt)}
                                      className="text-[11px] text-[#7FD4A0] hover:underline"
                                    >
                                      WhatsApp
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="text-xs text-[#F5F5F5] leading-relaxed">{txt}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {leadConversations.length > 0 && (
                  <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-4">
                    <p className="text-xs font-medium text-[#9299A3] mb-1.5">
                      Último contato registrado ({formatDateTime(leadConversations[0].sent_at)})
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
