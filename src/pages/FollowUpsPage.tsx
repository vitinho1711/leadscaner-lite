import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { InstagramIcon } from '../components/ui/Icons';
import { useApp } from '../context/AppContext';
import { ApiError, generateAiFollowUp } from '../lib/api';
import { STAGE_MAP } from '../lib/constants';
import {
  buildInstagramUrl,
  buildWhatsAppUrl,
  daysSince,
  formatDateTime,
  isSameDay,
  toLocalDateTimeInputValue,
} from '../lib/utils';
import type { FollowUp, Lead } from '../types';

type FollowUpTab = 'today' | 'overdue' | 'no_reply' | 'needs_contact';

export const FollowUpsPage: React.FC = () => {
  const {
    leads,
    conversations,
    followUps,
    createFollowUp,
    updateFollowUpStatus,
    deleteFollowUp,
    saveOutreachMessages,
    addConversation,
    setSelectedLeadIdForModal,
    setActivePage,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<FollowUpTab>('today');
  const [showNewForm, setShowNewForm] = useState(false);

  // New follow-up form
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [dueAt, setDueAt] = useState(toLocalDateTimeInputValue());
  const [channel, setChannel] = useState<'whatsapp' | 'instagram' | 'telefone' | 'email'>(
    'whatsapp'
  );
  const [note, setNote] = useState('');

  // Contextual AI follow-up generation state per lead
  const [generatingLeadId, setGeneratingLeadId] = useState<string | null>(null);
  const [generatedByLead, setGeneratedByLead] = useState<Record<string, string>>({});

  const leadsMap = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);

  const buckets = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);

    const pendingFollowUps = followUps
      .filter((f) => f.status === 'pendente')
      .map((f) => ({ followUp: f, lead: leadsMap.get(f.lead_id) }))
      .filter((item): item is { followUp: FollowUp; lead: Lead } => Boolean(item.lead));

    const today = pendingFollowUps.filter((item) => isSameDay(new Date(item.followUp.due_at), now));
    const overdue = pendingFollowUps.filter(
      (item) => new Date(item.followUp.due_at) < startOfToday
    );

    const noReplyLeads = leads.filter((l) => l.status === 'abordagem_enviada');

    const activeStatuses = new Set([
      'novo_lead',
      'qualificado',
      'abordagem_enviada',
      'respondeu',
      'interessado',
      'negociacao',
    ]);
    const leadsWithPendingFu = new Set(pendingFollowUps.map((i) => i.lead.id));

    const needsContact = leads.filter((l) => {
      if (!activeStatuses.has(l.status)) return false;
      if (leadsWithPendingFu.has(l.id)) return false;
      const sinceContact = daysSince(l.last_contact_at || l.created_at);
      return sinceContact === null || sinceContact >= 2 || l.status === 'novo_lead';
    });

    return { today, overdue, noReplyLeads, needsContact };
  }, [followUps, leads, leadsMap]);

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId || !dueAt) return;
    try {
      await createFollowUp({
        lead_id: selectedLeadId,
        due_at: new Date(dueAt).toISOString(),
        channel,
        note: note || null,
      });
      setNote('');
      setShowNewForm(false);
      showToast('Lembrete de follow-up criado.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar follow-up.', 'error');
    }
  };

  const handleGenerateContextualFollowUp = async (lead: Lead, followUpNote?: string | null) => {
    setGeneratingLeadId(lead.id);
    try {
      const leadConvs = conversations.filter((c) => c.lead_id === lead.id);
      const res = await generateAiFollowUp({
        lead,
        conversations: leadConvs,
        customContext: followUpNote || undefined,
      });

      setGeneratedByLead((prev) => ({ ...prev, [lead.id]: res.message }));
      await saveOutreachMessages(lead.id, [
        {
          message_type: 'follow_up_contextual',
          opportunity_summary: res.opportunity_summary,
          content: res.message,
          ai_provider: `${res.provider}:${res.model}`,
        },
      ]);
      showToast(`Mensagem de acompanhamento gerada para ${lead.company_name}.`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MISSING_API_KEY') {
        showToast('Configure OPENAI_API_KEY ou GEMINI_API_KEY em Configurações.', 'error');
        setActivePage('settings');
      } else {
        showToast(err instanceof Error ? err.message : 'Erro ao gerar follow-up.', 'error');
      }
    } finally {
      setGeneratingLeadId(null);
    }
  };

  const handleSendGenerated = async (
    lead: Lead,
    targetChannel: 'whatsapp' | 'instagram',
    message: string
  ) => {
    if (targetChannel === 'whatsapp') {
      const url = buildWhatsAppUrl(lead.phone, message);
      if (!url) {
        showToast('Lead sem telefone cadastrado.', 'error');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      const url = buildInstagramUrl(lead.instagram_username || lead.instagram_url);
      if (!url) {
        showToast('Lead sem Instagram cadastrado.', 'error');
        return;
      }
      await navigator.clipboard.writeText(message);
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    await addConversation({
      lead_id: lead.id,
      channel: targetChannel,
      direction: 'outbound',
      message,
    });
    showToast('Follow-up registrado no histórico do lead.', 'success');
  };

  const renderAiPreviewBox = (lead: Lead) => {
    const msg = generatedByLead[lead.id];
    if (!msg) return null;
    return (
      <div className="mt-3 rounded-lg border border-[#C5A46D]/35 bg-[#090A0C] p-3.5 space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A46D]">
          Follow-up gerado com base no histórico
        </p>
        <textarea
          rows={3}
          value={msg}
          onChange={(e) => setGeneratedByLead((prev) => ({ ...prev, [lead.id]: e.target.value }))}
          className="w-full rounded-md border border-[#262A30] bg-[#14161A] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
        />
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(msg);
              showToast('Follow-up copiado.', 'success');
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[#262A30] bg-[#14161A] px-2.5 py-1 text-xs text-[#F5F5F5] hover:border-[#343A43]"
          >
            <Copy className="h-3 w-3" />
            Copiar
          </button>
          <button
            type="button"
            disabled={!lead.phone}
            onClick={() => handleSendGenerated(lead, 'whatsapp', msg)}
            className="inline-flex items-center gap-1 rounded-md border border-[#262A30] bg-[#14161A] px-2.5 py-1 text-xs text-[#7FD4A0] hover:border-[#4BA36E]/50 disabled:opacity-40"
          >
            <MessageCircle className="h-3 w-3" />
            Abrir WhatsApp
          </button>
          <button
            type="button"
            disabled={!lead.instagram_username && !lead.instagram_url}
            onClick={() => handleSendGenerated(lead, 'instagram', msg)}
            className="inline-flex items-center gap-1 rounded-md border border-[#262A30] bg-[#14161A] px-2.5 py-1 text-xs text-[#C5A46D] hover:border-[#C5A46D]/50 disabled:opacity-40"
          >
            <InstagramIcon className="h-3 w-3" />
            Abrir Instagram
          </button>
        </div>
      </div>
    );
  };

  const tabCards: Array<{
    id: FollowUpTab;
    label: string;
    count: number;
    icon: React.FC<{ className?: string }>;
    danger?: boolean;
  }> = [
    { id: 'today', label: 'Follow-ups para hoje', count: buckets.today.length, icon: CalendarClock },
    {
      id: 'overdue',
      label: 'Follow-ups atrasados',
      count: buckets.overdue.length,
      icon: AlertTriangle,
      danger: buckets.overdue.length > 0,
    },
    {
      id: 'no_reply',
      label: 'Leads sem resposta',
      count: buckets.noReplyLeads.length,
      icon: BellRing,
    },
    {
      id: 'needs_contact',
      label: 'Precisam de novo contato',
      count: buckets.needsContact.length,
      icon: Sparkles,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
            Central de Follow-up
          </h1>
          <p className="text-sm text-[#9299A3] mt-1">
            Acompanhe lembretes do dia, atrasados, leads sem resposta e gere novas mensagens usando
            o histórico real.
          </p>
        </div>

        <button
          type="button"
          disabled={leads.length === 0}
          onClick={() => {
            if (!selectedLeadId && leads.length > 0) setSelectedLeadId(leads[0].id);
            setShowNewForm((prev) => !prev);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-40 self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Agendar follow-up
        </button>
      </div>

      {/* Inline New Follow-up Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateFollowUp}
          className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#F5F5F5]">Novo lembrete de follow-up</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
            <div className="md:col-span-2">
              <label className="block text-xs text-[#9299A3] mb-1">Lead *</label>
              <select
                required
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5]"
              >
                <option value="">Selecione uma empresa...</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.company_name} ({STAGE_MAP[l.status].label})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Data e hora *</label>
              <input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Canal</label>
              <select
                value={channel}
                onChange={(e) =>
                  setChannel(e.target.value as 'whatsapp' | 'instagram' | 'telefone' | 'email')
                }
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5]"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="telefone">Telefone</option>
                <option value="email">E-mail</option>
              </select>
            </div>
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nota do lembrete (ex: Perguntar se viu a prévia gratuita do site)"
            className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-[#262A30] px-3.5 py-2 text-xs text-[#9299A3]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E]"
            >
              Salvar lembrete
            </button>
          </div>
        </form>
      )}

      {/* 4 Summary Bucket Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {tabCards.map((card) => {
          const Icon = card.icon;
          const active = activeTab === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveTab(card.id)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[#C5A46D] bg-[#14161A]'
                  : 'border-[#262A30] bg-[#14161A]/70 hover:border-[#343A43]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9299A3]">{card.label}</span>
                <Icon
                  className={`h-4 w-4 ${
                    card.danger ? 'text-[#DF9494]' : active ? 'text-[#C5A46D]' : 'text-[#9299A3]'
                  }`}
                />
              </div>
              <p
                className={`text-2xl font-semibold tabular-nums mt-3 ${
                  card.danger ? 'text-[#DF9494]' : 'text-[#F5F5F5]'
                }`}
              >
                {card.count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Active Bucket Content */}
      <div className="space-y-3">
        {(activeTab === 'today' || activeTab === 'overdue') && (
          <>
            {(activeTab === 'today' ? buckets.today : buckets.overdue).length === 0 ? (
              <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-10 text-center text-xs text-[#9299A3]">
                {activeTab === 'today'
                  ? 'Nenhum follow-up agendado para hoje.'
                  : 'Nenhum follow-up atrasado no momento.'}
              </div>
            ) : (
              (activeTab === 'today' ? buckets.today : buckets.overdue).map(({ followUp, lead }) => (
                <div
                  key={followUp.id}
                  className="rounded-xl border border-[#262A30] bg-[#14161A] p-5"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLeadIdForModal(lead.id)}
                          className="text-sm font-semibold text-[#F5F5F5] hover:text-[#C5A46D] transition-colors"
                        >
                          {lead.company_name}
                        </button>
                        <span className="text-[11px] px-2 py-0.5 rounded border border-[#262A30] bg-[#090A0C] text-[#9299A3]">
                          {STAGE_MAP[lead.status].label}
                        </span>
                      </div>
                      <p className="text-xs text-[#9299A3] mt-1 tabular-nums">
                        Agendado: <strong className="text-[#F5F5F5]">{formatDateTime(followUp.due_at)}</strong> •
                        Canal: <span className="capitalize text-[#C5A46D]">{followUp.channel}</span>
                      </p>
                      {followUp.note && (
                        <p className="text-xs text-[#F5F5F5] mt-1.5">{followUp.note}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        disabled={generatingLeadId === lead.id}
                        onClick={() => handleGenerateContextualFollowUp(lead, followUp.note)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
                      >
                        {generatingLeadId === lead.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        Gerar follow-up IA
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await updateFollowUpStatus(followUp.id, 'concluido');
                          showToast('Follow-up marcado como concluído.', 'success');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#7FD4A0] hover:border-[#4BA36E]/50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Concluir
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteFollowUp(followUp.id)}
                        className="p-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] text-[#9299A3] hover:text-[#DF9494]"
                        title="Excluir lembrete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {renderAiPreviewBox(lead)}
                </div>
              ))
            )}
          </>
        )}

        {(activeTab === 'no_reply' || activeTab === 'needs_contact') && (
          <>
            {(activeTab === 'no_reply' ? buckets.noReplyLeads : buckets.needsContact).length ===
            0 ? (
              <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-10 text-center text-xs text-[#9299A3]">
                {activeTab === 'no_reply'
                  ? 'Nenhum lead aguardando resposta na etapa "Abordagem enviada".'
                  : 'Todos os leads ativos estão em dia ou possuem follow-up agendado.'}
              </div>
            ) : (
              (activeTab === 'no_reply' ? buckets.noReplyLeads : buckets.needsContact).map(
                (lead) => (
                  <div
                    key={lead.id}
                    className="rounded-xl border border-[#262A30] bg-[#14161A] p-5"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedLeadIdForModal(lead.id)}
                            className="text-sm font-semibold text-[#F5F5F5] hover:text-[#C5A46D]"
                          >
                            {lead.company_name}
                          </button>
                          <span className="text-[11px] px-2 py-0.5 rounded border border-[#262A30] bg-[#090A0C] text-[#9299A3]">
                            {STAGE_MAP[lead.status].label}
                          </span>
                          {!lead.has_website && (
                            <span className="text-[11px] px-2 py-0.5 rounded border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996]">
                              Sem site
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#9299A3] mt-1">
                          Último contato:{' '}
                          <span className="text-[#F5F5F5] tabular-nums">
                            {formatDateTime(lead.last_contact_at)}
                          </span>
                          {lead.city ? ` • ${lead.city}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          disabled={generatingLeadId === lead.id}
                          onClick={() => handleGenerateContextualFollowUp(lead)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
                        >
                          {generatingLeadId === lead.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          Gerar acompanhamento IA
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLeadId(lead.id);
                            setShowNewForm(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43]"
                        >
                          <CalendarClock className="h-3.5 w-3.5 text-[#C5A46D]" />
                          Agendar lembrete
                        </button>
                      </div>
                    </div>
                    {renderAiPreviewBox(lead)}
                  </div>
                )
              )
            )}
          </>
        )}
      </div>
    </div>
  );
};
