import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Unplug,
  Zap,
} from 'lucide-react';
import { AlphaCloserPanel } from '../components/whatsapp/AlphaCloserPanel';
import { useApp } from '../context/AppContext';
import {
  analyzeClientReply,
  ApiError,
  connectWhatsAppQrApi,
  disconnectWhatsAppQrApi,
  fetchAlphaCloserStatus,
  fetchWhatsAppQrStatus,
  generateAiOutreach,
  sendWhatsAppMessageApi,
  syncLeadsForCloserApi,
  type WhatsAppQrStatus,
} from '../lib/api';
import { STAGE_MAP } from '../lib/constants';
import {
  EXAMPLE_MESSAGE_TEMPLATES,
  getSavedMessageTemplate,
  MESSAGE_TEMPLATE_VARIABLES,
  saveMessageTemplate,
} from '../lib/messageTemplate';
import {
  buildWhatsAppUrl,
  getWhatsAppLaunchMode,
  setWhatsAppLaunchMode,
  type WhatsAppLaunchMode,
} from '../lib/utils';
import type { AlphaReplyAnalysis, GeneratedOutreachBundle, Lead } from '../types';

const QUICK_OBJECTIONS = [
  'Está caro',
  'Já tenho Instagram',
  'Não preciso',
  'Vou pensar',
  'Não tenho dinheiro',
  'Outro faz mais barato',
  'Já tenho site',
  'Mande os valores',
  'Como funciona?',
  'Não tenho interesse',
  'Preciso falar com meu sócio',
  'Olá, seja bem-vindo! Digite 1 para vendas ou 2 para falar com atendente',
];

interface QueueEntry {
  leadId: string;
  bundle?: GeneratedOutreachBundle;
  selectedMessage: string;
  score: number | null;
  technique: string | null;
  recommendedService: string | null;
  status: 'idle' | 'generating' | 'ready' | 'sending' | 'sent' | 'error';
  error?: string;
}

export const WhatsAppAutoPage: React.FC = () => {
  const {
    leads,
    conversations,
    integrations,
    addConversation,
    saveOutreachMessages,
    updateLead,
    setActivePage,
    setSelectedLeadIdForModal,
    autoDispatchLeadIds,
    autoStartDispatch,
    clearAutoDispatchTrigger,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'queue' | 'closer' | 'objections'>('queue');
  const [closerEnabled, setCloserEnabled] = useState(false);
  const [closerPricing, setCloserPricing] = useState('');
  const [closerSellerName, setCloserSellerName] = useState('Vitor');

  useEffect(() => {
    fetchAlphaCloserStatus()
      .then((st) => {
        setCloserEnabled(st.config.enabled);
        setCloserPricing(st.config.authorizedPricing || '');
        setCloserSellerName(st.config.sellerName || 'Vitor');
      })
      .catch(() => {
        // ignore offline check
      });
  }, [tab]);

  useEffect(() => {
    if (leads.length > 0) {
      syncLeadsForCloserApi(leads).catch(() => {
        // ignore sync error
      });
    }
  }, [leads]);

  // WhatsApp QR Code session state
  const [qrState, setQrState] = useState<WhatsAppQrStatus>({
    status: 'disconnected',
    qrDataUrl: null,
    phoneNumber: null,
    pushName: null,
    lastError: null,
  });
  const [qrActionLoading, setQrActionLoading] = useState(false);

  const canAutoSend = qrState.status === 'connected' || integrations.whatsapp.configured;

  useEffect(() => {
    let mounted = true;
    fetchWhatsAppQrStatus()
      .then((st) => {
        if (mounted) setQrState(st);
      })
      .catch(() => {
        // ignore offline check
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (qrState.status === 'disconnected') return;
    const intervalMs = qrState.status === 'connected' ? 15_000 : 2_000;
    const timer = window.setInterval(() => {
      fetchWhatsAppQrStatus()
        .then((st) => {
          setQrState((prev) => {
            if (prev.status !== 'connected' && st.status === 'connected') {
              showToast(
                `WhatsApp conectado com sucesso${st.phoneNumber ? ` (${st.phoneNumber})` : ''}!`,
                'success'
              );
            }
            return st;
          });
        })
        .catch(() => {
          // ignore transient poll error
        });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [qrState.status, showToast]);

  const handleConnectQr = async () => {
    setQrActionLoading(true);
    try {
      const st = await connectWhatsAppQrApi();
      setQrState(st);
      if (st.status === 'connected') {
        showToast('WhatsApp já conectado!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao gerar QR Code.', 'error');
    } finally {
      setQrActionLoading(false);
    }
  };

  const handleDisconnectQr = async () => {
    setQrActionLoading(true);
    try {
      const st = await disconnectWhatsAppQrApi();
      setQrState(st);
      showToast('WhatsApp desconectado.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao desconectar WhatsApp.', 'error');
    } finally {
      setQrActionLoading(false);
    }
  };

  // Queue filters
  const [search, setSearch] = useState('');
  const [onlyWithoutSite, setOnlyWithoutSite] = useState(true);
  const [onlyNotApproached, setOnlyNotApproached] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [delaySeconds, setDelaySeconds] = useState(30);
  const [customInstruction, setCustomInstruction] = useState('');
  const [shortGreetingFirst, setShortGreetingFirst] = useState(true);
  const shortGreetingFirstRef = useRef(true);
  const toggleShortGreetingFirst = (checked: boolean) => {
    setShortGreetingFirst(checked);
    shortGreetingFirstRef.current = checked;
  };
  const [messageTemplate, setMessageTemplate] = useState<string>(() => getSavedMessageTemplate());
  const messageTemplateRef = useRef(messageTemplate);
  const updateMessageTemplate = (next: string) => {
    setMessageTemplate(next);
    messageTemplateRef.current = next;
    saveMessageTemplate(next);
  };
  const insertTemplateToken = (token: string) => {
    const base = messageTemplateRef.current;
    const sep = base && !/\s$/.test(base) ? ' ' : '';
    updateMessageTemplate(`${base}${sep}${token}`);
  };
  const [launchMode, setLaunchMode] = useState<WhatsAppLaunchMode>(() => getWhatsAppLaunchMode());

  // Queue runtime state
  const [queueMap, setQueueMap] = useState<Record<string, QueueEntry>>({});
  const [generatingBatch, setGeneratingBatch] = useState(false);
  const [autoSending, setAutoSending] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    sent: number;
    activeCompany: string;
  } | null>(null);
  const stopSignalRef = useRef(false);
  const pendingAutoAllRef = useRef<Lead[] | null>(null);

  // Objections / Reply assistant state
  const [replyLeadId, setReplyLeadId] = useState('');
  const [clientReply, setClientReply] = useState('');
  const [analyzingReply, setAnalyzingReply] = useState(false);
  const [replyAnalysis, setReplyAnalysis] = useState<AlphaReplyAnalysis | null>(null);
  const [editedReply, setEditedReply] = useState('');
  const [sendingSingleWa, setSendingSingleWa] = useState(false);

  const eligibleLeads = useMemo(() => {
    return leads
      .filter((l) => Boolean(l.phone?.trim()))
      .filter((l) => l.status !== 'perdido' && l.status !== 'fechado')
      .filter((l) => {
        if (onlyWithoutSite && l.has_website) return false;
        if (onlyNotApproached && l.status !== 'novo_lead' && l.status !== 'qualificado') {
          return false;
        }
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            l.company_name.toLowerCase().includes(q) ||
            (l.niche || '').toLowerCase().includes(q) ||
            (l.city || '').toLowerCase().includes(q) ||
            (l.phone || '').includes(q)
          );
        }
        return true;
      });
  }, [leads, onlyWithoutSite, onlyNotApproached, search]);

  const toggleLead = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllEligible = () => {
    setSelectedIds(new Set(eligibleLeads.map((l) => l.id)));
  };

  const clearSelection = () => setSelectedIds(new Set());

  const persistGeneratedBundle = async (leadId: string, bundle: GeneratedOutreachBundle) => {
    await saveOutreachMessages(leadId, [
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
  };

  const generateForLead = async (lead: Lead): Promise<QueueEntry | null> => {
    // Modo abertura curta: manda apenas um cumprimento natural antes da IA assumir quando responderem
    if (shortGreetingFirstRef.current) {
      const greetings = [
        'Oi, tudo bem?',
        'Olá, tudo bem?',
        'Opa, tudo bem?',
        'Oi! Tudo certo?',
        'Olá, tudo certo por aí?',
      ];
      let hash = 0;
      const seed = `${lead.id}|${lead.company_name}`;
      for (let i = 0; i < seed.length; i += 1) {
        hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
      }
      const greeting = greetings[hash % greetings.length];
      const entry: QueueEntry = {
        leadId: lead.id,
        selectedMessage: greeting,
        score: 95,
        technique: 'Abertura humana curta ("Oi, tudo bem?") → Funil X1 ao responder',
        recommendedService: lead.niche || 'Atendimento ALPHA CLOSER PRO',
        status: 'ready',
      };
      setQueueMap((prev) => ({ ...prev, [lead.id]: entry }));
      return entry;
    }

    setQueueMap((prev) => ({
      ...prev,
      [lead.id]: {
        leadId: lead.id,
        selectedMessage: prev[lead.id]?.selectedMessage || '',
        score: prev[lead.id]?.score ?? null,
        technique: prev[lead.id]?.technique ?? null,
        recommendedService: prev[lead.id]?.recommendedService ?? null,
        status: 'generating',
      },
    }));

    try {
      const leadConvs = conversations.filter((c) => c.lead_id === lead.id);
      const bundle = await generateAiOutreach({
        lead,
        conversations: leadConvs,
        customContext: customInstruction.trim() || undefined,
        messageTemplate: messageTemplateRef.current.trim() || undefined,
      });

      const best =
        bundle.abordagens.find((a) => a.key === bundle.melhor_abordagem_key) ||
        bundle.abordagens[0];

      await persistGeneratedBundle(lead.id, bundle);

      const entry: QueueEntry = {
        leadId: lead.id,
        bundle,
        selectedMessage: best?.mensagem || bundle.messages.curiosidade,
        score: best?.pontuacao.total ?? null,
        technique: bundle.tecnica_escolhida,
        recommendedService: bundle.servico_recomendado,
        status: 'ready',
      };

      setQueueMap((prev) => ({ ...prev, [lead.id]: entry }));
      return entry;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao gerar abordagem.';
      setQueueMap((prev) => ({
        ...prev,
        [lead.id]: {
          leadId: lead.id,
          selectedMessage: '',
          score: null,
          technique: null,
          recommendedService: null,
          status: 'error',
          error: message,
        },
      }));
      if (err instanceof ApiError && err.code === 'MISSING_API_KEY') {
        showToast('Configure GEMINI_API_KEY ou OPENAI_API_KEY em Configurações.', 'error');
        setActivePage('settings');
      }
      return null;
    }
  };

  const handleGenerateBatch = async () => {
    const targets = eligibleLeads.filter((l) => selectedIds.has(l.id));
    if (targets.length === 0) {
      showToast('Selecione pelo menos um lead com WhatsApp para gerar abordagens.', 'info');
      return;
    }

    stopSignalRef.current = false;
    setGeneratingBatch(true);
    let okCount = 0;

    for (const lead of targets) {
      if (stopSignalRef.current) break;
      const res = await generateForLead(lead);
      if (res) okCount += 1;
    }

    setGeneratingBatch(false);
    showToast(
      `ALPHA PROSPECT AI gerou ${okCount} de ${targets.length} abordagens personalizadas.`,
      okCount > 0 ? 'success' : 'error'
    );
  };

  const recordLeadSent = async (lead: Lead, message: string) => {
    await addConversation({
      lead_id: lead.id,
      channel: 'whatsapp',
      direction: 'outbound',
      message,
    });
    if (lead.status === 'novo_lead' || lead.status === 'qualificado') {
      await updateLead(lead.id, { status: 'abordagem_enviada' });
    }
    setQueueMap((prev) => ({
      ...prev,
      [lead.id]: {
        ...(prev[lead.id] || {
          leadId: lead.id,
          selectedMessage: message,
          score: null,
          technique: null,
          recommendedService: null,
        }),
        selectedMessage: message,
        status: 'sent',
      },
    }));
  };

  const handleSendAssistedOne = async (lead: Lead) => {
    const entry = queueMap[lead.id];
    const text = entry?.selectedMessage?.trim();
    if (!text) {
      showToast('Gere a abordagem ALPHA AI para este lead primeiro.', 'info');
      return;
    }
    const url = buildWhatsAppUrl(lead.phone, text, launchMode);
    if (!url) {
      showToast('Telefone inválido para WhatsApp.', 'error');
      return;
    }
    if (launchMode === 'web') {
      window.open(url, 'lead_scanner_whatsapp_web');
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    await recordLeadSent(lead, text);
    showToast(
      launchMode === 'web'
        ? `WhatsApp Web aberto direto na conversa de ${lead.company_name} — só apertar Enter!`
        : `WhatsApp aberto e contato registrado para ${lead.company_name}.`,
      'success'
    );
  };

  const handleStartAutoDispatch = async () => {
    if (!canAutoSend) {
      showToast(
        'Conecte seu WhatsApp escaneando o QR Code acima para disparar automaticamente.',
        'info'
      );
      return;
    }

    const readyLeads = eligibleLeads.filter(
      (l) => selectedIds.has(l.id) && queueMap[l.id]?.status === 'ready' && queueMap[l.id]?.selectedMessage?.trim()
    );

    if (readyLeads.length === 0) {
      showToast('Gere as abordagens ALPHA AI para os leads selecionados antes de disparar.', 'info');
      return;
    }

    stopSignalRef.current = false;
    setAutoSending(true);
    let sentCount = 0;

    for (let i = 0; i < readyLeads.length; i += 1) {
      if (stopSignalRef.current) break;
      const lead = readyLeads[i];
      const msg = queueMap[lead.id]?.selectedMessage?.trim();
      if (!msg || !lead.phone) continue;

      setQueueMap((prev) => ({
        ...prev,
        [lead.id]: { ...prev[lead.id], status: 'sending', error: undefined },
      }));

      try {
        await sendWhatsAppMessageApi({ phone: lead.phone, message: msg });
        await recordLeadSent(lead, msg);
        sentCount += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Falha no envio Cloud API.';
        setQueueMap((prev) => ({
          ...prev,
          [lead.id]: { ...prev[lead.id], status: 'error', error: message },
        }));
      }

      if (i < readyLeads.length - 1 && !stopSignalRef.current) {
        for (let s = delaySeconds; s > 0; s -= 1) {
          if (stopSignalRef.current) break;
          setCountdown(s);
          await new Promise((r) => setTimeout(r, 1000));
        }
        setCountdown(null);
      }
    }

    setCountdown(null);
    setAutoSending(false);
    showToast(
      `Disparo automático finalizado: ${sentCount} de ${readyLeads.length} mensagens enviadas no WhatsApp.`,
      sentCount > 0 ? 'success' : 'error'
    );
  };

  // Pipeline unificado: Gera ALPHA PROSPECT AI e já envia no WhatsApp lead por lead
  const runFullAutoPipeline = async (targetLeads: Lead[]) => {
    if (targetLeads.length === 0) return;

    let liveQrConnected = qrState.status === 'connected';
    try {
      const latestQr = await fetchWhatsAppQrStatus();
      setQrState(latestQr);
      liveQrConnected = latestQr.status === 'connected';
    } catch {
      // fallback para estado atual
    }

    const liveCanSend = liveQrConnected || integrations.whatsapp.configured;

    stopSignalRef.current = false;
    setAutoSending(true);
    let generatedCount = 0;
    let sentCount = 0;

    if (!liveCanSend) {
      showToast(
        `Gerando ${targetLeads.length} abordagens ALPHA AI... Escaneie o QR Code acima para disparar automaticamente.`,
        'info'
      );
    }

    for (let i = 0; i < targetLeads.length; i += 1) {
      if (stopSignalRef.current) break;
      const lead = targetLeads[i];
      if (!lead.phone?.trim()) continue;

      setBatchProgress({
        current: i + 1,
        total: targetLeads.length,
        sent: sentCount,
        activeCompany: lead.company_name,
      });

      const existingReady = queueMap[lead.id];
      const entry =
        existingReady?.status === 'ready' && existingReady.selectedMessage.trim()
          ? existingReady
          : await generateForLead(lead);

      if (!entry || !entry.selectedMessage.trim()) continue;
      generatedCount += 1;

      if (stopSignalRef.current) break;

      if (liveCanSend) {
        setQueueMap((prev) => ({
          ...prev,
          [lead.id]: { ...prev[lead.id], status: 'sending', error: undefined },
        }));

        try {
          await sendWhatsAppMessageApi({ phone: lead.phone, message: entry.selectedMessage });
          await recordLeadSent(lead, entry.selectedMessage);
          sentCount += 1;
          setBatchProgress({
            current: i + 1,
            total: targetLeads.length,
            sent: sentCount,
            activeCompany: lead.company_name,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Falha no envio WhatsApp.';
          setQueueMap((prev) => ({
            ...prev,
            [lead.id]: { ...prev[lead.id], status: 'error', error: message },
          }));
        }

        if (i < targetLeads.length - 1 && !stopSignalRef.current) {
          for (let s = delaySeconds; s > 0; s -= 1) {
            if (stopSignalRef.current) break;
            setCountdown(s);
            await new Promise((r) => setTimeout(r, 1000));
          }
          setCountdown(null);
        }
      }
    }

    setCountdown(null);
    setBatchProgress(null);
    setAutoSending(false);

    if (liveCanSend) {
      showToast(
        `Pipeline automático concluído: ${sentCount} de ${targetLeads.length} leads abordados no WhatsApp!`,
        sentCount > 0 ? 'success' : 'error'
      );
    } else {
      showToast(
        `${generatedCount} abordagem(ns) ALPHA AI prontas! Conecte seu WhatsApp pelo QR Code acima para disparar automaticamente.`,
        'success'
      );
    }
  };

  // Disparo 1-clique para TODOS os leads elegíveis do CRM
  const handleDispatchAllCrm = async () => {
    if (eligibleLeads.length === 0) {
      showToast('Nenhum lead elegível com telefone encontrado nos filtros atuais.', 'info');
      return;
    }

    setSelectedIds(new Set(eligibleLeads.map((l) => l.id)));

    let liveQrConnected = qrState.status === 'connected';
    try {
      const latestQr = await fetchWhatsAppQrStatus();
      setQrState(latestQr);
      liveQrConnected = latestQr.status === 'connected';
    } catch {
      // fallback
    }

    if (liveQrConnected || integrations.whatsapp.configured) {
      await runFullAutoPipeline(eligibleLeads);
      return;
    }

    // Não conectado ainda: abre o QR Code automaticamente e dispara sozinho assim que escanear!
    pendingAutoAllRef.current = eligibleLeads;
    showToast(
      `Escaneie o QR Code acima — assim que conectar, o disparo automático para ${eligibleLeads.length} lead(s) do CRM inicia sozinho!`,
      'info'
    );
    await handleConnectQr();
  };

  // Assim que o QR Code conectar, inicia automaticamente a fila pendente
  useEffect(() => {
    if (qrState.status === 'connected' && pendingAutoAllRef.current && !autoSending) {
      const queued = pendingAutoAllRef.current;
      pendingAutoAllRef.current = null;
      void runFullAutoPipeline(queued);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrState.status]);

  // Dispara automaticamente quando leads chegam do módulo Google Maps / Instagram
  const pipelineHandledRef = useRef(false);
  useEffect(() => {
    if (autoDispatchLeadIds.length === 0 || pipelineHandledRef.current) return;
    const idSet = new Set(autoDispatchLeadIds);
    const matchedLeads = leads.filter((l) => idSet.has(l.id) && Boolean(l.phone?.trim()));
    if (matchedLeads.length === 0) return;

    pipelineHandledRef.current = true;
    setTab('queue');
    setSelectedIds(new Set(matchedLeads.map((l) => l.id)));
    clearAutoDispatchTrigger();

    if (autoStartDispatch) {
      void runFullAutoPipeline(matchedLeads).finally(() => {
        pipelineHandledRef.current = false;
      });
    } else {
      pipelineHandledRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDispatchLeadIds, autoStartDispatch, leads]);

  const handleStopProcess = () => {
    stopSignalRef.current = true;
    setCountdown(null);
    showToast('Parando processo após a etapa atual...', 'info');
  };

  // Next ready lead for 1-click assisted workflow
  const nextAssistedLead = useMemo(() => {
    return eligibleLeads.find((l) => queueMap[l.id]?.status === 'ready') || null;
  }, [eligibleLeads, queueMap]);

  const readyCount = useMemo(
    () =>
      eligibleLeads.filter((l) => selectedIds.has(l.id) && queueMap[l.id]?.status === 'ready')
        .length,
    [eligibleLeads, selectedIds, queueMap]
  );

  // Reply & Objection Assistant handlers
  const replyLead = useMemo(
    () => leads.find((l) => l.id === replyLeadId) || leads[0] || null,
    [leads, replyLeadId]
  );

  const handleAnalyzeReply = async (customText?: string) => {
    const textToAnalyze = (customText ?? clientReply).trim();
    if (!replyLead || !textToAnalyze) return;
    if (customText) setClientReply(customText);

    setAnalyzingReply(true);
    setReplyAnalysis(null);
    try {
      const leadConvs = conversations.filter((c) => c.lead_id === replyLead.id);
      const res = await analyzeClientReply({
        lead: replyLead,
        clientReply: textToAnalyze,
        conversations: leadConvs,
        authorizedPricing: closerPricing,
        sellerName: closerSellerName,
      });
      setReplyAnalysis(res);
      setEditedReply(res.resposta_sugerida);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao analisar resposta.', 'error');
    } finally {
      setAnalyzingReply(false);
    }
  };

  const handleSendReplyResponse = async (mode: 'cloud' | 'wa_me') => {
    if (!replyLead || !editedReply.trim()) return;

    try {
      setSendingSingleWa(true);
      if (mode === 'cloud') {
        if (!replyLead.phone) throw new Error('Lead sem telefone cadastrado.');
        await sendWhatsAppMessageApi({ phone: replyLead.phone, message: editedReply });
      } else {
        const url = buildWhatsAppUrl(replyLead.phone, editedReply, launchMode);
        if (!url) throw new Error('Lead sem telefone cadastrado.');
        if (launchMode === 'web') {
          window.open(url, 'lead_scanner_whatsapp_web');
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      }

      if (clientReply.trim()) {
        await addConversation({
          lead_id: replyLead.id,
          channel: 'whatsapp',
          direction: 'inbound',
          message: clientReply.trim(),
        });
      }
      await addConversation({
        lead_id: replyLead.id,
        channel: 'whatsapp',
        direction: 'outbound',
        message: editedReply.trim(),
      });

      if (replyAnalysis?.etapa_sugerida) {
        await updateLead(replyLead.id, { status: replyAnalysis.etapa_sugerida });
      }

      showToast(
        mode === 'cloud'
          ? 'Resposta enviada via WhatsApp Cloud API e CRM atualizado.'
          : 'WhatsApp aberto, histórico gravado e etapa do CRM atualizada.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao enviar resposta.', 'error');
    } finally {
      setSendingSingleWa(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
              WhatsApp Auto — ALPHA VORTEX
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded border border-[#C5A46D]/40 bg-[#C5A46D]/12 text-[#E5C996]">
              ALPHA CLOSER PRO
            </span>
          </div>
          <p className="text-sm text-[#9299A3] mt-1">
            Disparo automático no WhatsApp + Agente X1 ALPHA CLOSER PRO que atende leads, identifica
            bots e quebra objeções.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs self-start sm:self-auto">
          <span
            className={`h-2 w-2 rounded-full ${
              canAutoSend ? 'bg-[#4BA36E]' : 'bg-[#C5A46D]'
            }`}
          />
          <span className="text-[#9299A3]">
            WhatsApp:{' '}
            <strong className="text-[#F5F5F5]">
              {qrState.status === 'connected'
                ? `Conectado ${qrState.phoneNumber || ''}`
                : integrations.whatsapp.configured
                  ? 'Cloud API ativa'
                  : 'Desconectado (escaneie QR)'}
            </strong>
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#262A30] pb-3 flex-wrap">
        <button
          type="button"
          onClick={() => setTab('queue')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
            tab === 'queue'
              ? 'bg-[#C5A46D] text-[#090A0C] font-semibold'
              : 'border border-[#262A30] bg-[#14161A] text-[#9299A3] hover:text-[#F5F5F5]'
          }`}
        >
          <Zap className="h-3.5 w-3.5" />
          Fila de Abordagem WhatsApp
        </button>
        <button
          type="button"
          onClick={() => setTab('closer')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
            tab === 'closer'
              ? 'bg-[#C5A46D] text-[#090A0C] font-semibold'
              : 'border border-[#262A30] bg-[#14161A] text-[#9299A3] hover:text-[#F5F5F5]'
          }`}
        >
          <Bot className="h-3.5 w-3.5" />
          Agente Closer X1 (Automático)
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              closerEnabled ? 'bg-[#4BA36E] animate-pulse' : 'bg-[#68707C]'
            }`}
          />
        </button>
        <button
          type="button"
          onClick={() => setTab('objections')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
            tab === 'objections'
              ? 'bg-[#C5A46D] text-[#090A0C] font-semibold'
              : 'border border-[#262A30] bg-[#14161A] text-[#9299A3] hover:text-[#F5F5F5]'
          }`}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Responder Lead & Quebrar Objeções (12 modelos)
        </button>
      </div>

      {/* TAB 1: AUTOMATIC / ASSISTED WHATSAPP QUEUE */}
      {tab === 'queue' && (
        <div className="space-y-4">
          {/* WhatsApp QR Code Connection Card */}
          <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div
                  className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 ${
                    qrState.status === 'connected'
                      ? 'border-[#4BA36E]/40 bg-[#4BA36E]/12 text-[#7FD4A0]'
                      : 'border-[#C5A46D]/35 bg-[#C5A46D]/10 text-[#C5A46D]'
                  }`}
                >
                  {qrState.status === 'connected' ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <QrCode className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-semibold text-[#F5F5F5]">
                      {qrState.status === 'connected'
                        ? `WhatsApp conectado via QR Code${qrState.pushName ? ` — ${qrState.pushName}` : ''}`
                        : 'Conectar WhatsApp escaneando QR Code'}
                    </h2>
                    {qrState.persistentCloudSession ? (
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded border border-[#4BA36E]/35 bg-[#4BA36E]/12 text-[#7FD4A0]">
                        Sessão permanente (Supabase)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded border border-[#262A30] bg-[#090A0C] text-[#9299A3]">
                        Sessão temporária
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9299A3] mt-0.5 leading-relaxed">
                    {qrState.status === 'connected'
                      ? `Número ativo: ${qrState.phoneNumber || 'conectado'}. O disparo automático em lote já está liberado abaixo.`
                      : 'Clique em "Gerar QR Code", abra o WhatsApp no celular → Aparelhos conectados → Conectar aparelho e aponte a câmera.'}
                  </p>
                  {!qrState.persistentCloudSession && qrState.persistentCloudReason && (
                    <p className="text-[11px] text-[#E5C996] bg-[#C5A46D]/10 border border-[#C5A46D]/30 rounded-md px-2.5 py-1.5 mt-2">
                      <strong>Por que está em Sessão temporária:</strong>{' '}
                      {qrState.persistentCloudReason}
                    </p>
                  )}
                  {qrState.lastError && (
                    <p className="text-xs text-[#DF9494] mt-1.5">{qrState.lastError}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start md:self-auto">
                {qrState.status === 'connected' ? (
                  <button
                    type="button"
                    disabled={qrActionLoading}
                    onClick={handleDisconnectQr}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B55D5D]/40 bg-[#B55D5D]/10 px-3.5 py-2 text-xs font-medium text-[#DF9494] hover:bg-[#B55D5D]/20 disabled:opacity-50"
                  >
                    {qrActionLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Unplug className="h-3.5 w-3.5" />
                    )}
                    Desconectar
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={qrActionLoading}
                      onClick={handleConnectQr}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
                    >
                      {qrActionLoading || qrState.status === 'connecting' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <QrCode className="h-3.5 w-3.5" />
                      )}
                      {qrState.status === 'qr' ? 'Atualizar QR Code' : 'Gerar QR Code'}
                    </button>
                    {(qrState.status === 'qr' || qrState.status === 'connecting') && (
                      <button
                        type="button"
                        onClick={handleDisconnectQr}
                        className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#9299A3] hover:text-[#F5F5F5]"
                      >
                        Cancelar
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Live Scannable QR Code Display */}
            {(qrState.status === 'qr' || qrState.status === 'connecting') && (
              <div className="mt-5 pt-5 border-t border-[#262A30] flex flex-col sm:flex-row items-center gap-6">
                <div className="rounded-xl bg-white p-3 shrink-0 w-[224px] h-[224px] flex items-center justify-center">
                  {qrState.qrDataUrl ? (
                    <img
                      src={qrState.qrDataUrl}
                      alt="QR Code para conectar WhatsApp"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[#090A0C] text-xs">
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <span>Gerando QR Code...</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 text-xs text-[#9299A3]">
                  <p className="text-sm font-medium text-[#F5F5F5] flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[#C5A46D]" />
                    Como conectar em 10 segundos:
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                    <li>Abra o <strong className="text-[#F5F5F5]">WhatsApp</strong> no seu celular.</li>
                    <li>
                      Toque em <strong className="text-[#F5F5F5]">Mais opções (⋮)</strong> ou{' '}
                      <strong className="text-[#F5F5F5]">Configurações</strong> →{' '}
                      <strong className="text-[#F5F5F5]">Aparelhos conectados</strong>.
                    </li>
                    <li>
                      Toque em <strong className="text-[#F5F5F5]">Conectar aparelho</strong> e aponte
                      a câmera para o QR Code ao lado.
                    </li>
                  </ol>
                  <p className="text-[11px] text-[#68707C] pt-1">
                    O QR Code atualiza automaticamente. Recomenda-se usar número dedicado, intervalo
                    de 30–60s entre envios e respeitar pedidos de não contato.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Controls Card */}
          <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap flex-1">
                <div className="relative flex-1 min-w-[210px] max-w-xs">
                  <Search className="h-3.5 w-3.5 text-[#9299A3] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar empresa, nicho ou cidade..."
                    className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] pl-8 pr-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs text-[#F5F5F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyWithoutSite}
                    onChange={(e) => setOnlyWithoutSite(e.target.checked)}
                    className="rounded border-[#343A43] accent-[#C5A46D]"
                  />
                  Apenas sem site
                </label>

                <label className="inline-flex items-center gap-1.5 text-xs text-[#F5F5F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyNotApproached}
                    onChange={(e) => setOnlyNotApproached(e.target.checked)}
                    className="rounded border-[#343A43] accent-[#C5A46D]"
                  />
                  Ainda não abordados
                </label>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={selectAllEligible}
                  className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F5F5] hover:border-[#343A43]"
                >
                  Selecionar todos ({eligibleLeads.length})
                </button>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="text-xs text-[#9299A3] hover:text-[#F5F5F5] px-2"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-[#262A30] items-end">
              {/* Modo 1ª mensagem curta: somente "Oi, tudo bem?" */}
              <div className="md:col-span-12">
                <label className="flex items-start gap-2.5 rounded-lg border border-[#4BA36E]/35 bg-[#4BA36E]/8 px-3.5 py-2.5 text-xs text-[#9299A3] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shortGreetingFirst}
                    onChange={(e) => toggleShortGreetingFirst(e.target.checked)}
                    className="mt-0.5 rounded border-[#343A43] accent-[#4BA36E]"
                  />
                  <span>
                    <strong className="text-[#F5F5F5]">
                      1ª mensagem curta (&quot;Oi, tudo bem?&quot;) antes da abordagem
                    </strong>{' '}
                    — envia apenas um cumprimento natural primeiro; quando o lead responder, o{' '}
                    <strong className="text-[#7FD4A0]">ALPHA CLOSER PRO</strong> inicia o Funil X1
                    perguntando como trabalham hoje (sem assumir que não têm site/cardápio).
                  </span>
                </label>
              </div>

              {/* Estilo / Modelo de Mensagem do Usuário */}
              <div className="md:col-span-12 rounded-lg border border-[#262A30] bg-[#090A0C]/80 p-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <FileText className="h-3.5 w-3.5 text-[#C5A46D]" />
                    <label className="text-xs font-medium text-[#F5F5F5]">
                      Estilo / Modelo de Mensagem (gera variações automáticas)
                    </label>
                    {messageTemplate.trim() ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#4BA36E]/40 bg-[#4BA36E]/12 px-2 py-0.5 text-[10px] font-medium text-[#7FD4A0]">
                        Ativo — gerando variações do seu modelo
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-[#262A30] bg-[#14161A] px-2 py-0.5 text-[10px] text-[#9299A3]">
                        Opcional (padrão ALPHA AI)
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
                  placeholder="Cole ou escreva aqui o modelo da mensagem que você quer usar. Ex: Opa, tudo bem? Vi a {empresa} em {cidade} no Google e notei que vocês ainda não têm site... A IA vai criar variações naturais diferentes para cada lead seguindo exatamente esse estilo!"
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
                    Salvo automaticamente • cada lead recebe uma variação única
                  </span>
                </div>
              </div>

              <div className="md:col-span-6">
                <label className="block text-[11px] text-[#9299A3] mb-1">
                  Instrução extra para a ALPHA PROSPECT AI (opcional)
                </label>
                <input
                  type="text"
                  value={customInstruction}
                  onChange={(e) => setCustomInstruction(e.target.value)}
                  placeholder="Ex: Assinar como Vitor da Alpha Vortex"
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-[11px] text-[#9299A3] mb-1">
                  Modo de abertura gratuito
                </label>
                <select
                  value={launchMode}
                  onChange={(e) => {
                    const next = e.target.value as WhatsAppLaunchMode;
                    setLaunchMode(next);
                    setWhatsAppLaunchMode(next);
                  }}
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-2.5 py-2 text-xs text-[#F5F5F5]"
                >
                  <option value="web">WhatsApp Web Direto (Chromebook/PC)</option>
                  <option value="app">WhatsApp App (Celular / wa.me)</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] text-[#9299A3] mb-1">Intervalo API</label>
                <select
                  value={delaySeconds}
                  onChange={(e) => setDelaySeconds(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-2.5 py-2 text-xs text-[#F5F5F5]"
                >
                  <option value={15}>15 segundos</option>
                  <option value={25}>25 segundos</option>
                  <option value={45}>45 segundos</option>
                  <option value={60}>60 segundos</option>
                </select>
              </div>

              <div className="md:col-span-12 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[#262A30]/70">
                <span className="text-xs text-[#9299A3]">
                  <strong className="text-[#F5F5F5]">{eligibleLeads.length}</strong> lead(s)
                  elegível(is) no CRM prontos para abordagem
                </span>

                <div className="flex items-center justify-end gap-2 flex-wrap">
                {generatingBatch || autoSending ? (
                  <button
                    type="button"
                    onClick={handleStopProcess}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#B55D5D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c56c6c]"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Parar {countdown !== null ? `(próximo em ${countdown}s)` : ''}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={eligibleLeads.length === 0}
                      onClick={() => void handleDispatchAllCrm()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#4BA36E] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#5bb57f] disabled:opacity-40"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Disparar Automático para TODOS do CRM ({eligibleLeads.length})
                    </button>

                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        onClick={handleGenerateBatch}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs font-medium text-[#C5A46D] hover:border-[#C5A46D]/50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Só gerar IA ({selectedIds.size})
                      </button>
                    )}

                    {selectedIds.size > 0 && selectedIds.size < eligibleLeads.length && (
                      <button
                        type="button"
                        onClick={() => {
                          const targets = eligibleLeads.filter((l) => selectedIds.has(l.id));
                          void runFullAutoPipeline(targets);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E]"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        Disparar selecionados ({selectedIds.size})
                      </button>
                    )}

                    {canAutoSend && readyCount > 0 && (
                      <button
                        type="button"
                        onClick={handleStartAutoDispatch}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#4BA36E]/50 bg-[#4BA36E]/12 px-3 py-2 text-xs font-medium text-[#7FD4A0] hover:bg-[#4BA36E]/20"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Disparar prontas ({readyCount})
                      </button>
                    )}

                    {!canAutoSend && nextAssistedLead && (
                      <button
                        type="button"
                        onClick={() => void handleSendAssistedOne(nextAssistedLead)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#4BA36E]/50"
                      >
                        <Send className="h-3.5 w-3.5 text-[#7FD4A0]" />
                        Modo 1-Clique ({readyCount})
                      </button>
                    )}
                  </>
                )}
                </div>
              </div>

              {batchProgress && (
                <div className="md:col-span-12 rounded-lg border border-[#4BA36E]/35 bg-[#090A0C] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                    <span className="text-[#F5F5F5] font-medium flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7FD4A0]" />
                      Disparando {batchProgress.current} de {batchProgress.total}:{' '}
                      <strong className="text-[#C5A46D]">{batchProgress.activeCompany}</strong>
                    </span>
                    <span className="text-[#9299A3] tabular-nums">
                      {batchProgress.sent} enviada(s)
                      {countdown !== null ? ` • Próximo envio em ${countdown}s` : ''}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#14161A] border border-[#262A30] overflow-hidden">
                    <div
                      className="h-full bg-[#4BA36E] transition-all duration-300"
                      style={{
                        width: `${Math.round((batchProgress.current / batchProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Queue List */}
          {eligibleLeads.length === 0 ? (
            <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-10 text-center text-xs text-[#9299A3]">
              Nenhum lead com telefone disponível nos filtros atuais. Importe empresas sem site no{' '}
              <button
                type="button"
                onClick={() => setActivePage('google-maps')}
                className="text-[#C5A46D] hover:underline font-medium"
              >
                Google Maps
              </button>{' '}
              ou desmarque o filtro "Ainda não abordados".
            </div>
          ) : (
            <div className="space-y-3">
              {eligibleLeads.map((lead) => {
                const checked = selectedIds.has(lead.id);
                const entry = queueMap[lead.id];
                const stage = STAGE_MAP[lead.status];

                return (
                  <div
                    key={lead.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      entry?.status === 'sent'
                        ? 'border-[#4BA36E]/40 bg-[#14161A]/60'
                        : checked
                          ? 'border-[#C5A46D]/45 bg-[#14161A]'
                          : 'border-[#262A30] bg-[#14161A]'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLead(lead.id)}
                          className="mt-1 h-4 w-4 rounded border-[#343A43] bg-[#090A0C] accent-[#C5A46D] cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setSelectedLeadIdForModal(lead.id)}
                              className="text-sm font-semibold text-[#F5F5F5] hover:text-[#C5A46D]"
                            >
                              {lead.company_name}
                            </button>
                            {!lead.has_website && (
                              <span className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996]">
                                Sem site
                              </span>
                            )}
                            <span className="px-2 py-0.5 text-[10px] rounded border border-[#262A30] bg-[#090A0C] text-[#9299A3]">
                              {stage.label}
                            </span>
                            {entry?.score !== null && entry?.score !== undefined && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded border border-[#4BA36E]/35 bg-[#4BA36E]/12 text-[#7FD4A0] tabular-nums">
                                <Award className="h-3 w-3" />
                                Nota {entry.score}/100
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#9299A3] mt-1">
                            {[lead.phone, lead.niche, lead.city].filter(Boolean).join(' • ')}
                          </p>
                          {entry?.recommendedService && (
                            <p className="text-[11px] text-[#C5A46D] mt-1">
                              Serviço: {entry.recommendedService} • Técnica: {entry.technique}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {entry?.status === 'generating' && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#C5A46D]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ALPHA AI analisando...
                          </span>
                        )}
                        {entry?.status === 'sending' && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#7FD4A0]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Enviando...
                          </span>
                        )}
                        {entry?.status === 'sent' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#7FD4A0]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Enviada
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={entry?.status === 'generating' || autoSending}
                          onClick={() => void generateForLead(lead)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#262A30] bg-[#090A0C] px-2.5 py-1.5 text-xs text-[#F5F5F5] hover:border-[#C5A46D]/60 disabled:opacity-40"
                        >
                          {entry?.bundle ? (
                            <RefreshCw className="h-3 w-3 text-[#C5A46D]" />
                          ) : (
                            <Sparkles className="h-3 w-3 text-[#C5A46D]" />
                          )}
                          {entry?.bundle ? 'Regerar' : 'Gerar IA'}
                        </button>

                        {entry?.selectedMessage && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleSendAssistedOne(lead)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4BA36E] px-3 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#5bb57f]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              WhatsApp 1-Clique
                            </button>

                            {canAutoSend && (
                              <button
                                type="button"
                                disabled={entry.status === 'sending'}
                                onClick={async () => {
                                  try {
                                    setQueueMap((prev) => ({
                                      ...prev,
                                      [lead.id]: { ...prev[lead.id], status: 'sending' },
                                    }));
                                    await sendWhatsAppMessageApi({
                                      phone: lead.phone || '',
                                      message: entry.selectedMessage,
                                    });
                                    await recordLeadSent(lead, entry.selectedMessage);
                                    showToast(
                                      `Enviado automaticamente via Cloud API para ${lead.company_name}.`,
                                      'success'
                                    );
                                  } catch (err) {
                                    showToast(
                                      err instanceof Error ? err.message : 'Erro no envio Cloud API.',
                                      'error'
                                    );
                                    setQueueMap((prev) => ({
                                      ...prev,
                                      [lead.id]: { ...prev[lead.id], status: 'ready' },
                                    }));
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#4BA36E]/50 bg-[#4BA36E]/12 px-3 py-1.5 text-xs font-medium text-[#7FD4A0] hover:bg-[#4BA36E]/20"
                              >
                                <Send className="h-3 w-3" />
                                Enviar API
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {entry?.error && (
                      <p className="mt-2.5 text-xs text-[#DF9494] bg-[#B55D5D]/10 border border-[#B55D5D]/30 rounded-lg px-3 py-2">
                        {entry.error}
                      </p>
                    )}

                    {entry?.selectedMessage && (
                      <div className="mt-3 pl-7 space-y-2">
                        <textarea
                          rows={2}
                          value={entry.selectedMessage}
                          onChange={(e) =>
                            setQueueMap((prev) => ({
                              ...prev,
                              [lead.id]: { ...prev[lead.id], selectedMessage: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] leading-relaxed focus:border-[#C5A46D] focus:outline-none"
                        />
                        {entry.bundle && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] text-[#68707C]">Trocar abordagem:</span>
                            {entry.bundle.abordagens.map((ab) => (
                              <button
                                key={ab.key}
                                type="button"
                                onClick={() =>
                                  setQueueMap((prev) => ({
                                    ...prev,
                                    [lead.id]: {
                                      ...prev[lead.id],
                                      selectedMessage: ab.mensagem,
                                      score: ab.pontuacao.total,
                                    },
                                  }))
                                }
                                className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                                  entry.selectedMessage === ab.mensagem
                                    ? 'border-[#C5A46D] bg-[#C5A46D]/15 text-[#E5C996]'
                                    : 'border-[#262A30] bg-[#090A0C] text-[#9299A3] hover:text-[#F5F5F5]'
                                }`}
                              >
                                {ab.key} ({ab.pontuacao.total})
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ALPHA CLOSER PRO — AGENTE AUTOMÁTICO WHATSAPP */}
      {tab === 'closer' && (
        <AlphaCloserPanel
          leads={leads}
          whatsappConnected={qrState.status === 'connected'}
          onConfigChange={(pricing, seller) => {
            setCloserPricing(pricing);
            setCloserSellerName(seller);
            fetchAlphaCloserStatus()
              .then((st) => setCloserEnabled(st.config.enabled))
              .catch(() => {});
          }}
          showToast={showToast}
        />
      )}

      {/* TAB 3: REPLY & OBJECTION INTELLIGENCE (ALPHA CLOSER PRO) */}
      {tab === 'objections' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                ALPHA CLOSER PRO — Objeções & Bots
              </h2>
              <p className="text-xs text-[#9299A3] mt-1">
                Cole a mensagem recebida no WhatsApp (ou clique em uma objeção/menu automático) para
                receber a resposta X1 no padrão ALPHA CLOSER PRO usando seus preços autorizados.
              </p>
            </div>

            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Lead</label>
              <select
                value={replyLead?.id || ''}
                onChange={(e) => {
                  setReplyLeadId(e.target.value);
                  setReplyAnalysis(null);
                }}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5]"
              >
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.company_name} ({STAGE_MAP[l.status].label})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#9299A3] mb-1.5">
                Objeções & testes rápidos (clique para gerar)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_OBJECTIONS.map((obj) => (
                  <button
                    key={obj}
                    type="button"
                    disabled={!replyLead || analyzingReply}
                    onClick={() => void handleAnalyzeReply(obj)}
                    className="px-2.5 py-1 text-[11px] rounded-md border border-[#262A30] bg-[#090A0C] text-[#9299A3] hover:text-[#F5F5F5] hover:border-[#C5A46D]/50 transition-colors"
                  >
                    {obj.length > 36 ? `${obj.slice(0, 34)}…` : obj}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9299A3] mb-1">
                Ou cole a resposta real do cliente
              </label>
              <textarea
                rows={3}
                value={clientReply}
                onChange={(e) => setClientReply(e.target.value)}
                placeholder='Ex: "Qual o valor de um site?" ou "Já tenho Instagram, preciso mesmo de site?"'
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={!replyLead || !clientReply.trim() || analyzingReply}
              onClick={() => void handleAnalyzeReply()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C5A46D] px-4 py-2.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-40"
            >
              {analyzingReply ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  ALPHA CLOSER analisando...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Analisar e gerar resposta ALPHA CLOSER PRO
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4">
            {!replyAnalysis ? (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-6">
                <MessageCircle className="h-8 w-8 text-[#262A30] mb-3" />
                <p className="text-sm font-medium text-[#F5F5F5]">
                  Aguardando resposta ou objeção do cliente
                </p>
                <p className="text-xs text-[#9299A3] mt-1 max-w-md">
                  O ALPHA CLOSER PRO identifica se é responsável, bot/menu automático ou contato
                  pessoal, aplica quebra de objeções X1 e usa seus preços autorizados.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#262A30] pb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-[#9299A3]">Classificação:</span>
                    <span
                      className={`px-2.5 py-0.5 text-xs font-semibold rounded-md border ${
                        replyAnalysis.deve_encerrar_contato
                          ? 'border-[#B55D5D]/50 bg-[#B55D5D]/15 text-[#DF9494]'
                          : 'border-[#C5A46D]/40 bg-[#C5A46D]/12 text-[#E5C996]'
                      }`}
                    >
                      {replyAnalysis.classificacao}
                    </span>
                    {replyAnalysis.tipo_contato && (
                      <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#262A30] bg-[#090A0C] text-[#9299A3]">
                        {replyAnalysis.tipo_contato === 'atendimento_automatizado'
                          ? 'Bot / Menu Automático'
                          : replyAnalysis.tipo_contato === 'contato_pessoal'
                            ? 'Contato Pessoal'
                            : replyAnalysis.tipo_contato === 'empresa_sem_decisor'
                              ? 'Atendente (sem decisão)'
                              : 'Responsável / Empresa'}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#9299A3]">
                    Etapa sugerida:{' '}
                    <strong className="text-[#F5F5F5]">
                      {STAGE_MAP[replyAnalysis.etapa_sugerida]?.label ||
                        replyAnalysis.etapa_sugerida}
                    </strong>
                  </span>
                </div>

                {replyAnalysis.deve_encerrar_contato && (
                  <div className="rounded-lg border border-[#B55D5D]/40 bg-[#B55D5D]/10 p-3 flex items-start gap-2.5 text-xs text-[#DF9494]">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Pedido de encerramento / sem interesse detectado. Pela regra inegociável da
                      ALPHA VORTEX, não insista — apenas encerre educadamente e mova para Perdido.
                    </span>
                  </div>
                )}

                <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3.5 text-xs text-[#9299A3]">
                  <span className="text-[#C5A46D] font-semibold uppercase tracking-wider text-[10px] block mb-1">
                    Estratégia consultiva
                  </span>
                  {replyAnalysis.estrategia}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#F5F5F5] mb-1.5">
                    Resposta sugerida (pronta para WhatsApp)
                  </label>
                  <textarea
                    rows={4}
                    value={editedReply}
                    onChange={(e) => setEditedReply(e.target.value)}
                    className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2.5 text-sm text-[#F5F5F5] leading-relaxed focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>

                {replyAnalysis.oferta_previa_gratuita && (
                  <div className="rounded-lg border border-[#C5A46D]/30 bg-[#C5A46D]/6 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C5A46D]">
                        Oferta de Prévia Gratuita (Seção 10)
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditedReply(replyAnalysis.oferta_previa_gratuita || '')}
                        className="text-[11px] text-[#E5C996] hover:underline"
                      >
                        Usar esta mensagem
                      </button>
                    </div>
                    <p className="text-xs text-[#F5F5F5] leading-relaxed">
                      {replyAnalysis.oferta_previa_gratuita}
                    </p>
                  </div>
                )}

                <p className="text-xs text-[#9299A3]">
                  <strong className="text-[#F5F5F5]">Próximo passo:</strong>{' '}
                  {replyAnalysis.proximo_passo}
                </p>

                <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-[#262A30]">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(editedReply);
                      showToast('Resposta copiada.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] hover:border-[#343A43]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar
                  </button>

                  <button
                    type="button"
                    disabled={sendingSingleWa || !replyLead?.phone}
                    onClick={() => void handleSendReplyResponse('wa_me')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4BA36E] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#5bb57f] disabled:opacity-40"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Responder no WhatsApp
                  </button>

                  {canAutoSend && (
                    <button
                      type="button"
                      disabled={sendingSingleWa || !replyLead?.phone}
                      onClick={() => void handleSendReplyResponse('cloud')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Enviar automático (Cloud API)
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
