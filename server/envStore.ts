import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const ENV_PATH = path.resolve(process.cwd(), '.env');

export function loadEnv(): void {
  if (fs.existsSync(ENV_PATH)) {
    dotenv.config({ path: ENV_PATH, override: true });
  } else {
    dotenv.config();
  }
}

const ALLOWED_KEYS = new Set([
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GOOGLE_PLACES_API_KEY',
  'AI_PROVIDER',
  'OPENAI_API_KEY',
  'OPENAI_MODEL',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'INSTAGRAM_ACCESS_TOKEN',
  'INSTAGRAM_BUSINESS_ACCOUNT_ID',
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
]);

export function saveEnvKeys(updates: Record<string, string | undefined>): void {
  const existingLines = fs.existsSync(ENV_PATH)
    ? fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)
    : [];

  const keyMap = new Map<string, string>();
  const orderedKeys: string[] = [];

  for (const line of existingLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const k = trimmed.slice(0, eqIndex).trim();
    const v = trimmed.slice(eqIndex + 1).trim();
    if (!orderedKeys.includes(k)) orderedKeys.push(k);
    keyMap.set(k, v);
  }

  for (const [key, rawValue] of Object.entries(updates)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    if (rawValue === undefined) continue;
    const cleanValue = rawValue.replace(/[\r\n]/g, '').trim();
    if (cleanValue === '') {
      keyMap.delete(key);
      delete process.env[key];
    } else {
      keyMap.set(key, cleanValue);
      process.env[key] = cleanValue;
      if (!orderedKeys.includes(key)) orderedKeys.push(key);
    }
  }

  const outputLines = [
    '# Lead Scanner Lite — Configuração de Credenciais',
    ...orderedKeys
      .filter((k) => keyMap.has(k))
      .map((k) => `${k}=${keyMap.get(k)}`),
    '',
  ];

  fs.writeFileSync(ENV_PATH, outputLines.join('\n'), 'utf8');
}

export function getIntegrationsStatus() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim() || '';
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  const googlePlacesKey = process.env.GOOGLE_PLACES_API_KEY?.trim() || '';
  const openaiKey = process.env.OPENAI_API_KEY?.trim() || '';
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const igToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || '';
  const igAccountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID?.trim() || '';
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';

  const configuredProvider = (process.env.AI_PROVIDER || '').toLowerCase();
  let activeProvider: 'openai' | 'gemini' | null = null;
  if (configuredProvider === 'gemini' && geminiKey) {
    activeProvider = 'gemini';
  } else if (configuredProvider === 'openai' && openaiKey) {
    activeProvider = 'openai';
  } else if (openaiKey) {
    activeProvider = 'openai';
  } else if (geminiKey) {
    activeProvider = 'gemini';
  }

  let urlPreview: string | null = null;
  if (supabaseUrl) {
    try {
      const parsed = new URL(supabaseUrl);
      urlPreview = parsed.host;
    } catch {
      urlPreview = supabaseUrl.slice(0, 32);
    }
  }

  return {
    supabase: {
      configured: Boolean(supabaseUrl && supabaseAnonKey),
      urlPreview,
    },
    googlePlaces: {
      configured: Boolean(googlePlacesKey),
    },
    ai: {
      configured: Boolean(activeProvider),
      provider: activeProvider,
      openaiConfigured: Boolean(openaiKey),
      geminiConfigured: Boolean(geminiKey),
      openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
      geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3-flash-preview',
    },
    instagram: {
      configured: Boolean(igToken && igAccountId),
    },
    whatsapp: {
      configured: Boolean(waToken && waPhoneId),
      phoneNumberIdPreview: waPhoneId ? `...${waPhoneId.slice(-4)}` : null,
    },
  };
}
