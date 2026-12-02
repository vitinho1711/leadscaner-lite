import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  ExternalLink,
  Globe,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { InstagramIcon } from '../ui/Icons';
import { useApp } from '../../context/AppContext';
import { PIPELINE_STAGES, SOURCE_LABELS } from '../../lib/constants';
import {
  buildInstagramUrl,
  buildWhatsAppUrl,
  formatDate,
  formatDateTime,
  toLocalDateTimeInputValue,
} from '../../lib/utils';
import type { ConversationChannel, LeadStatus } from '../../types';

export const LeadDetailModal: React.FC = () => {
  const {
    selectedLeadIdForModal,
    setSelectedLeadIdForModal,
    leads,
    conversations,
    outreachMessages,
    followUps,
    updateLead,
    deleteLead,
    addConversation,
    createFollowUp,
    openAiForLead,
    showToast,
  } = useApp();

  const lead = useMemo(
    () => leads.find((l) => l.id === selectedLeadIdForModal) || null,
    [leads, selectedLeadIdForModal]
  );

  const [activeTab, setActiveTab] = useState<'details' | 'history' | 'followup'>('details');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Editable fields
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [instagramUsername, setInstagramUsername] = useState('');
  const [website, setWebsite] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('');
  const [niche, setNiche] = useState('');
  const [status, setStatus] = useState<LeadStatus>('novo_lead');
  const [notes, setNotes] = useState('');
  const [instagramBio, setInstagramBio] = useState('');

  // New conversation message
  const [msgText, setMsgText] = useState('');
  const [msgChannel, setMsgChannel] = useState<ConversationChannel>('whatsapp');
  const [msgDirection, setMsgDirection] = useState<'outbound' | 'inbound'>('outbound');

  // New follow-up
  const [fuDate, setFuDate] = useState(toLocalDateTimeInputValue());
  const [fuChannel, setFuChannel] = useState<'whatsapp' | 'instagram' | 'telefone' | 'email'>(
    'whatsapp'
  );
  const [fuNote, setFuNote] = useState('');

  useEffect(() => {
    if (!lead) return;
    setCompanyName(lead.company_name);
    setContactName(lead.contact_name || '');
    setPhone(lead.phone || '');
    setInstagramUsername(lead.instagram_username || '');
    setWebsite(lead.website || '');
    setCity(lead.city || '');
    setStateUf(lead.state || '');
    setNiche(lead.niche || '');
    setStatus(lead.status);
    setNotes(lead.notes || '');
    setInstagramBio(lead.instagram_bio || '');
    setConfirmDelete(false);
    setActiveTab('details');
    setFuDate(toLocalDateTimeInputValue(lead.next_follow_up_at));
  }, [lead]);

  if (!lead) return null;

  const leadConversations = conversations.filter((c) => c.lead_id === lead.id);
  const leadOutreach = outreachMessages.filter((m) => m.lead_id === lead.id);
  const leadFollowUps = followUps.filter((f) => f.lead_id === lead.id);

  const whatsappUrl = buildWhatsAppUrl(phone || lead.phone);
  const instagramUrl = buildInstagramUrl(instagramUsername || lead.instagram_url);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setSaving(true);
    try {
      await updateLead(lead.id, {
        company_name: companyName,
        contact_name: contactName || null,
        phone: phone || null,
        instagram_username: instagramUsername || null,
        website: website || null,
        city: city || null,
        state: stateUf || null,
        niche: niche || null,
        status,
        notes: notes || null,
        instagram_bio: instagramBio || null,
      });
      showToast('Lead atualizado com sucesso.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar lead.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    try {
      await addConversation({
        lead_id: lead.id,
        channel: msgChannel,
        direction: msgDirection,
        message: msgText,
      });
      if (msgDirection === 'inbound' && (lead.status === 'abordagem_enviada' || lead.status === 'novo_lead')) {
        await updateLead(lead.id, { status: 'respondeu' });
        setStatus('respondeu');
      }
      setMsgText('');
      showToast('Mensagem registrada no histórico.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao registrar mensagem.', 'error');
    }
  };

  const handleScheduleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuDate) return;
    try {
      await createFollowUp({
        lead_id: lead.id,
        due_at: new Date(fuDate).toISOString(),
        channel: fuChannel,
        note: fuNote || null,
      });
      setFuNote('');
      showToast('Follow-up agendado com sucesso.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao agendar follow-up.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
      <div
        className="flex-1"
        onClick={() => setSelectedLeadIdForModal(null)}
        aria-hidden="true"
      />
      <div className="w-full max-w-2xl bg-[#0D0F12] border-l border-[#262A30] h-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#262A30] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-[#F5F5F5] truncate">
                {lead.company_name}
              </h2>
              {!lead.has_website ? (
                <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996]">
                  Sem site
                </span>
              ) : (
                <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#262A30] bg-[#14161A] text-[#9299A3]">
                  Possui site
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 mt-1.5 text-xs text-[#9299A3] flex-wrap">
              <span>{SOURCE_LABELS[lead.source]}</span>
              {lead.niche && (
                <>
                  <span>•</span>
                  <span>{lead.niche}</span>
                </>
              )}
              {lead.city && (
                <>
                  <span>•</span>
                  <span>
                    {lead.city}
                    {lead.state ? `, ${lead.state}` : ''}
                  </span>
                </>
              )}
              {lead.google_rating !== null && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-[#C5A46D]">
                    <Star className="h-3 w-3 fill-current" />
                    {lead.google_rating.toFixed(1)} ({lead.google_reviews_count ?? 0})
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedLeadIdForModal(null)}
            className="p-1.5 rounded-lg text-[#9299A3] hover:text-[#F5F5F5] hover:bg-[#14161A] transition-colors"
            aria-label="Fechar detalhes"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quick Action Bar */}
        <div className="px-6 py-3 border-b border-[#262A30] bg-[#14161A]/60 flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => openAiForLead(lead.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Gerar abordagem IA
          </button>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] transition-colors"
            >
              <Phone className="h-3.5 w-3.5 text-[#7FD4A0]" />
              WhatsApp
            </a>
          )}

          {instagramUrl && (
            <a
              href={instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] transition-colors"
            >
              <InstagramIcon className="h-3.5 w-3.5 text-[#C5A46D]" />
              Instagram
            </a>
          )}

          {lead.google_maps_url && (
            <a
              href={lead.google_maps_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs font-medium text-[#9299A3] hover:text-[#F5F5F5] hover:border-[#343A43] transition-colors"
            >
              <MapPin className="h-3.5 w-3.5" />
              Maps
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {lead.website && (
            <a
              href={lead.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs font-medium text-[#9299A3] hover:text-[#F5F5F5] hover:border-[#343A43] transition-colors"
            >
              <Globe className="h-3.5 w-3.5" />
              Site
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-[#262A30] flex gap-6 text-xs font-medium">
          {[
            { id: 'details' as const, label: 'Dados do lead' },
            {
              id: 'history' as const,
              label: `Histórico (${leadConversations.length + leadOutreach.length})`,
            },
            { id: 'followup' as const, label: `Follow-ups (${leadFollowUps.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-3 border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-[#C5A46D] text-[#F5F5F5]'
                  : 'border-transparent text-[#9299A3] hover:text-[#F5F5F5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'details' && (
            <form onSubmit={handleSaveDetails} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Nome da empresa *</label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Responsável</label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Nome do decisor"
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Instagram</label>
                  <input
                    type="text"
                    value={instagramUsername}
                    onChange={(e) => setInstagramUsername(e.target.value)}
                    placeholder="@empresa"
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Site</label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="Deixe vazio se não possuir site"
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Etapa no Pipeline</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as LeadStatus)}
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                  >
                    {PIPELINE_STAGES.map((st) => (
                      <option key={st.key} value={st.key}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Cidade</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Nicho</label>
                  <input
                    type="text"
                    value={niche}
                    onChange={(e) => setNiche(e.target.value)}
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
              </div>

              {lead.source === 'instagram' || instagramBio ? (
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1.5">Biografia (Instagram)</label>
                  <textarea
                    rows={2}
                    value={instagramBio}
                    onChange={(e) => setInstagramBio(e.target.value)}
                    className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label className="block text-xs text-[#9299A3] mb-1.5">Observações</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anotações comerciais, objeções, preferências de horário..."
                  className="w-full rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#262A30] text-xs">
                <div className="rounded-lg border border-[#262A30] bg-[#14161A] p-3">
                  <span className="block text-[#9299A3]">Cadastro</span>
                  <span className="mt-1 block font-medium text-[#F5F5F5] tabular-nums">
                    {formatDate(lead.created_at)}
                  </span>
                </div>
                <div className="rounded-lg border border-[#262A30] bg-[#14161A] p-3">
                  <span className="block text-[#9299A3]">Último contato</span>
                  <span className="mt-1 block font-medium text-[#F5F5F5] tabular-nums">
                    {formatDateTime(lead.last_contact_at)}
                  </span>
                </div>
                <div className="rounded-lg border border-[#262A30] bg-[#14161A] p-3">
                  <span className="block text-[#9299A3]">Próximo follow-up</span>
                  <span className="mt-1 block font-medium text-[#C5A46D] tabular-nums">
                    {formatDateTime(lead.next_follow_up_at)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-[#262A30]">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#9299A3] hover:text-[#DF9494] transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir lead
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#DF9494]">Confirmar exclusão?</span>
                    <button
                      type="button"
                      onClick={() => deleteLead(lead.id)}
                      className="rounded-md bg-[#B55D5D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#c56c6c]"
                    >
                      Excluir
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-xs text-[#9299A3] hover:text-[#F5F5F5]"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] transition-colors disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {saving ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'history' && (
            <div className="space-y-5">
              <form
                onSubmit={handleAddConversation}
                className="rounded-xl border border-[#262A30] bg-[#14161A] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-medium text-[#F5F5F5] flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-[#C5A46D]" />
                    Registrar interação / mensagem
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={msgDirection}
                      onChange={(e) => setMsgDirection(e.target.value as 'outbound' | 'inbound')}
                      className="rounded-md border border-[#262A30] bg-[#090A0C] px-2 py-1 text-xs text-[#F5F5F5]"
                    >
                      <option value="outbound">Enviada por nós</option>
                      <option value="inbound">Resposta do lead</option>
                    </select>
                    <select
                      value={msgChannel}
                      onChange={(e) => setMsgChannel(e.target.value as ConversationChannel)}
                      className="rounded-md border border-[#262A30] bg-[#090A0C] px-2 py-1 text-xs text-[#F5F5F5]"
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="instagram">Instagram</option>
                      <option value="telefone">Telefone</option>
                      <option value="email">E-mail</option>
                      <option value="nota">Nota interna</option>
                    </select>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Cole a mensagem enviada ou a resposta recebida do lead..."
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Registrar
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <h3 className="text-xs font-medium uppercase tracking-wider text-[#9299A3]">
                  Conversas registradas
                </h3>
                {leadConversations.length === 0 ? (
                  <p className="text-xs text-[#68707C] rounded-lg border border-[#262A30] bg-[#14161A]/50 p-4">
                    Nenhuma interação registrada ainda para este lead.
                  </p>
                ) : (
                  leadConversations.map((conv) => (
                    <div
                      key={conv.id}
                      className="rounded-lg border border-[#262A30] bg-[#14161A] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#9299A3]">
                        <span className="font-medium text-[#F5F5F5]">
                          {conv.direction === 'outbound' ? 'Enviada' : 'Resposta recebida'} •{' '}
                          <span className="capitalize text-[#C5A46D]">{conv.channel}</span>
                        </span>
                        <span className="tabular-nums">{formatDateTime(conv.sent_at)}</span>
                      </div>
                      <p className="text-sm text-[#F5F5F5] whitespace-pre-wrap leading-relaxed">
                        {conv.message}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {leadOutreach.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h3 className="text-xs font-medium uppercase tracking-wider text-[#9299A3]">
                    Abordagens geradas por IA ({leadOutreach.length})
                  </h3>
                  {leadOutreach.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-[#262A30] bg-[#14161A]/70 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#9299A3]">
                        <span className="uppercase tracking-wide text-[#C5A46D]">
                          {item.message_type.replace(/_/g, ' ')}
                        </span>
                        <span className="tabular-nums">{formatDateTime(item.created_at)}</span>
                      </div>
                      <p className="text-xs text-[#F5F5F5] whitespace-pre-wrap leading-relaxed">
                        {item.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'followup' && (
            <div className="space-y-5">
              <form
                onSubmit={handleScheduleFollowUp}
                className="rounded-xl border border-[#262A30] bg-[#14161A] p-4 space-y-3"
              >
                <span className="text-xs font-medium text-[#F5F5F5] flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-[#C5A46D]" />
                  Agendar próximo follow-up
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#9299A3] mb-1">Data e hora</label>
                    <input
                      type="datetime-local"
                      required
                      value={fuDate}
                      onChange={(e) => setFuDate(e.target.value)}
                      className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#9299A3] mb-1">Canal</label>
                    <select
                      value={fuChannel}
                      onChange={(e) =>
                        setFuChannel(
                          e.target.value as 'whatsapp' | 'instagram' | 'telefone' | 'email'
                        )
                      }
                      className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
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
                  value={fuNote}
                  onChange={(e) => setFuNote(e.target.value)}
                  placeholder="Ex: Enviar prévia do site ou confirmar horário da ligação"
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-[#C5A46D] px-3.5 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E]"
                  >
                    Salvar lembrete
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {leadFollowUps.length === 0 ? (
                  <p className="text-xs text-[#68707C] rounded-lg border border-[#262A30] bg-[#14161A]/50 p-4">
                    Nenhum follow-up agendado para este lead.
                  </p>
                ) : (
                  leadFollowUps.map((fu) => (
                    <div
                      key={fu.id}
                      className="rounded-lg border border-[#262A30] bg-[#14161A] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-medium text-[#F5F5F5] tabular-nums">
                          {formatDateTime(fu.due_at)} •{' '}
                          <span className="capitalize text-[#C5A46D]">{fu.channel}</span>
                        </p>
                        {fu.note && <p className="text-xs text-[#9299A3] mt-1">{fu.note}</p>}
                      </div>
                      <span className="px-2 py-0.5 text-[11px] rounded-md border border-[#262A30] bg-[#090A0C] text-[#9299A3] capitalize">
                        {fu.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
