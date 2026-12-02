import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'lead_scanner_supabase_url';
const STORAGE_ANON_KEY = 'lead_scanner_supabase_anon_key';

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getSupabaseConfig(): { url: string; anonKey: string; configured: boolean } {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

  const storedUrl =
    typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_URL_KEY)?.trim() || '' : '';
  const storedKey =
    typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_ANON_KEY)?.trim() || '' : '';

  const url = envUrl || storedUrl;
  const anonKey = envKey || storedKey;

  return {
    url,
    anonKey,
    configured: Boolean(url && anonKey && /^https?:\/\//i.test(url)),
  };
}

export function saveClientSupabaseConfig(url: string, anonKey: string): void {
  if (typeof window === 'undefined') return;
  if (url.trim() && anonKey.trim()) {
    window.localStorage.setItem(STORAGE_URL_KEY, url.trim());
    window.localStorage.setItem(STORAGE_ANON_KEY, anonKey.trim());
  } else {
    window.localStorage.removeItem(STORAGE_URL_KEY);
    window.localStorage.removeItem(STORAGE_ANON_KEY);
  }
  cachedClient = null;
  cachedSignature = '';
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey, configured } = getSupabaseConfig();
  if (!configured) return null;

  const signature = `${url}::${anonKey}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  cachedSignature = signature;
  return cachedClient;
}
