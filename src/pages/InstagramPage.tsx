import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { InstagramIcon } from '../components/ui/Icons';
import { useApp } from '../context/AppContext';
import { ApiError, lookupInstagramProfile } from '../lib/api';
import { PIPELINE_STAGES, STAGE_MAP } from '../lib/constants';
import { findDuplicateLead } from '../lib/repository';
import {
  buildInstagramUrl,
  getInstagramCsvTemplate,
  normalizeInstagram,
  parseInstagramCsv,
} from '../lib/utils';
import type { InstagramCandidate, LeadStatus } from '../types';

export const InstagramPage: React.FC = () => {
  const {
    leads,
    integrations,
    importLeads,
    createCampaign,
    setActivePage,
    setSelectedLeadIdForModal,
    openAiForLead,
    sendLeadsToAutoDispatch,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'search' | 'manual' | 'csv'>('search');

  // Search / Discovery state
  const [searchNiche, setSearchNiche] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchCity, setSearchCity] = useState('');
  const [lookupInput, setLookupInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Manual registration form
  const [companyName, setCompanyName] = useState('');
  const [username, setUsername] = useState('');
  const [profileUrl, setProfileUrl] = useState('');
  const [bio, setBio] = useState('');
  const [bioSite, setBioSite] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [niche, setNiche] = useState('');
  const [city, setCity] = useState('');
  const [status, setStatus] = useState<LeadStatus>('novo_lead');
  const [savingManual, setSavingManual] = useState(false);

  // CSV Import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [csvRows, setCsvRows] = useState<InstagramCandidate[]>([]);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvOnlyWithoutSite, setCsvOnlyWithoutSite] = useState(true);
  const [importingCsv, setImportingCsv] = useState(false);

  // Directory filters
  const [dirSearch, setDirSearch] = useState('');
  const [dirSiteFilter, setDirSiteFilter] = useState<'all' | 'without_site' | 'with_site'>(
    'without_site'
  );

  const instagramLeads = useMemo(() => {
    return leads
      .filter((l) => l.source === 'instagram' || Boolean(l.instagram_username))
      .filter((l) => {
        if (dirSiteFilter === 'without_site' && l.has_website) return false;
        if (dirSiteFilter === 'with_site' && !l.has_website) return false;
        if (dirSearch.trim()) {
          const q = dirSearch.toLowerCase();
          const haystack = [
            l.company_name,
            l.instagram_username,
            l.instagram_bio,
            l.niche,
            l.city,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        }
        return true;
      });
  }, [leads, dirSearch, dirSiteFilter]);

  const handleUsernameChange = (val: string) => {
    setUsername(val);
    const normalized = normalizeInstagram(val);
    if (normalized) {
      setProfileUrl(`https://www.instagram.com/${normalized}/`);
    }
  };

  const handleOfficialLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    setLookingUp(true);
    setLookupError(null);

    try {
      const { profile } = await lookupInstagramProfile(lookupInput.trim());
      setCompanyName(profile.company_name);
      setUsername(profile.instagram_username);
      setProfileUrl(profile.instagram_url);
      setBio(profile.instagram_bio || '');
      setBioSite(profile.website || '');
      setWhatsapp(profile.phone || '');
      setNiche(searchNiche || '');
      setCity(searchCity || '');
      setTab('manual');
      showToast(
        `Dados públicos de @${profile.instagram_username} carregados via API oficial.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar perfil.';
      setLookupError(msg);

      // Mesmo sem API oficial, facilita pré-preencher o cadastro manual a partir da URL/@
      if (err instanceof ApiError && err.code === 'MISSING_API_KEY') {
        const normalized = normalizeInstagram(lookupInput);
        if (normalized) {
          setUsername(normalized);
          setProfileUrl(`https://www.instagram.com/${normalized}/`);
        }
      }
    } finally {
      setLookingUp(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() && !username.trim()) return;
    setSavingManual(true);
    try {
      const normUser = normalizeInstagram(username || profileUrl);
      const res = await importLeads([
        {
          company_name: companyName.trim() || `@${normUser}`,
          instagram_username: normUser,
          instagram_url: profileUrl.trim() || buildInstagramUrl(normUser),
          instagram_bio: bio.trim() || null,
          website: bioSite.trim() || null,
          phone: whatsapp.trim() || null,
          niche: niche.trim() || null,
          city: city.trim() || null,
          source: 'instagram',
          status,
        },
      ]);

      if (res.skippedDuplicates > 0 && res.inserted.length === 0) {
        showToast('Este perfil ou WhatsApp já está cadastrado no CRM.', 'error');
      } else {
        showToast('Perfil do Instagram adicionado ao CRM.', 'success');
        setCompanyName('');
        setUsername('');
        setProfileUrl('');
        setBio('');
        setBioSite('');
        setWhatsapp('');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao cadastrar perfil.', 'error');
    } finally {
      setSavingManual(false);
    }
  };

  const handleCsvFile = (file: File) => {
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseInstagramCsv(text);
      setCsvRows(parsed);
      if (parsed.length === 0) {
        showToast(
          'Nenhum perfil válido encontrado no CSV. Baixe o modelo para verificar as colunas.',
          'error'
        );
      } else {
        showToast(`${parsed.length} perfil(is) lido(s) do CSV.`, 'info');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([getInstagramCsvTemplate()], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-instagram-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const enrichedCsvRows = useMemo(() => {
    return csvRows.map((row) => {
      const dup = findDuplicateLead(leads, {
        phone: row.phone,
        instagram_username: row.instagram_username,
        instagram_url: row.instagram_url,
      });
      return { ...row, alreadyInCrm: Boolean(dup) };
    });
  }, [csvRows, leads]);

  const handleImportCsv = async (launchAutoDispatch = false) => {
    const newRows = enrichedCsvRows.filter(
      (r) => !r.alreadyInCrm && (!csvOnlyWithoutSite || !r.website)
    );
    if (newRows.length === 0) {
      showToast(
        csvOnlyWithoutSite
          ? 'Nenhum novo perfil SEM site encontrado no CSV.'
          : 'Todos os perfis do CSV já estão cadastrados no CRM.',
        'info'
      );
      return;
    }
    setImportingCsv(true);
    try {
      const campaign = await createCampaign({
        name: `CSV Instagram — ${csvFileName || 'Importação'}`,
        source: 'instagram',
        niche: newRows[0].niche || 'Instagram CSV',
        city: newRows[0].city || null,
        target_count: newRows.length,
        imported_count: newRows.length,
      });

      const res = await importLeads(
        newRows.map((row) => ({
          campaign_id: campaign.id,
          company_name: row.company_name,
          instagram_username: row.instagram_username,
          instagram_url: row.instagram_url,
          instagram_bio: row.instagram_bio,
          website: row.website,
          phone: row.phone,
          niche: row.niche,
          city: row.city,
          source: 'instagram',
          status: row.status,
        }))
      );

      setCsvRows([]);
      setCsvFileName(null);

      if (launchAutoDispatch) {
        const withPhoneIds = res.inserted.filter((l) => Boolean(l.phone?.trim())).map((l) => l.id);
        if (withPhoneIds.length > 0) {
          showToast(
            `${res.inserted.length} perfil(is) importados! Iniciando Disparo Automático no WhatsApp...`,
            'success'
          );
          sendLeadsToAutoDispatch(withPhoneIds, true);
          return;
        }
      }

      showToast(
        `${res.inserted.length} perfil(is) importados para o CRM${
          res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} duplicado(s) ignorados)` : ''
        }.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao importar CSV.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const externalGoogleInstagramUrl = useMemo(() => {
    const parts = [
      'site:instagram.com',
      searchNiche.trim() ? `"${searchNiche.trim()}"` : '',
      searchKeyword.trim() ? `"${searchKeyword.trim()}"` : '',
      searchCity.trim() ? `"${searchCity.trim()}"` : '',
    ].filter(Boolean);
    return `https://www.google.com/search?q=${encodeURIComponent(parts.join(' '))}`;
  }, [searchNiche, searchKeyword, searchCity]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
            Prospecção Instagram
          </h1>
          <p className="text-sm text-[#9299A3] mt-1">
            Pesquise por nicho, consulte perfis comerciais via API oficial, cadastre manualmente ou
            importe listas CSV.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-[#262A30] bg-[#14161A] px-3 py-1.5 text-xs">
          <ShieldCheck className="h-3.5 w-3.5 text-[#C5A46D]" />
          <span className="text-[#9299A3]">
            Graph API:{' '}
            <strong className="text-[#F5F5F5]">
              {integrations.instagram.configured ? 'Conectada' : 'Modo manual / CSV'}
            </strong>
          </span>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex items-center gap-2 border-b border-[#262A30] pb-3 flex-wrap">
        {[
          { id: 'search' as const, label: 'Pesquisar nicho e perfis', icon: Search },
          { id: 'manual' as const, label: 'Adicionar perfil manualmente', icon: Plus },
          { id: 'csv' as const, label: 'Importar lista CSV', icon: FileSpreadsheet },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#C5A46D] text-[#090A0C] font-semibold'
                  : 'border border-[#262A30] bg-[#14161A] text-[#9299A3] hover:text-[#F5F5F5]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Search & Official Lookup */}
      {tab === 'search' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Niche & Keyword Assisted Search */}
          <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Pesquisa por nicho e palavras-chave
              </h2>
              <p className="text-xs text-[#9299A3] mt-1">
                Monte buscas autorizadas para localizar perfis públicos comerciais e filtrar sua
                base do Instagram.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#9299A3] mb-1">Nicho</label>
                <input
                  type="text"
                  value={searchNiche}
                  onChange={(e) => setSearchNiche(e.target.value)}
                  placeholder="Ex: Estética, Arquitetura, Odontologia"
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1">Palavras-chave na bio</label>
                  <input
                    type="text"
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                    placeholder="Ex: agende pelo whatsapp"
                    className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9299A3] mb-1">Cidade</label>
                  <input
                    type="text"
                    value={searchCity}
                    onChange={(e) => setSearchCity(e.target.value)}
                    placeholder="Ex: Curitiba"
                    className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap pt-1">
              <a
                href={externalGoogleInstagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3.5 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E]"
              >
                <Search className="h-3.5 w-3.5" />
                Abrir busca pública no Google
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setDirSearch([searchNiche, searchKeyword, searchCity].filter(Boolean).join(' '));
                }}
                className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43]"
              >
                Filtrar perfis salvos
              </button>
            </div>
          </div>

          {/* Official Profile / URL Lookup */}
          <form
            onSubmit={handleOfficialLookup}
            className="rounded-xl border border-[#262A30] bg-[#14161A] p-5 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Consultar perfil ou URL (Instagram Graph API)
                </h2>
                <p className="text-xs text-[#9299A3] mt-1">
                  Cole um <code className="text-[#F5F5F5]">@usuario</code> ou link de perfil público
                  Comercial/Criador para carregar biografia e site na bio via Business Discovery API.
                </p>
              </div>

              <div>
                <label className="block text-xs text-[#9299A3] mb-1">Perfil ou URL</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    placeholder="@empresa ou https://instagram.com/empresa"
                    className="flex-1 rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={lookingUp}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
                  >
                    {lookingUp ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <InstagramIcon className="h-3.5 w-3.5" />
                    )}
                    Consultar
                  </button>
                </div>
              </div>

              {lookupError && (
                <div className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3 text-xs text-[#9299A3] space-y-2">
                  <p className="text-[#DF9494]">{lookupError}</p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActivePage('settings')}
                      className="text-[#C5A46D] hover:underline font-medium"
                    >
                      Configurar Meta Graph API
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const h = normalizeInstagram(lookupInput);
                        if (h) handleUsernameChange(h);
                        setTab('manual');
                      }}
                      className="text-[#F5F5F5] hover:underline font-medium"
                    >
                      Cadastrar este perfil manualmente
                    </button>
                  </div>
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#68707C] border-t border-[#262A30] pt-3">
              Conformidade: o Lead Scanner Lite não realiza scraping não autorizado, quebra de login
              ou automações proibidas pelos termos do Instagram.
            </p>
          </form>
        </div>
      )}

      {/* TAB 2: Manual Registration */}
      {tab === 'manual' && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-xl border border-[#262A30] bg-[#14161A] p-6 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Cadastrar perfil do Instagram no CRM
            </h2>
            <p className="text-xs text-[#9299A3] mt-0.5">
              Registre as informações públicas disponíveis do perfil. Duplicidades são bloqueadas
              automaticamente.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Nome da empresa *</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex: Studio Bella Estética"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Nome de usuário *</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => handleUsernameChange(e.target.value)}
                placeholder="@studiobella"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Link do perfil</label>
              <input
                type="text"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder="https://www.instagram.com/..."
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">WhatsApp divulgado</label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Site na bio (opcional)</label>
              <input
                type="text"
                value={bioSite}
                onChange={(e) => setBioSite(e.target.value)}
                placeholder="Deixe vazio se não houver site"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Status do lead</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LeadStatus)}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
              >
                {PIPELINE_STAGES.map((st) => (
                  <option key={st.key} value={st.key}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Nicho</label>
              <input
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="Ex: Clínicas de Estética"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-[#9299A3] mb-1">Cidade</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex: Belo Horizonte"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#9299A3] mb-1">Biografia</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Cole o texto público da bio para a IA personalizar as abordagens..."
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingManual}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-5 py-2.5 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {savingManual ? 'Salvando...' : 'Adicionar perfil ao CRM'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: CSV Import */}
      {tab === 'csv' && (
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Importar lista de perfis via CSV
              </h2>
              <p className="text-xs text-[#9299A3] mt-0.5">
                Suporta separador vírgula ou ponto-e-vírgula, com deduplicação automática antes de
                salvar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] self-start sm:self-auto"
            >
              <Download className="h-3.5 w-3.5 text-[#C5A46D]" />
              Baixar modelo CSV
            </button>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl border border-dashed border-[#343A43] bg-[#090A0C] p-8 text-center cursor-pointer hover:border-[#C5A46D]/60 transition-colors"
          >
            <Upload className="h-6 w-6 text-[#C5A46D] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#F5F5F5]">
              {csvFileName ? csvFileName : 'Clique para selecionar um arquivo .csv'}
            </p>
            <p className="text-xs text-[#9299A3] mt-1">
              Colunas aceitas: nome_da_empresa, nome_de_usuario, link_do_perfil, biografia,
              site_na_bio, whatsapp_divulgado, nicho, cidade, status_do_lead
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleCsvFile(file);
              }}
            />
          </div>

          {enrichedCsvRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-4 flex-wrap">
                  <p className="text-xs text-[#9299A3]">
                    <strong className="text-[#F5F5F5]">{enrichedCsvRows.length}</strong> linha(s)
                    detectada(s) •{' '}
                    <strong className="text-[#C5A46D]">
                      {
                        enrichedCsvRows.filter(
                          (r) => !r.alreadyInCrm && (!csvOnlyWithoutSite || !r.website)
                        ).length
                      }{' '}
                      novo(s) elegível(is)
                    </strong>
                  </p>
                  <label className="inline-flex items-center gap-2 text-xs text-[#F5F5F5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={csvOnlyWithoutSite}
                      onChange={(e) => setCsvOnlyWithoutSite(e.target.checked)}
                      className="rounded border-[#343A43] accent-[#C5A46D]"
                    />
                    Importar apenas SEM site na bio
                  </label>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={importingCsv}
                    onClick={() => void handleImportCsv(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#090A0C] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5 text-[#9299A3]" />
                    Só importar
                  </button>
                  <button
                    type="button"
                    disabled={importingCsv}
                    onClick={() => void handleImportCsv(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
                  >
                    {importingCsv ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap className="h-3.5 w-3.5" />
                    )}
                    Importar e Disparar Automático
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#262A30]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#262A30] bg-[#0D0F12] text-[#9299A3]">
                      <th className="py-2.5 px-3 font-medium">Empresa</th>
                      <th className="py-2.5 px-3 font-medium">Usuário</th>
                      <th className="py-2.5 px-3 font-medium">WhatsApp</th>
                      <th className="py-2.5 px-3 font-medium">Site na bio</th>
                      <th className="py-2.5 px-3 font-medium">Nicho / Cidade</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262A30]">
                    {enrichedCsvRows.map((row, idx) => (
                      <tr key={`${row.instagram_username}-${idx}`} className="bg-[#090A0C]/50">
                        <td className="py-2.5 px-3 font-medium text-[#F5F5F5]">
                          {row.company_name}
                        </td>
                        <td className="py-2.5 px-3 text-[#C5A46D]">
                          {row.instagram_username ? `@${row.instagram_username}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#9299A3] tabular-nums">
                          {row.phone || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          {!row.website ? (
                            <span className="text-[#E5C996]">Sem site</span>
                          ) : (
                            <span className="text-[#9299A3] truncate block max-w-[140px]">
                              {row.website}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#9299A3]">
                          {[row.niche, row.city].filter(Boolean).join(' • ') || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          {row.alreadyInCrm ? (
                            <span className="inline-flex items-center gap-1 text-[#7FD4A0]">
                              <CheckCircle2 className="h-3 w-3" />
                              Já existe
                            </span>
                          ) : (
                            <span className="text-[#F5F5F5]">Novo</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Instagram CRM Directory */}
      <div className="rounded-xl border border-[#262A30] bg-[#14161A] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#262A30] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Perfis do Instagram no CRM ({instagramLeads.length})
            </h2>
            <p className="text-xs text-[#9299A3] mt-0.5">
              Empresas prospectadas pelo Instagram prontas para geração de abordagens.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              value={dirSearch}
              onChange={(e) => setDirSearch(e.target.value)}
              placeholder="Buscar nicho, @usuario ou cidade..."
              className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
            />
            <select
              value={dirSiteFilter}
              onChange={(e) => setDirSiteFilter(e.target.value as typeof dirSiteFilter)}
              className="rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F5F5]"
            >
              <option value="all">Site na bio: Todos</option>
              <option value="without_site">Sem site na bio</option>
              <option value="with_site">Com site na bio</option>
            </select>
          </div>
        </div>

        {instagramLeads.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-[#9299A3]">
            Nenhum perfil do Instagram encontrado com os filtros atuais. Cadastre um perfil acima ou
            importe uma planilha CSV.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#262A30] text-[11px] uppercase tracking-wider text-[#9299A3] bg-[#0D0F12]/60">
                  <th className="py-3 px-5 font-medium">Empresa / Perfil</th>
                  <th className="py-3 px-4 font-medium">Biografia</th>
                  <th className="py-3 px-4 font-medium">Site na bio</th>
                  <th className="py-3 px-4 font-medium">WhatsApp</th>
                  <th className="py-3 px-4 font-medium">Etapa</th>
                  <th className="py-3 px-5 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A30] text-sm">
                {instagramLeads.map((lead) => {
                  const stage = STAGE_MAP[lead.status];
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLeadIdForModal(lead.id)}
                      className="hover:bg-[#1A1D23]/60 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#F5F5F5]">{lead.company_name}</p>
                        <p className="text-xs text-[#C5A46D] mt-0.5">
                          {lead.instagram_username ? `@${lead.instagram_username}` : '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-xs text-[#9299A3] line-clamp-2">
                          {lead.instagram_bio || 'Sem biografia registrada'}
                        </p>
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
                      <td className="py-3.5 px-4 text-xs text-[#F5F5F5] tabular-nums whitespace-nowrap">
                        {lead.phone || '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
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
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {lead.instagram_url && (
                            <a
                              href={lead.instagram_url}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-md border border-[#262A30] bg-[#090A0C] text-[#9299A3] hover:text-[#F5F5F5]"
                              title="Abrir Instagram"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openAiForLead(lead.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#262A30] bg-[#090A0C] px-2.5 py-1 text-xs font-medium text-[#C5A46D] hover:border-[#C5A46D]/50"
                          >
                            <Sparkles className="h-3 w-3" />
                            Gerar IA
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
