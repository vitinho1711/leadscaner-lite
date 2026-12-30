import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Power,
  RefreshCw,
  Save,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  fetchAlphaCloserStatus,
  syncLeadsForCloserApi,
  updateAlphaCloserConfigApi,
} from '../../lib/api';
import { STAGE_MAP } from '../../lib/constants';
import type { AlphaCloserStatus, CloserContactType, Lead } from '../../types';

interface Props {
  leads: Lead[];
  whatsappConnected: boolean;
  onConfigChange?: (authorizedPricing: string, sellerName: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const CONTACT_TYPE_LABELS: Record<CloserContactType | 'desconhecido', string> = {
  responsavel_empresa: 'Responsável / Empresa',
  atendimento_automatizado: 'Bot / Menu Automático',
  empresa_sem_decisor: 'Atendente (sem decisão)',
  contato_pessoal: 'Contato Pessoal',
  desconhecido: 'Fora do CRM',
};

export const AlphaCloserPanel: React.FC<Props> = ({
  leads,
  whatsappConnected,
  onConfigChange,
  showToast,
}) => {
  const [status, setStatus] = useState<AlphaCloserStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [sellerName, setSellerName] = useState('Vitor');
  const [authorizedPricing, setAuthorizedPricing] = useState('');
  const [onlyApproachedLeads, setOnlyApproachedLeads] = useState(true);
  const [autoUpdateCrmStage, setAutoUpdateCrmStage] = useState(true);

  const loadStatus = async (syncForm = false) => {
    try {
      const data = await fetchAlphaCloserStatus();
      setStatus(data);
      if (syncForm) {
        setSellerName(data.config.sellerName || 'Vitor');
        setAuthorizedPricing(data.config.authorizedPricing || '');
        setOnlyApproachedLeads(data.config.onlyApproachedLeads);
        setAutoUpdateCrmStage(data.config.autoUpdateCrmStage);
      }
      onConfigChange?.(data.config.authorizedPricing || '', data.config.sellerName || 'Vitor');
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus(true);
  }, []);

  // Sincroniza leads locais com o backend como garantia extra além do Supabase
  useEffect(() => {
    if (leads.length === 0) return;
    syncLeadsForCloserApi(leads).catch(() => {
      // ignore sync error
    });
  }, [leads]);

  // Atualiza log em tempo real a cada 6s enquanto o agente estiver ligado
  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadStatus(false);
    }, 6_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleToggleEnabled = async () => {
    if (!status) return;
    const nextEnabled = !status.config.enabled;
    if (nextEnabled && !whatsappConnected) {
      showToast('Conecte seu WhatsApp escaneando o QR Code acima antes de ligar o agente.', 'info');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateAlphaCloserConfigApi({
        enabled: nextEnabled,
        sellerName: sellerName.trim() || 'Vitor',
        authorizedPricing,
        onlyApproachedLeads,
        autoUpdateCrmStage,
      });
      setStatus(updated);
      onConfigChange?.(updated.config.authorizedPricing, updated.config.sellerName);
      showToast(
        nextEnabled
          ? 'ALPHA CLOSER PRO LIGADO! Respondendo automaticamente apenas leads do CRM.'
          : 'ALPHA CLOSER PRO pausado.',
        nextEnabled ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar agente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const updated = await updateAlphaCloserConfigApi({
        sellerName: sellerName.trim() || 'Vitor',
        authorizedPricing,
        onlyApproachedLeads,
        autoUpdateCrmStage,
      });
      setStatus(updated);
      onConfigChange?.(updated.config.authorizedPricing, updated.config.sellerName);
      showToast('Configurações e preços autorizados do ALPHA CLOSER PRO salvos!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar configurações.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-10 flex items-center justify-center gap-2 text-xs text-[#9299A3]">
        <Loader2 className="h-4 w-4 animate-spin text-[#C5A46D]" />
        Carregando ALPHA CLOSER PRO...
      </div>
    );
  }

  const enabled = Boolean(status?.config.enabled);

  return (
    <div className="space-y-4">
      {/* Banner principal + Toggle Liga/Desliga */}
      <div
        className={`rounded-xl border p-5 space-y-4 transition-colors ${
          enabled
            ? 'border-[#4BA36E]/50 bg-[#14161A]'
            : 'border-[#262A30] bg-[#14161A]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Bot className="h-4 w-4 text-[#C5A46D]" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                ALPHA CLOSER PRO — Agente de Vendas X1 no WhatsApp
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  enabled
                    ? 'border-[#4BA36E]/50 bg-[#4BA36E]/15 text-[#7FD4A0]'
                    : 'border-[#262A30] bg-[#090A0C] text-[#9299A3]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    enabled ? 'bg-[#4BA36E] animate-pulse' : 'bg-[#68707C]'
                  }`}
                />
                {enabled ? 'LIGADO — Atendendo leads' : 'DESLIGADO'}
              </span>
            </div>
            <p className="text-xs text-[#9299A3]">
              Identifica bots/menus automáticos, pede transferência para humano, quebra objeções X1,
              conduz para demonstração gratuita e atualiza seu CRM automaticamente.
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleToggleEnabled()}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold shrink-0 transition-colors disabled:opacity-50 ${
              enabled
                ? 'bg-[#B55D5D] text-white hover:bg-[#c56c6c]'
                : 'bg-[#4BA36E] text-[#090A0C] hover:bg-[#5bb57f]'
            }`}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Power className="h-4 w-4" />
            )}
            {enabled ? 'Pausar Agente Automático' : 'Ligar Agente Automático'}
          </button>
        </div>

        {/* Selo de Proteção Absoluta */}
        <div className="rounded-lg border border-[#4BA36E]/30 bg-[#090A0C] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#9299A3]">
          <ShieldCheck className="h-4 w-4 text-[#7FD4A0] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#F5F5F5]">Proteção de privacidade (Seção 2):</strong> o agente
            responde <strong className="text-[#7FD4A0]">SOMENTE números cadastrados como leads no CRM</strong>.
            Contatos pessoais, familiares, amigos e grupos são ignorados automaticamente e nunca
            recebem resposta.
          </span>
        </div>

        {/* Mini KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3">
            <span className="text-[10px] uppercase tracking-wider text-[#9299A3]">
              Respostas X1
            </span>
            <p className="text-lg font-semibold text-[#F5F5F5] mt-0.5 tabular-nums">
              {status?.stats.repliedCount ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3">
            <span className="text-[10px] uppercase tracking-wider text-[#9299A3]">
              Bots transferidos
            </span>
            <p className="text-lg font-semibold text-[#C5A46D] mt-0.5 tabular-nums">
              {status?.stats.botTransferCount ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3">
            <span className="text-[10px] uppercase tracking-wider text-[#9299A3]">
              Pessoais ignorados
            </span>
            <p className="text-lg font-semibold text-[#7FD4A0] mt-0.5 tabular-nums">
              {status?.stats.ignoredPersonalCount ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3">
            <span className="text-[10px] uppercase tracking-wider text-[#9299A3]">
              Recusas respeitadas
            </span>
            <p className="text-lg font-semibold text-[#9299A3] mt-0.5 tabular-nums">
              {status?.stats.closedOptOutCount ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Configurações + Preços Autorizados */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#F5F5F5]">
            Configurações & Preços Autorizados
          </h3>

          <div>
            <label className="block text-xs text-[#9299A3] mb-1">
              Nome do vendedor (usado na apresentação)
            </label>
            <input
              type="text"
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
              placeholder="Ex: Vitor"
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#9299A3] mb-1">
              Preços autorizados e condições (Seções 8 e 12)
            </label>
            <textarea
              rows={5}
              value={authorizedPricing}
              onChange={(e) => setAuthorizedPricing(e.target.value)}
              placeholder={`Ex:\n- Cardápio digital próprio: R$ 690 (ou 3x sem juros)\n- Landing page profissional: R$ 950\n- Site institucional completo: R$ 1.500\n- Sistemas sob medida: orçamento após diagnóstico`}
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none leading-relaxed"
            />
            <p className="text-[11px] text-[#68707C] mt-1">
              O agente informa apenas valores escritos aqui quando o cliente pedir objetivamente. Se
              ficar vazio, nunca inventa preço — investiga a necessidade e oferece demonstração
              gratuita.
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-start gap-2 text-xs text-[#9299A3] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyApproachedLeads}
                onChange={(e) => setOnlyApproachedLeads(e.target.checked)}
                className="mt-0.5 rounded border-[#343A43] accent-[#C5A46D]"
              />
              <span>
                Responder apenas leads que já receberam abordagem (evita responder leads novos ainda
                não disparados)
              </span>
            </label>

            <label className="flex items-start gap-2 text-xs text-[#9299A3] cursor-pointer">
              <input
                type="checkbox"
                checked={autoUpdateCrmStage}
                onChange={(e) => setAutoUpdateCrmStage(e.target.checked)}
                className="mt-0.5 rounded border-[#343A43] accent-[#C5A46D]"
              />
              <span>
                Mover etapa do lead automaticamente no CRM (Respondeu, Interessado, Negociação ou
                Perdido)
              </span>
            </label>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveSettings()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C5A46D] px-4 py-2.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Salvar configurações do agente
          </button>
        </div>

        {/* Log em Tempo Real */}
        <div className="lg:col-span-7 rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F5F5]">
                Atividade em Tempo Real do ALPHA CLOSER PRO
              </h3>
              <p className="text-[11px] text-[#9299A3]">
                Atualiza automaticamente a cada 6 segundos • Salvo no histórico do CRM
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadStatus(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#262A30] bg-[#090A0C] px-2.5 py-1.5 text-[11px] text-[#9299A3] hover:text-[#F5F5F5]"
            >
              <RefreshCw className="h-3 w-3" />
              Atualizar
            </button>
          </div>

          {!status?.logs.length ? (
            <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-8 text-center space-y-2">
              <CheckCircle2 className="h-6 w-6 text-[#262A30] mx-auto" />
              <p className="text-xs font-medium text-[#F5F5F5]">
                Nenhuma mensagem recebida ainda
              </p>
              <p className="text-[11px] text-[#9299A3] max-w-md mx-auto">
                Quando um lead responder no seu WhatsApp conectado com o agente ligado, a análise e
                a resposta X1 enviada aparecem aqui na hora.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
              {status.logs.map((log) => {
                const isIgnored =
                  log.action === 'ignored_personal' ||
                  log.action === 'ignored_stage' ||
                  log.action === 'paused_bot_loop';
                return (
                  <div
                    key={log.id}
                    className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isIgnored ? (
                          <UserX className="h-3.5 w-3.5 text-[#68707C]" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5 text-[#7FD4A0]" />
                        )}
                        <span className="font-semibold text-[#F5F5F5]">
                          {log.companyName || `Fora do CRM (${log.phoneMasked})`}
                        </span>
                        <span className="rounded border border-[#262A30] bg-[#14161A] px-1.5 py-0.5 text-[10px] text-[#C5A46D]">
                          {CONTACT_TYPE_LABELS[log.contactType]}
                        </span>
                        {log.classification && (
                          <span className="rounded border border-[#4BA36E]/35 bg-[#4BA36E]/10 px-1.5 py-0.5 text-[10px] text-[#7FD4A0]">
                            {log.classification}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-[#68707C]">
                        {new Date(log.timestamp).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#9299A3]">
                      <strong className="text-[#F5F5F5]">Recebido:</strong> {log.incomingPreview}
                    </p>

                    {log.replyPreview && (
                      <p className="text-[11px] text-[#E5C996] bg-[#14161A] rounded px-2.5 py-1.5 border border-[#C5A46D]/25">
                        <strong>ALPHA CLOSER enviou:</strong> {log.replyPreview}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#68707C] flex-wrap">
                      <span>{log.note}</span>
                      {log.suggestedStage && STAGE_MAP[log.suggestedStage as keyof typeof STAGE_MAP] && (
                        <span className="text-[#9299A3]">
                          Etapa: {STAGE_MAP[log.suggestedStage as keyof typeof STAGE_MAP].label}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
