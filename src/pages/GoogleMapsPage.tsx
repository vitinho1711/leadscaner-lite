import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Phone,
  Search,
  Settings,
  Star,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ApiError, searchGoogleMapsLeads } from '../lib/api';
import { BRAZILIAN_STATES } from '../lib/constants';
import { findDuplicateLead } from '../lib/repository';
import type { GoogleMapsCandidate } from '../types';

export const GoogleMapsPage: React.FC = () => {
  const {
    leads,
    integrations,
    importLeads,
    createCampaign,
    setActivePage,
    sendLeadsToAutoDispatch,
    showToast,
  } = useApp();

  const [niche, setNiche] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('SP');
  const [maxResults, setMaxResults] = useState(40);
  const [onlyWithoutWebsite, setOnlyWithoutWebsite] = useState(true);
  const [autoForwardToDispatch, setAutoForwardToDispatch] = useState(true);

  const [searching, setSearching] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingKeyError, setMissingKeyError] = useState(false);

  const [results, setResults] = useState<GoogleMapsCandidate[]>([]);
  const [queriesExecuted, setQueriesExecuted] = useState(0);
  const [totalScanned, setTotalScanned] = useState(0);
  const [excludedWithSite, setExcludedWithSite] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Filters
  const [siteFilter, setSiteFilter] = useState<'all' | 'without_site' | 'with_site'>('without_site');
  const [phoneFilter, setPhoneFilter] = useState<'all' | 'with_phone' | 'without_phone'>('all');
  const [crmFilter, setCrmFilter] = useState<'all' | 'new_lead' | 'already_saved'>('all');

  const enrichedResults = useMemo(() => {
    return results.map((item) => {
      const duplicate = findDuplicateLead(leads, {
        google_place_id: item.google_place_id,
        phone: item.phone,
      });
      return {
        ...item,
        alreadyInCrm: Boolean(duplicate),
        duplicateReason: duplicate?.reason || null,
      };
    });
  }, [results, leads]);

  const filteredResults = useMemo(() => {
    return enrichedResults.filter((item) => {
      if (siteFilter === 'without_site' && item.has_website) return false;
      if (siteFilter === 'with_site' && !item.has_website) return false;
      if (phoneFilter === 'with_phone' && !item.phone) return false;
      if (phoneFilter === 'without_phone' && item.phone) return false;
      if (crmFilter === 'new_lead' && item.alreadyInCrm) return false;
      if (crmFilter === 'already_saved' && !item.alreadyInCrm) return false;
      return true;
    });
  }, [enrichedResults, siteFilter, phoneFilter, crmFilter]);

  const stats = useMemo(() => {
    const total = enrichedResults.length;
    const withoutSite = enrichedResults.filter((r) => !r.has_website).length;
    const newLeads = enrichedResults.filter((r) => !r.alreadyInCrm).length;
    return { total, withoutSite, newLeads };
  }, [enrichedResults]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!niche.trim() || !city.trim()) return;
    setSearching(true);
    setErrorMsg(null);
    setMissingKeyError(false);

    try {
      const data = await searchGoogleMapsLeads({
        niche: niche.trim(),
        city: city.trim(),
        state: stateUf,
        maxResults,
        onlyWithoutWebsite,
      });
      setResults(data.results);
      setQueriesExecuted(data.queriesExecuted);
      setTotalScanned(data.totalScanned);
      setExcludedWithSite(data.excludedWithSite);
      setSiteFilter(onlyWithoutWebsite ? 'without_site' : 'all');

      // Identifica novos leads sem site (e prioriza os que têm telefone para disparo)
      const autoSelected = new Set<string>();
      const newEligibleCandidates: GoogleMapsCandidate[] = [];
      for (const item of data.results) {
        const dup = findDuplicateLead(leads, {
          google_place_id: item.google_place_id,
          phone: item.phone,
        });
        if (!dup && (!onlyWithoutWebsite || !item.has_website)) {
          autoSelected.add(item.google_place_id);
          newEligibleCandidates.push(item);
        }
      }
      setSelectedIds(autoSelected);

      // Se ativado, importa automaticamente os leads com telefone e já inicia o Disparo Automático
      if (autoForwardToDispatch && newEligibleCandidates.length > 0) {
        const withPhone = newEligibleCandidates.filter((c) => Boolean(c.phone?.trim()));
        if (withPhone.length > 0) {
          const campaign = await createCampaign({
            name: `${niche.trim()} — ${city.trim()}/${stateUf}`,
            source: 'google_maps',
            niche: niche.trim(),
            city: city.trim(),
            state: stateUf,
            target_count: maxResults,
            imported_count: withPhone.length,
          });

          const imported = await importLeads(
            withPhone.map((item) => ({
              campaign_id: campaign.id,
              company_name: item.company_name,
              phone: item.phone,
              address: item.address,
              website: item.website,
              city: item.city,
              state: item.state,
              niche: item.niche,
              category: item.category,
              source: 'google_maps',
              google_place_id: item.google_place_id,
              google_maps_url: item.google_maps_url,
              google_rating: item.google_rating,
              google_reviews_count: item.google_reviews_count,
              status: 'novo_lead',
            }))
          );

          const readyIds = imported.inserted.map((l) => l.id);
          if (readyIds.length > 0) {
            showToast(
              `${readyIds.length} lead(s) SEM site importados! Iniciando ALPHA AI + Disparo Automático...`,
              'success'
            );
            sendLeadsToAutoDispatch(readyIds, true);
            return;
          }
        }
      }

      showToast(
        onlyWithoutWebsite
          ? `${data.results.length} empresa(s) SEM site encontradas (${data.excludedWithSite} com site descartadas).`
          : `${data.results.length} empresas encontradas (${data.results.filter((r) => !r.has_website).length} sem site).`,
        'success'
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MISSING_API_KEY') {
        setMissingKeyError(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar Google Places API.');
    } finally {
      setSearching(false);
    }
  };

  const toggleSelect = (placeId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(placeId)) next.delete(placeId);
      else next.add(placeId);
      return next;
    });
  };

  const selectAllWithoutSite = () => {
    const next = new Set<string>();
    for (const item of filteredResults) {
      if (!item.has_website && !item.alreadyInCrm) {
        next.add(item.google_place_id);
      }
    }
    setSelectedIds(next);
  };

  const selectAllFilteredNew = () => {
    const next = new Set<string>();
    for (const item of filteredResults) {
      if (!item.alreadyInCrm) {
        next.add(item.google_place_id);
      }
    }
    setSelectedIds(next);
  };

  const handleImportSelected = async (launchAutoDispatch = false) => {
    const chosen = enrichedResults.filter(
      (item) => selectedIds.has(item.google_place_id) && !item.alreadyInCrm
    );
    if (chosen.length === 0) {
      showToast('Selecione pelo menos um novo lead para importar.', 'info');
      return;
    }

    setImporting(true);
    try {
      const campaign = await createCampaign({
        name: `${niche} — ${city}/${stateUf}`,
        source: 'google_maps',
        niche,
        city,
        state: stateUf,
        target_count: maxResults,
        imported_count: chosen.length,
      });

      const res = await importLeads(
        chosen.map((item) => ({
          campaign_id: campaign.id,
          company_name: item.company_name,
          phone: item.phone,
          address: item.address,
          website: item.website,
          city: item.city,
          state: item.state,
          niche: item.niche,
          category: item.category,
          source: 'google_maps',
          google_place_id: item.google_place_id,
          google_maps_url: item.google_maps_url,
          google_rating: item.google_rating,
          google_reviews_count: item.google_reviews_count,
          status: 'novo_lead',
        }))
      );

      setSelectedIds(new Set());

      if (launchAutoDispatch) {
        const withPhoneIds = res.inserted.filter((l) => Boolean(l.phone?.trim())).map((l) => l.id);
        if (withPhoneIds.length > 0) {
          showToast(
            `${res.inserted.length} lead(s) salvos! Enviando ${withPhoneIds.length} com WhatsApp para disparo automático...`,
            'success'
          );
          sendLeadsToAutoDispatch(withPhoneIds, true);
          return;
        }
        showToast(
          `${res.inserted.length} lead(s) importados, mas nenhum possui telefone para WhatsApp.`,
          'info'
        );
        return;
      }

      showToast(
        `${res.inserted.length} lead(s) importados para o CRM${
          res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} duplicado(s) ignorados)` : ''
        }.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao importar leads.', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
            Prospecção Google Maps
          </h1>
          <p className="text-sm text-[#9299A3] mt-1">
            Pesquise empresas via Google Places API (New) com priorização automática de negócios sem
            site.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs">
          <span
            className={`h-2 w-2 rounded-full ${
              integrations.googlePlaces.configured ? 'bg-[#4BA36E]' : 'bg-[#C5A46D]'
            }`}
          />
          <span className="text-[#9299A3]">
            Google Places API:{' '}
            <strong className="text-[#F5F5F5]">
              {integrations.googlePlaces.configured ? 'Configurada' : 'Chave pendente'}
            </strong>
          </span>
        </div>
      </div>

      {/* Missing API Key Banner */}
      {(!integrations.googlePlaces.configured || missingKeyError) && (
        <div className="rounded-xl border border-[#C5A46D]/35 bg-[#C5A46D]/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#C5A46D] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-[#F5F5F5]">
                Chave <code className="text-[#E5C996]">GOOGLE_PLACES_API_KEY</code> necessária
              </p>
              <p className="text-xs text-[#9299A3] mt-1 leading-relaxed">
                Para consultar empresas reais respeitando os termos oficiais da Google Places API
                (New), adicione sua chave na aba Configurações ou no arquivo{' '}
                <code className="text-[#F5F5F5]">.env</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('settings')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] shrink-0 self-start sm:self-auto"
          >
            <Settings className="h-3.5 w-3.5" />
            Configurar API Key
          </button>
        </div>
      )}

      {/* Search Form */}
      <form
        onSubmit={handleSearch}
        className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[#9299A3] mb-1.5">
              Nicho empresarial *
            </label>
            <input
              type="text"
              required
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Ex: Imobiliárias, Clínicas Odontológicas"
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2.5 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[#9299A3] mb-1.5">Cidade *</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ex: São Paulo"
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2.5 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#9299A3] mb-1.5">Estado *</label>
            <select
              value={stateUf}
              onChange={(e) => setStateUf(e.target.value)}
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2.5 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
            >
              {BRAZILIAN_STATES.map((st) => (
                <option key={st.uf} value={st.uf}>
                  {st.uf} — {st.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[#9299A3] mb-1.5">
              Quantidade desejada
            </label>
            <select
              value={maxResults}
              onChange={(e) => setMaxResults(Number(e.target.value))}
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2.5 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
            >
              <option value={20}>20 resultados</option>
              <option value={40}>40 resultados</option>
              <option value={60}>60 resultados</option>
              <option value={100}>100 resultados (multi-região)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
            <label className="inline-flex items-center gap-2 text-xs text-[#F5F5F5] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyWithoutWebsite}
                onChange={(e) => setOnlyWithoutWebsite(e.target.checked)}
                className="h-4 w-4 rounded border-[#343A43] bg-[#090A0C] accent-[#C5A46D] cursor-pointer"
              />
              <span>
                Apenas empresas <strong className="text-[#C5A46D]">SEM site</strong>
              </span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-[#F5F5F5] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoForwardToDispatch}
                onChange={(e) => setAutoForwardToDispatch(e.target.checked)}
                className="h-4 w-4 rounded border-[#343A43] bg-[#090A0C] accent-[#4BA36E] cursor-pointer"
              />
              <span>
                Ao puxar, enviar direto para{' '}
                <strong className="text-[#7FD4A0]">Disparo Automático no WhatsApp</strong>
              </span>
            </label>
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C5A46D] px-5 py-2.5 text-sm font-semibold text-[#090A0C] hover:bg-[#D4B57E] transition-colors disabled:opacity-50 shrink-0"
          >
            {searching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {autoForwardToDispatch
                  ? 'Puxando leads e preparando disparo...'
                  : 'Buscando empresas sem site...'}
              </>
            ) : autoForwardToDispatch ? (
              <>
                <Zap className="h-4 w-4" />
                Puxar leads e Disparar Automático
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Pesquisar empresas
              </>
            )}
          </button>
        </div>

        {errorMsg && !missingKeyError && (
          <div className="rounded-lg border border-[#B55D5D]/40 bg-[#B55D5D]/10 px-4 py-3 text-xs text-[#DF9494]">
            {errorMsg}
          </div>
        )}
      </form>

      {/* Results Area */}
      {results.length > 0 && (
        <div className="space-y-4">
          {/* Filters & Batch Import Bar */}
          <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <select
                value={siteFilter}
                onChange={(e) => setSiteFilter(e.target.value as typeof siteFilter)}
                className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F5F5]"
              >
                <option value="all">Site: Todos ({stats.total})</option>
                <option value="without_site">Não possui site ({stats.withoutSite})</option>
                <option value="with_site">Possui site ({stats.total - stats.withoutSite})</option>
              </select>

              <select
                value={phoneFilter}
                onChange={(e) => setPhoneFilter(e.target.value as typeof phoneFilter)}
                className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F5F5]"
              >
                <option value="all">Telefone: Todos</option>
                <option value="with_phone">Possui telefone</option>
                <option value="without_phone">Sem telefone</option>
              </select>

              <select
                value={crmFilter}
                onChange={(e) => setCrmFilter(e.target.value as typeof crmFilter)}
                className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F5F5]"
              >
                <option value="all">CRM: Todos</option>
                <option value="new_lead">Novo lead ({stats.newLeads})</option>
                <option value="already_saved">
                  Já cadastrado ({stats.total - stats.newLeads})
                </option>
              </select>

              <span className="text-[11px] text-[#9299A3] ml-1">
                {totalScanned > 0
                  ? `${totalScanned} analisadas • ${excludedWithSite} com site descartadas • `
                  : ''}
                {queriesExecuted} consulta(s) • Exibindo {filteredResults.length}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={selectAllWithoutSite}
                className="rounded-lg border border-[#C5A46D]/35 bg-[#C5A46D]/10 px-3 py-1.5 text-xs font-medium text-[#E5C996] hover:bg-[#C5A46D]/20"
              >
                Selecionar sem site
              </button>
              <button
                type="button"
                onClick={selectAllFilteredNew}
                className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#9299A3] hover:text-[#F5F5F5]"
              >
                Todos novos
              </button>
              <button
                type="button"
                disabled={importing || selectedIds.size === 0}
                onClick={() => void handleImportSelected(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5 text-[#9299A3]" />
                Só importar ({selectedIds.size})
              </button>
              <button
                type="button"
                disabled={importing || selectedIds.size === 0}
                onClick={() => void handleImportSelected(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-1.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-40"
              >
                {importing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Zap className="h-3.5 w-3.5" />
                )}
                Importar e Disparar Automático ({selectedIds.size})
              </button>
            </div>
          </div>

          {/* Results Table */}
          <div className="rounded-xl border border-[#262A30] bg-[#14161A] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#262A30] text-[11px] uppercase tracking-wider text-[#9299A3] bg-[#0D0F12]/60">
                    <th className="py-3 pl-5 pr-2 w-10"></th>
                    <th className="py-3 px-3 font-medium">Empresa & Endereço</th>
                    <th className="py-3 px-3 font-medium">Categoria</th>
                    <th className="py-3 px-3 font-medium">Telefone</th>
                    <th className="py-3 px-3 font-medium">Site</th>
                    <th className="py-3 px-3 font-medium">Avaliação</th>
                    <th className="py-3 px-4 font-medium">Status CRM</th>
                    <th className="py-3 pr-5 pl-3 font-medium text-right">Maps</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262A30] text-sm">
                  {filteredResults.map((item) => {
                    const checked = selectedIds.has(item.google_place_id);
                    return (
                      <tr
                        key={item.google_place_id}
                        className={`transition-colors ${
                          item.alreadyInCrm
                            ? 'opacity-65 bg-[#0D0F12]/40'
                            : checked
                              ? 'bg-[#C5A46D]/6'
                              : 'hover:bg-[#1A1D23]/60'
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-2">
                          <input
                            type="checkbox"
                            disabled={item.alreadyInCrm}
                            checked={checked}
                            onChange={() => toggleSelect(item.google_place_id)}
                            className="h-4 w-4 rounded border-[#343A43] bg-[#090A0C] accent-[#C5A46D] cursor-pointer disabled:cursor-not-allowed"
                          />
                        </td>
                        <td className="py-3.5 px-3 max-w-xs">
                          <p className="font-medium text-[#F5F5F5] truncate">{item.company_name}</p>
                          <p className="text-xs text-[#9299A3] truncate mt-0.5">
                            {item.address || `${item.city}, ${item.state}`}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-[#9299A3]">
                          {item.category || item.niche}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-[#F5F5F5] tabular-nums whitespace-nowrap">
                          {item.phone ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Phone className="h-3 w-3 text-[#9299A3]" />
                              {item.phone}
                            </span>
                          ) : (
                            <span className="text-[#68707C]">Sem telefone</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {!item.has_website ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#C5A46D]/40 bg-[#C5A46D]/12 text-[#E5C996]">
                              Sem site
                            </span>
                          ) : (
                            <a
                              href={item.website || '#'}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[#9299A3] hover:text-[#F5F5F5]"
                            >
                              <Globe className="h-3 w-3" />
                              Ver site
                            </a>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-xs whitespace-nowrap tabular-nums">
                          {item.google_rating !== null ? (
                            <span className="inline-flex items-center gap-1 text-[#F5F5F5]">
                              <Star className="h-3 w-3 text-[#C5A46D] fill-current" />
                              {item.google_rating.toFixed(1)}
                              <span className="text-[#9299A3]">
                                ({item.google_reviews_count ?? 0})
                              </span>
                            </span>
                          ) : (
                            <span className="text-[#68707C]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.alreadyInCrm ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#7FD4A0]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Já cadastrado
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#9299A3]">Novo lead</span>
                          )}
                        </td>
                        <td className="py-3.5 pr-5 pl-3 text-right">
                          {item.google_maps_url ? (
                            <a
                              href={item.google_maps_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[#9299A3] hover:text-[#C5A46D]"
                            >
                              <MapPin className="h-3.5 w-3.5" />
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-xs text-[#68707C]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
