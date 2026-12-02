import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  KeyRound,
  Loader2,
  MapPin,
  MessageCircle,
  Save,
  Sparkles,
} from 'lucide-react';
import { InstagramIcon } from '../components/ui/Icons';
import { useApp } from '../context/AppContext';
import { saveApiKeys } from '../lib/api';
import { getSupabaseConfig, saveClientSupabaseConfig } from '../lib/supabase';

const SCHEMA_SUMMARY_SNIPPET = `-- Arquivo completo em: supabase/migrations/001_initial_schema.sql
-- Tabelas criadas com Auth, Row Level Security (RLS) e índices únicos anti-duplicidade:
-- 1. public.users
-- 2. public.campaigns
-- 3. public.leads (índices únicos por user_id + google_place_id / normalized_phone / normalized_instagram)
-- 4. public.conversations
-- 5. public.outreach_messages
-- 6. public.follow_ups`;

export const SettingsPage: React.FC = () => {
  const { integrations, refreshIntegrations, showToast } = useApp();
  const initialSb = getSupabaseConfig();

  // Supabase
  const [supabaseUrl, setSupabaseUrl] = useState(initialSb.url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(initialSb.anonKey);

  // Google Places
  const [googlePlacesKey, setGooglePlacesKey] = useState('');

  // AI
  const [aiProvider, setAiProvider] = useState<'openai' | 'gemini'>(
    integrations.ai.provider || 'openai'
  );
  const [openaiKey, setOpenaiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState(integrations.ai.openaiModel || 'gpt-4o-mini');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(
    integrations.ai.geminiModel || 'gemini-3-flash-preview'
  );

  // Instagram Graph API
  const [igToken, setIgToken] = useState('');
  const [igAccountId, setIgAccountId] = useState('');

  // WhatsApp Cloud API
  const [waToken, setWaToken] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');

  const [saving, setSaving] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, string | undefined> = {
        AI_PROVIDER: aiProvider,
        OPENAI_MODEL: openaiModel,
        GEMINI_MODEL: geminiModel,
      };

      if (supabaseUrl.trim() && supabaseAnonKey.trim()) {
        payload.VITE_SUPABASE_URL = supabaseUrl.trim();
        payload.VITE_SUPABASE_ANON_KEY = supabaseAnonKey.trim();
        saveClientSupabaseConfig(supabaseUrl.trim(), supabaseAnonKey.trim());
      }
      if (googlePlacesKey.trim()) {
        payload.GOOGLE_PLACES_API_KEY = googlePlacesKey.trim();
      }
      if (openaiKey.trim()) {
        payload.OPENAI_API_KEY = openaiKey.trim();
      }
      if (geminiKey.trim()) {
        payload.GEMINI_API_KEY = geminiKey.trim();
      }
      if (igToken.trim()) {
        payload.INSTAGRAM_ACCESS_TOKEN = igToken.trim();
      }
      if (igAccountId.trim()) {
        payload.INSTAGRAM_BUSINESS_ACCOUNT_ID = igAccountId.trim();
      }
      if (waToken.trim()) {
        payload.WHATSAPP_ACCESS_TOKEN = waToken.trim();
      }
      if (waPhoneId.trim()) {
        payload.WHATSAPP_PHONE_NUMBER_ID = waPhoneId.trim();
      }

      await saveApiKeys(payload);
      await refreshIntegrations();

      // Clear secret inputs after saving
      setGooglePlacesKey('');
      setOpenaiKey('');
      setGeminiKey('');
      setIgToken('');
      setIgAccountId('');
      setWaToken('');
      setWaPhoneId('');

      showToast('Credenciais salvas em .env e ativadas imediatamente.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar credenciais.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyEnvExample = async () => {
    const envTemplate = [
      'VITE_SUPABASE_URL=',
      'VITE_SUPABASE_ANON_KEY=',
      'GOOGLE_PLACES_API_KEY=',
      'AI_PROVIDER=gemini',
      'OPENAI_API_KEY=',
      'OPENAI_MODEL=gpt-4o-mini',
      'GEMINI_API_KEY=',
      'GEMINI_MODEL=gemini-3-flash-preview',
      'INSTAGRAM_ACCESS_TOKEN=',
      'INSTAGRAM_BUSINESS_ACCOUNT_ID=',
      'WHATSAPP_ACCESS_TOKEN=',
      'WHATSAPP_PHONE_NUMBER_ID=',
    ].join('\n');
    await navigator.clipboard.writeText(envTemplate);
    setCopiedEnv(true);
    showToast('Modelo de variáveis .env copiado.', 'success');
    window.setTimeout(() => setCopiedEnv(false), 2000);
  };

  const statusBadge = (ok: boolean, okText = 'Conectado', offText = 'Pendente') => (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border ${
        ok
          ? 'border-[#4BA36E]/35 bg-[#4BA36E]/12 text-[#7FD4A0]'
          : 'border-[#262A30] bg-[#090A0C] text-[#9299A3]'
      }`}
    >
      {ok && <CheckCircle2 className="h-3 w-3" />}
      {ok ? okText : offText}
    </span>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F5] tracking-tight">
            Configurações & Credenciais de API
          </h1>
          <p className="text-sm text-[#9299A3] mt-1">
            Conecte Supabase, Google Places API, OpenAI/Gemini e Instagram Graph API. Chaves salvas
            aqui são gravadas com segurança no arquivo <code className="text-[#F5F5F5]">.env</code>{' '}
            do servidor local.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyEnvExample}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#262A30] bg-[#14161A] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#343A43] self-start sm:self-auto"
        >
          {copiedEnv ? <Check className="h-3.5 w-3.5 text-[#7FD4A0]" /> : <Copy className="h-3.5 w-3.5 text-[#C5A46D]" />}
          Copiar chaves .env
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* 1. Supabase */}
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg border border-[#262A30] bg-[#090A0C] flex items-center justify-center text-[#C5A46D] shrink-0">
                <Database className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  1. Supabase (Banco de Dados + Auth + RLS)
                </h2>
                <p className="text-xs text-[#9299A3] mt-0.5">
                  Execute <code className="text-[#F5F5F5]">supabase/migrations/001_initial_schema.sql</code>{' '}
                  no SQL Editor do seu projeto Supabase e informe a URL e a Anon Key abaixo.
                </p>
              </div>
            </div>
            {statusBadge(integrations.supabase.configured, 'Conectado', 'Modo local')}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">VITE_SUPABASE_URL</label>
              <input
                type="url"
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
                placeholder="https://seu-projeto.supabase.co"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">VITE_SUPABASE_ANON_KEY</label>
              <input
                type="password"
                value={supabaseAnonKey}
                onChange={(e) => setSupabaseAnonKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIs..."
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
          </div>

          <pre className="rounded-lg border border-[#262A30] bg-[#090A0C] p-3 text-[11px] text-[#9299A3] overflow-x-auto leading-relaxed">
            {SCHEMA_SUMMARY_SNIPPET}
          </pre>
        </div>

        {/* 2. Google Places API */}
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg border border-[#262A30] bg-[#090A0C] flex items-center justify-center text-[#C5A46D] shrink-0">
                <MapPin className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  2. Google Places API (New) — Módulo Google Maps
                </h2>
                <p className="text-xs text-[#9299A3] mt-0.5">
                  Ative a <strong>Places API (New)</strong> no Google Cloud Console para buscar
                  empresas reais por nicho, cidade e estado.
                </p>
              </div>
            </div>
            {statusBadge(integrations.googlePlaces.configured, 'Configurada', 'Chave pendente')}
          </div>

          <div>
            <label className="block text-xs text-[#9299A3] mb-1">GOOGLE_PLACES_API_KEY</label>
            <input
              type="password"
              value={googlePlacesKey}
              onChange={(e) => setGooglePlacesKey(e.target.value)}
              placeholder={
                integrations.googlePlaces.configured
                  ? 'Chave já salva (preencha apenas para substituir)'
                  : 'AIzaSy...'
              }
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
            />
          </div>
        </div>

        {/* 3. AI Provider */}
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg border border-[#262A30] bg-[#090A0C] flex items-center justify-center text-[#C5A46D] shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  3. Inteligência Artificial — Gerador de Abordagens
                </h2>
                <p className="text-xs text-[#9299A3] mt-0.5">
                  Configure OpenAI ou Google Gemini para gerar análises comerciais e as 5 variações
                  de abordagem.
                </p>
              </div>
            </div>
            {statusBadge(
              integrations.ai.configured,
              `Ativo (${integrations.ai.provider?.toUpperCase()})`,
              'Chave pendente'
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Provedor preferencial</label>
              <select
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value as 'openai' | 'gemini')}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5]"
              >
                <option value="openai">OpenAI (GPT)</option>
                <option value="gemini">Google Gemini</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">OPENAI_API_KEY</label>
              <input
                type="password"
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder={
                  integrations.ai.openaiConfigured ? 'Salva (substituir...)' : 'sk-...'
                }
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">OPENAI_MODEL</label>
              <input
                type="text"
                value={openaiModel}
                onChange={(e) => setOpenaiModel(e.target.value)}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-[#9299A3] mb-1">GEMINI_API_KEY</label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={
                  integrations.ai.geminiConfigured ? 'Salva (substituir...)' : 'AIzaSy...'
                }
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">GEMINI_MODEL</label>
              <input
                type="text"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5]"
              />
            </div>
          </div>
        </div>

        {/* 4. Instagram Graph API */}
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg border border-[#262A30] bg-[#090A0C] flex items-center justify-center text-[#C5A46D] shrink-0">
                <InstagramIcon className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  4. Instagram Graph API (Opcional — Business Discovery)
                </h2>
                <p className="text-xs text-[#9299A3] mt-0.5">
                  Opcional. Permite consultar metadados públicos de contas Comerciais/Criador sem
                  scraping. Cadastro manual e importação CSV funcionam sem esta credencial.
                </p>
              </div>
            </div>
            {statusBadge(integrations.instagram.configured, 'Conectada', 'Opcional')}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">INSTAGRAM_ACCESS_TOKEN</label>
              <input
                type="password"
                value={igToken}
                onChange={(e) => setIgToken(e.target.value)}
                placeholder={
                  integrations.instagram.configured ? 'Salvo (substituir...)' : 'EAA...'
                }
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">
                INSTAGRAM_BUSINESS_ACCOUNT_ID
              </label>
              <input
                type="text"
                value={igAccountId}
                onChange={(e) => setIgAccountId(e.target.value)}
                placeholder="1784140..."
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C]"
              />
            </div>
          </div>
        </div>

        {/* 5. WhatsApp Cloud API */}
        <div className="rounded-xl border border-[#262A30] bg-[#14161A] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg border border-[#262A30] bg-[#090A0C] flex items-center justify-center text-[#7FD4A0] shrink-0">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  5. WhatsApp Cloud API (Opcional — Disparo Automático Oficial)
                </h2>
                <p className="text-xs text-[#9299A3] mt-0.5">
                  Conecte a API oficial da Meta (<strong>Meta for Developers → WhatsApp → API Setup</strong>)
                  para disparar a fila do módulo <strong>WhatsApp Auto</strong> automaticamente com
                  intervalo entre envios. Sem estas chaves, o modo assistido em 1 clique já funciona.
                </p>
              </div>
            </div>
            {statusBadge(integrations.whatsapp.configured, 'Automático ativo', 'Modo 1-Clique')}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">WHATSAPP_ACCESS_TOKEN</label>
              <input
                type="password"
                value={waToken}
                onChange={(e) => setWaToken(e.target.value)}
                placeholder={
                  integrations.whatsapp.configured ? 'Salvo (substituir...)' : 'EAA...'
                }
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">WHATSAPP_PHONE_NUMBER_ID</label>
              <input
                type="text"
                value={waPhoneId}
                onChange={(e) => setWaPhoneId(e.target.value)}
                placeholder={
                  integrations.whatsapp.phoneNumberIdPreview
                    ? `Atual: ${integrations.whatsapp.phoneNumberIdPreview}`
                    : 'Ex: 109283746501928'
                }
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C]"
              />
            </div>
          </div>
        </div>

        {/* Save Footer */}
        <div className="flex items-center justify-between pt-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#9299A3]">
            <KeyRound className="h-3.5 w-3.5 text-[#C5A46D]" />
            Chaves privadas permanecem apenas no servidor local (.env).
          </span>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C5A46D] px-5 py-2.5 text-sm font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar credenciais
          </button>
        </div>
      </form>
    </div>
  );
};
