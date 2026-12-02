import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Globe,
  MapPin,
  MessageCircleReply,
  Plus,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { InstagramIcon } from '../components/ui/Icons';
import { CreateLeadModal } from '../components/crm/CreateLeadModal';
import { useApp } from '../context/AppContext';
import { PIPELINE_STAGES, SOURCE_LABELS, STAGE_MAP } from '../lib/constants';
import { formatDate } from '../lib/utils';

export const DashboardPage: React.FC = () => {
  const {
    leads,
    integrations,
    setActivePage,
    setSelectedLeadIdForModal,
    openAiForLead,
  } = useApp();

  const [createOpen, setCreateOpen] = useState(false);

  const metrics = useMemo(() => {
    const total = leads.length;
    const withoutWebsite = leads.filter((l) => !l.has_website).length;
    const approachedStatuses = new Set([
      'abordagem_enviada',
      'respondeu',
      'interessado',
      'reuniao_agendada',
      'negociacao',
      'fechado',
      'perdido',
    ]);
    const repliedStatuses = new Set([
      'respondeu',
      'interessado',
      'reuniao_agendada',
      'negociacao',
      'fechado',
    ]);
    const meetingStatuses = new Set(['reuniao_agendada', 'negociacao', 'fechado']);

    const approached = leads.filter((l) => approachedStatuses.has(l.status)).length;
    const replied = leads.filter((l) => repliedStatuses.has(l.status)).length;
    const meetings = leads.filter((l) => meetingStatuses.has(l.status)).length;
    const closed = leads.filter((l) => l.status === 'fechado').length;

    const conversionRate = total > 0 ? (closed / total) * 100 : 0;
    const replyRate = approached > 0 ? (replied / approached) * 100 : 0;

    return {
      total,
      withoutWebsite,
      approached,
      replied,
      meetings,
      closed,
      conversionRate,
      replyRate,
    };
  }, [leads]);

  const stageCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const st of PIPELINE_STAGES) map.set(st.key, 0);
    for (const lead of leads) {
      map.set(lead.status, (map.get(lead.status) || 0) + 1);
    }
    return PIPELINE_STAGES.map((st) => ({
      ...st,
      count: map.get(st.key) || 0,
    }));
  }, [leads]);

  const maxStageCount = Math.max(1, ...stageCounts.map((s) => s.count));

  const sourceBreakdown = useMemo(() => {
    const counts = {
      google_maps: 0,
      instagram: 0,
      manual: 0,
      csv: 0,
    };
    for (const l of leads) {
      counts[l.source] = (counts[l.source] || 0) + 1;
    }
    return counts;
  }, [leads]);

  const recentLeads = useMemo(() => leads.slice(0, 8), [leads]);

  const missingCoreApis =
    !integrations.googlePlaces.configured || !integrations.ai.configured || !integrations.supabase.configured;

  const kpiCards = [
    {
      label: 'Total de leads encontrados',
      value: metrics.total,
      helper:
        metrics.total > 0
          ? `${sourceBreakdown.google_maps} Maps • ${sourceBreakdown.instagram} Instagram`
          : 'Comece prospectando ou importando',
      icon: Users,
      accent: false,
    },
    {
      label: 'Leads sem site',
      value: metrics.withoutWebsite,
      helper:
        metrics.total > 0
          ? `${Math.round((metrics.withoutWebsite / metrics.total) * 100)}% da base (prioridade)`
          : 'Oportunidades prioritárias',
      icon: Globe,
      accent: true,
    },
    {
      label: 'Leads abordados',
      value: metrics.approached,
      helper:
        metrics.total > 0
          ? `${Math.round((metrics.approached / metrics.total) * 100)}% da base contatada`
          : 'Nenhum contato registrado',
      icon: Send,
      accent: false,
    },
    {
      label: 'Leads que responderam',
      value: metrics.replied,
      helper:
        metrics.approached > 0
          ? `Taxa de resposta: ${metrics.replyRate.toFixed(1)}%`
          : 'Aguardando abordagens',
      icon: MessageCircleReply,
      accent: false,
    },
    {
      label: 'Reuniões agendadas',
      value: metrics.meetings,
      helper: `${metrics.closed} negócio(s) fechado(s)`,
      icon: CalendarCheck,
      accent: false,
    },
    {
      label: 'Taxa de conversão',
      value: `${metrics.conversionRate.toFixed(1)}%`,
      helper: `${metrics.closed} de ${metrics.total} leads fechados`,
      icon: TrendingUp,
      accent: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">Dashboard</h1>
          <p className="text-sm text-[#9299A3] mt-1">
            Visão geral da operação de prospecção, oportunidades sem site e funil comercial.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#14161A] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo lead
          </button>
          <button
            type="button"
            onClick={() => setActivePage('google-maps')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] transition-colors"
          >
            <MapPin className="h-3.5 w-3.5" />
            Prospectar no Maps
          </button>
        </div>
      </div>

      {/* API Readiness Strip (transparent status, never hides missing credentials) */}
      {missingCoreApis && (
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg border border-[#C5A46D]/30 bg-[#C5A46D]/10 flex items-center justify-center text-[#C5A46D] shrink-0">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-[#F5F5F5]">
                Configure suas credenciais de API para ativar 100% dos módulos
              </p>
              <div className="flex items-center gap-3 mt-1.5 flex-wrap text-xs text-[#9299A3]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      integrations.supabase.configured ? 'bg-[#4BA36E]' : 'bg-[#C5A46D]'
                    }`}
                  />
                  Supabase: {integrations.supabase.configured ? 'Conectado' : 'Modo local'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      integrations.googlePlaces.configured ? 'bg-[#4BA36E]' : 'bg-[#68707C]'
                    }`}
                  />
                  Google Places: {integrations.googlePlaces.configured ? 'Ativo' : 'Chave pendente'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      integrations.ai.configured ? 'bg-[#4BA36E]' : 'bg-[#68707C]'
                    }`}
                  />
                  IA ({integrations.ai.provider || 'OpenAI/Gemini'}):{' '}
                  {integrations.ai.configured ? 'Ativo' : 'Chave pendente'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActivePage('settings')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A46D]/40 bg-[#C5A46D]/10 px-3.5 py-2 text-xs font-medium text-[#E5C996] hover:bg-[#C5A46D]/20 transition-colors shrink-0 self-start md:self-auto"
          >
            Configurar chaves
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9299A3]">{card.label}</span>
                <div
                  className={`h-8 w-8 rounded-lg border flex items-center justify-center ${
                    card.accent
                      ? 'border-[#C5A46D]/35 bg-[#C5A46D]/10 text-[#C5A46D]'
                      : 'border-[#262A30] bg-[#090A0C] text-[#9299A3]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-4">
                <p
                  className={`text-3xl font-semibold tabular-nums tracking-tight ${
                    card.accent ? 'text-[#C5A46D]' : 'text-[#F5F5F5]'
                  }`}
                >
                  {card.value}
                </p>
                <p className="text-xs text-[#9299A3] mt-1">{card.helper}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Performance Chart & Sources */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Funnel / Pipeline Performance Chart */}
        <div className="xl:col-span-2 rounded-xl border border-[#262A30] bg-[#14161A] p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Desempenho por etapa do pipeline
              </h2>
              <p className="text-xs text-[#9299A3] mt-0.5">
                Distribuição real dos leads ativos ao longo das 9 etapas do CRM.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('crm')}
              className="text-xs text-[#C5A46D] hover:underline inline-flex items-center gap-1"
            >
              Abrir Kanban
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {stageCounts.map((stage) => {
              const widthPct =
                leads.length > 0 ? Math.max(stage.count > 0 ? 4 : 0, (stage.count / maxStageCount) * 100) : 0;
              return (
                <div key={stage.key} className="grid grid-cols-[130px_1fr_44px] items-center gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: stage.dotColor }}
                    />
                    <span className="text-xs text-[#9299A3] truncate">{stage.label}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#090A0C] border border-[#262A30] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor:
                          stage.key === 'fechado'
                            ? '#4BA36E'
                            : stage.key === 'perdido'
                              ? '#B55D5D'
                              : '#C5A46D',
                      }}
                    />
                  </div>
                  <span className="text-xs font-medium text-[#F5F5F5] text-right tabular-nums">
                    {stage.count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quick Prospecting Channels */}
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">Canais de aquisição</h2>
            <p className="text-xs text-[#9299A3] mt-0.5">
              Origem dos leads cadastrados e atalhos rápidos.
            </p>

            <div className="mt-4 space-y-2.5">
              {[
                {
                  label: 'Google Maps',
                  count: sourceBreakdown.google_maps,
                  icon: MapPin,
                  action: () => setActivePage('google-maps'),
                },
                {
                  label: 'Instagram',
                  count: sourceBreakdown.instagram,
                  icon: InstagramIcon,
                  action: () => setActivePage('instagram'),
                },
                {
                  label: 'Manual / CSV',
                  count: sourceBreakdown.manual + sourceBreakdown.csv,
                  icon: Users,
                  action: () => setActivePage('crm'),
                },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={row.action}
                    className="w-full flex items-center justify-between rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-3 hover:border-[#343A43] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-xs font-medium text-[#F5F5F5]">
                      <Icon className="h-4 w-4 text-[#C5A46D]" />
                      {row.label}
                    </span>
                    <span className="text-xs font-semibold text-[#F5F5F5] tabular-nums">
                      {row.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3.5">
            <p className="text-xs font-medium text-[#F5F5F5] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#C5A46D]" />
              Fluxo recomendado
            </p>
            <p className="text-[11px] text-[#9299A3] mt-1 leading-relaxed">
              Filtre empresas <strong className="text-[#F5F5F5]">sem site</strong> no Maps ou
              Instagram, importe para o CRM e gere abordagens oferecendo uma prévia gratuita.
            </p>
          </div>
        </div>
      </div>

      {/* Latest registered leads */}
      <div className="rounded-xl border border-[#262A30] bg-[#14161A] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#262A30] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">Últimos leads cadastrados</h2>
            <p className="text-xs text-[#9299A3] mt-0.5">
              Clique em qualquer empresa para editar, registrar contato ou gerar abordagem com IA.
            </p>
          </div>
          {leads.length > 0 && (
            <button
              type="button"
              onClick={() => setActivePage('crm')}
              className="text-xs text-[#C5A46D] hover:underline"
            >
              Ver todos ({leads.length})
            </button>
          )}
        </div>

        {recentLeads.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#F5F5F5]">Nenhum lead cadastrado ainda</p>
            <p className="text-xs text-[#9299A3] mt-1 max-w-md mx-auto">
              Busque empresas pelo Google Maps, cadastre perfis do Instagram, importe uma planilha
              CSV ou adicione seu primeiro lead manualmente.
            </p>
            <div className="flex items-center justify-center gap-2.5 mt-5 flex-wrap">
              <button
                type="button"
                onClick={() => setActivePage('google-maps')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E]"
              >
                <MapPin className="h-3.5 w-3.5" />
                Buscar no Google Maps
              </button>
              <button
                type="button"
                onClick={() => setActivePage('instagram')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43]"
              >
                <InstagramIcon className="h-3.5 w-3.5 text-[#C5A46D]" />
                Módulo Instagram / CSV
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43]"
              >
                <Plus className="h-3.5 w-3.5" />
                Cadastro manual
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#262A30] text-[11px] uppercase tracking-wider text-[#9299A3] bg-[#0D0F12]/60">
                  <th className="py-3 px-5 font-medium">Empresa</th>
                  <th className="py-3 px-4 font-medium">Nicho / Cidade</th>
                  <th className="py-3 px-4 font-medium">Site</th>
                  <th className="py-3 px-4 font-medium">Origem</th>
                  <th className="py-3 px-4 font-medium">Etapa</th>
                  <th className="py-3 px-4 font-medium">Cadastro</th>
                  <th className="py-3 px-5 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A30] text-sm">
                {recentLeads.map((lead) => {
                  const stage = STAGE_MAP[lead.status];
                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-[#1A1D23]/60 transition-colors cursor-pointer"
                      onClick={() => setSelectedLeadIdForModal(lead.id)}
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#F5F5F5]">{lead.company_name}</p>
                        <p className="text-xs text-[#9299A3] mt-0.5">
                          {lead.phone || (lead.instagram_username ? `@${lead.instagram_username}` : 'Sem contato')}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#9299A3]">
                        <span className="text-[#F5F5F5] block">{lead.niche || '—'}</span>
                        <span>
                          {lead.city ? `${lead.city}${lead.state ? `, ${lead.state}` : ''}` : '—'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {!lead.has_website ? (
                          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996]">
                            Sem site
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#262A30] bg-[#090A0C] text-[#9299A3]">
                            Possui site
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#9299A3]">
                        {SOURCE_LABELS[lead.source]}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded-md border ${stage.badgeClass}`}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: stage.dotColor }}
                          />
                          {stage.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#9299A3] tabular-nums">
                        {formatDate(lead.created_at)}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openAiForLead(lead.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#262A30] bg-[#090A0C] px-2.5 py-1 text-xs font-medium text-[#C5A46D] hover:border-[#C5A46D]/50 transition-colors"
                        >
                          <Sparkles className="h-3 w-3" />
                          IA
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CreateLeadModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
};
