import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Kanban,
  List,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { InstagramIcon } from '../components/ui/Icons';
import { CreateLeadModal } from '../components/crm/CreateLeadModal';
import { useApp } from '../context/AppContext';
import { PIPELINE_STAGES, SOURCE_LABELS } from '../lib/constants';
import { formatDate } from '../lib/utils';
import type { Lead, LeadSource, LeadStatus } from '../types';

export const CrmKanbanPage: React.FC = () => {
  const {
    leads,
    updateLead,
    deleteLead,
    setSelectedLeadIdForModal,
    openAiForLead,
    sendLeadsToAutoDispatch,
    showToast,
  } = useApp();

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [createOpen, setCreateOpen] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | LeadSource>('all');
  const [siteFilter, setSiteFilter] = useState<'all' | 'without_site' | 'with_site'>('all');
  const [nicheFilter, setNicheFilter] = useState('all');

  // Drag & Drop state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStatus | null>(null);

  const uniqueNiches = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.niche?.trim()) set.add(l.niche.trim());
    }
    return Array.from(set).sort();
  }, [leads]);

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (sourceFilter !== 'all' && lead.source !== sourceFilter) return false;
      if (siteFilter === 'without_site' && lead.has_website) return false;
      if (siteFilter === 'with_site' && !lead.has_website) return false;
      if (nicheFilter !== 'all' && lead.niche !== nicheFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = [
          lead.company_name,
          lead.contact_name,
          lead.phone,
          lead.instagram_username,
          lead.city,
          lead.niche,
          lead.notes,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [leads, sourceFilter, siteFilter, nicheFilter, search]);

  const leadsByStage = useMemo(() => {
    const grouped: Record<LeadStatus, Lead[]> = {
      novo_lead: [],
      qualificado: [],
      abordagem_enviada: [],
      respondeu: [],
      interessado: [],
      reuniao_agendada: [],
      negociacao: [],
      fechado: [],
      perdido: [],
    };
    for (const l of filteredLeads) {
      grouped[l.status]?.push(l);
    }
    return grouped;
  }, [filteredLeads]);

  const handleMoveStage = async (leadId: string, newStage: LeadStatus) => {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.status === newStage) return;
    try {
      await updateLead(leadId, { status: newStage });
      const stageLabel = PIPELINE_STAGES.find((s) => s.key === newStage)?.label || newStage;
      showToast(`${lead.company_name} movido para "${stageLabel}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao mover etapa.', 'error');
    }
  };

  const readyForDispatchIds = useMemo(
    () =>
      filteredLeads
        .filter(
          (l) =>
            Boolean(l.phone?.trim()) &&
            (l.status === 'novo_lead' || l.status === 'qualificado')
        )
        .map((l) => l.id),
    [filteredLeads]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
            CRM & Pipeline Kanban
          </h1>
          <p className="text-sm text-[#9299A3] mt-1">
            Arraste os cards entre as 9 etapas comerciais ou clique em um lead para editar e ver o
            histórico.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {readyForDispatchIds.length > 0 && (
            <button
              type="button"
              onClick={() => sendLeadsToAutoDispatch(readyForDispatchIds, true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4BA36E] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#5bb57f]"
            >
              <Zap className="h-3.5 w-3.5" />
              Disparar Automático ({readyForDispatchIds.length})
            </button>
          )}

          <div className="inline-flex rounded-lg border border-[#262A30] bg-[#14161A] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-[#262A30] text-[#F5F5F5]'
                  : 'text-[#9299A3] hover:text-[#F5F5F5]'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#262A30] text-[#F5F5F5]'
                  : 'text-[#9299A3] hover:text-[#F5F5F5]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Lista
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E]"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo lead
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#9299A3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar empresa, responsável, telefone, @instagram ou cidade..."
            className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] pl-9 pr-3 py-2 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value as typeof siteFilter)}
            className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5]"
          >
            <option value="all">Site: Todos</option>
            <option value="without_site">Sem site</option>
            <option value="with_site">Com site</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5]"
          >
            <option value="all">Origem: Todas</option>
            <option value="google_maps">Google Maps</option>
            <option value="instagram">Instagram</option>
            <option value="manual">Manual</option>
            <option value="csv">CSV</option>
          </select>

          {uniqueNiches.length > 0 && (
            <select
              value={nicheFilter}
              onChange={(e) => setNicheFilter(e.target.value)}
              className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-xs text-[#F5F5F5]"
            >
              <option value="all">Nicho: Todos</option>
              {uniqueNiches.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}

          <span className="text-xs text-[#9299A3] px-1 tabular-nums">
            {filteredLeads.length} lead(s)
          </span>
        </div>
      </div>

      {/* Kanban Board View */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-3.5 overflow-x-auto pb-4 items-start">
          {PIPELINE_STAGES.map((stage) => {
            const stageLeads = leadsByStage[stage.key];
            const isOver = dragOverStage === stage.key;

            return (
              <div
                key={stage.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage.key);
                }}
                onDragLeave={() => {
                  if (dragOverStage === stage.key) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const leadId = e.dataTransfer.getData('text/plain') || draggingId;
                  setDragOverStage(null);
                  setDraggingId(null);
                  if (leadId) void handleMoveStage(leadId, stage.key);
                }}
                className={`w-[272px] shrink-0 rounded-xl border transition-colors ${
                  isOver
                    ? 'border-[#C5A46D] bg-[#14161A]'
                    : 'border-[#262A30] bg-[#0D0F12]'
                }`}
              >
                {/* Column Header */}
                <div className="px-3.5 py-3 border-b border-[#262A30] flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: stage.dotColor }}
                    />
                    <h2 className="text-xs font-semibold text-[#F5F5F5] truncate">{stage.label}</h2>
                  </div>
                  <span className="px-1.5 py-0.5 text-[11px] rounded-md bg-[#14161A] border border-[#262A30] text-[#9299A3] tabular-nums">
                    {stageLeads.length}
                  </span>
                </div>

                {/* Cards */}
                <div className="p-2.5 space-y-2.5 min-h-[160px] max-h-[68vh] overflow-y-auto">
                  {stageLeads.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#262A30] px-3 py-6 text-center text-[11px] text-[#68707C]">
                      Arraste um lead para cá
                    </div>
                  ) : (
                    stageLeads.map((lead) => (
                      <div
                        key={lead.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(lead.id);
                          e.dataTransfer.setData('text/plain', lead.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverStage(null);
                        }}
                        onClick={() => setSelectedLeadIdForModal(lead.id)}
                        className={`rounded-lg border border-[#262A30] bg-[#14161A] p-3.5 cursor-pointer hover:border-[#343A43] transition-colors space-y-2.5 ${
                          draggingId === lead.id ? 'opacity-45' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-[#F5F5F5] leading-snug line-clamp-2">
                            {lead.company_name}
                          </p>
                          {!lead.has_website && (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996] shrink-0">
                              Sem site
                            </span>
                          )}
                        </div>

                        {(lead.niche || lead.city) && (
                          <p className="text-[11px] text-[#9299A3] truncate">
                            {[lead.niche, lead.city].filter(Boolean).join(' • ')}
                          </p>
                        )}

                        <div className="flex items-center gap-2.5 text-[11px] text-[#9299A3]">
                          {lead.phone && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <Phone className="h-3 w-3 text-[#68707C]" />
                              {lead.phone}
                            </span>
                          )}
                          {!lead.phone && lead.instagram_username && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <InstagramIcon className="h-3 w-3 text-[#C5A46D]" />@{lead.instagram_username}
                            </span>
                          )}
                        </div>

                        <div className="pt-2 border-t border-[#262A30] flex items-center justify-between">
                          <span className="text-[10px] text-[#68707C] inline-flex items-center gap-1 tabular-nums">
                            {lead.next_follow_up_at ? (
                              <>
                                <CalendarClock className="h-3 w-3 text-[#C5A46D]" />
                                {formatDate(lead.next_follow_up_at)}
                              </>
                            ) : (
                              SOURCE_LABELS[lead.source]
                            )}
                          </span>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openAiForLead(lead.id);
                            }}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#C5A46D] hover:bg-[#C5A46D]/12 transition-colors"
                            title="Gerar abordagem com IA"
                          >
                            <Sparkles className="h-3 w-3" />
                            IA
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List / Table View */
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] overflow-hidden">
          {filteredLeads.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[#9299A3]">
              Nenhum lead encontrado com os filtros aplicados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#262A30] text-[11px] uppercase tracking-wider text-[#9299A3] bg-[#0D0F12]/60">
                    <th className="py-3 px-5 font-medium">Empresa</th>
                    <th className="py-3 px-4 font-medium">Contato</th>
                    <th className="py-3 px-4 font-medium">Nicho / Cidade</th>
                    <th className="py-3 px-4 font-medium">Site</th>
                    <th className="py-3 px-4 font-medium">Etapa</th>
                    <th className="py-3 px-4 font-medium">Próx. Follow-up</th>
                    <th className="py-3 px-5 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262A30] text-sm">
                  {filteredLeads.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLeadIdForModal(lead.id)}
                      className="hover:bg-[#1A1D23]/60 cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#F5F5F5]">{lead.company_name}</p>
                        <p className="text-xs text-[#9299A3]">
                          {lead.contact_name || SOURCE_LABELS[lead.source]}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#9299A3]">
                        <span className="block text-[#F5F5F5] tabular-nums">
                          {lead.phone || '—'}
                        </span>
                        <span>
                          {lead.instagram_username ? `@${lead.instagram_username}` : ''}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#9299A3]">
                        <span className="block text-[#F5F5F5]">{lead.niche || '—'}</span>
                        <span>
                          {lead.city ? `${lead.city}${lead.state ? `, ${lead.state}` : ''}` : '—'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {!lead.has_website ? (
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#C5A46D]/35 bg-[#C5A46D]/12 text-[#E5C996]">
                            Sem site
                          </span>
                        ) : (
                          <span className="text-xs text-[#9299A3]">Possui site</span>
                        )}
                      </td>
                      <td
                        className="py-3.5 px-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={lead.status}
                          onChange={(e) => handleMoveStage(lead.id, e.target.value as LeadStatus)}
                          className="rounded-md border border-[#262A30] bg-[#090A0C] px-2.5 py-1 text-xs text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                        >
                          {PIPELINE_STAGES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#9299A3] tabular-nums">
                        {formatDate(lead.next_follow_up_at)}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAiForLead(lead.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#262A30] bg-[#090A0C] px-2.5 py-1 text-xs text-[#C5A46D] hover:border-[#C5A46D]/50"
                          >
                            <Sparkles className="h-3 w-3" />
                            IA
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteLead(lead.id)}
                            className="p-1.5 rounded-md border border-[#262A30] bg-[#090A0C] text-[#9299A3] hover:text-[#DF9494]"
                            title="Excluir lead"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <CreateLeadModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
};
