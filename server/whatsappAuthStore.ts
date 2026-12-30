import fs from 'node:fs';
import path from 'node:path';
import {
  BufferJSON,
  initAuthCreds,
  proto,
  useMultiFileAuthState as loadMultiFileAuthState,
  type AuthenticationCreds,
  type AuthenticationState,
  type SignalDataTypeMap,
} from '@whiskeysockets/baileys';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SESSION_DIR = path.resolve(process.cwd(), 'server', 'wa-session');
const DEFAULT_SESSION_ID = 'default';
const PROTECTED_CONFIG_KEY = 'alpha_closer_config';

let lastPersistenceReason: string | null = null;
let verifiedCloudWrite = false;

function getSupabaseEnv(): { url: string; serviceKey: string } {
  const url = process.env.VITE_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || '';
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_KEY?.trim() ||
    '';
  return { url, serviceKey };
}

function getAdminSupabase(): SupabaseClient | null {
  const { url, serviceKey } = getSupabaseEnv();
  if (!url) {
    lastPersistenceReason = 'VITE_SUPABASE_URL não configurada no servidor.';
    return null;
  }
  if (!serviceKey) {
    lastPersistenceReason =
      'Falta adicionar SUPABASE_SERVICE_ROLE_KEY (chave Secret sb_secret_... ou service_role) nas variáveis do Render.';
    return null;
  }
  if (serviceKey.startsWith('sb_publishable_')) {
    lastPersistenceReason =
      'A chave em SUPABASE_SERVICE_ROLE_KEY começa com sb_publishable_ (pública). Troque no Render pela chave Secret (sb_secret_... ou service_role eyJ...).';
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isCloudSessionPersistenceEnabled(): boolean {
  return verifiedCloudWrite || Boolean(getAdminSupabase());
}

export function getCloudPersistenceReason(): string | null {
  if (verifiedCloudWrite) return null;
  const sb = getAdminSupabase();
  if (!sb) return lastPersistenceReason;
  return lastPersistenceReason;
}

export async function probeCloudSessionPersistence(): Promise<{
  enabled: boolean;
  reason: string | null;
}> {
  const sb = getAdminSupabase();
  if (!sb) {
    verifiedCloudWrite = false;
    return { enabled: false, reason: lastPersistenceReason };
  }

  try {
    const { error } = await sb.from('whatsapp_sessions').upsert(
      {
        session_id: DEFAULT_SESSION_ID,
        key: '_healthcheck',
        value: 'ok',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'session_id,key' }
    );

    if (error) {
      verifiedCloudWrite = false;
      lastPersistenceReason = `Supabase recusou gravação em whatsapp_sessions (${error.message}). Confira se a chave no Render é a Secret/service_role e se o SQL 002_whatsapp_sessions.sql foi executado.`;
      return { enabled: false, reason: lastPersistenceReason };
    }

    verifiedCloudWrite = true;
    lastPersistenceReason = null;
    return { enabled: true, reason: null };
  } catch (err) {
    verifiedCloudWrite = false;
    lastPersistenceReason =
      err instanceof Error ? err.message : 'Falha de conexão com Supabase ao testar sessão.';
    return { enabled: false, reason: lastPersistenceReason };
  }
}

export async function hasPersistedWhatsAppSession(): Promise<boolean> {
  const sb = getAdminSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('whatsapp_sessions')
        .select('key')
        .eq('session_id', DEFAULT_SESSION_ID)
        .eq('key', 'creds')
        .maybeSingle();
      if (!error && data) {
        verifiedCloudWrite = true;
        lastPersistenceReason = null;
        return true;
      }
    } catch {
      // fallback to disk check
    }
  }
  return fs.existsSync(path.join(SESSION_DIR, 'creds.json'));
}

export async function clearPersistedWhatsAppSession(): Promise<void> {
  const sb = getAdminSupabase();
  if (sb) {
    try {
      // Preserva a configuração do ALPHA CLOSER PRO (preços autorizados e número teste)
      await sb
        .from('whatsapp_sessions')
        .delete()
        .eq('session_id', DEFAULT_SESSION_ID)
        .neq('key', PROTECTED_CONFIG_KEY);
    } catch {
      // ignore cleanup error
    }
  }
  try {
    if (fs.existsSync(SESSION_DIR)) {
      for (const entry of fs.readdirSync(SESSION_DIR)) {
        if (entry === 'alpha-closer-config.json') continue;
        fs.rmSync(path.join(SESSION_DIR, entry), { recursive: true, force: true });
      }
    }
  } catch {
    // ignore cleanup error
  }
}

export async function createPersistentAuthState(): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
  persistentCloud: boolean;
}> {
  const sb = getAdminSupabase();

  if (sb) {
    const probe = await probeCloudSessionPersistence();
    if (probe.enabled) {
      const readData = async (key: string): Promise<unknown | null> => {
        const { data, error } = await sb
          .from('whatsapp_sessions')
          .select('value')
          .eq('session_id', DEFAULT_SESSION_ID)
          .eq('key', key)
          .maybeSingle();
        if (error || !data?.value) return null;
        try {
          return JSON.parse(data.value, BufferJSON.reviver);
        } catch {
          return null;
        }
      };

      const writeData = async (key: string, value: unknown): Promise<void> => {
        const serialized = JSON.stringify(value, BufferJSON.replacer);
        const { error } = await sb.from('whatsapp_sessions').upsert(
          {
            session_id: DEFAULT_SESSION_ID,
            key,
            value: serialized,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'session_id,key' }
        );
        if (error) {
          console.error(`[WhatsApp AuthStore] Erro ao gravar "${key}" no Supabase:`, error.message);
        }
      };

      const removeData = async (key: string): Promise<void> => {
        await sb
          .from('whatsapp_sessions')
          .delete()
          .eq('session_id', DEFAULT_SESSION_ID)
          .eq('key', key);
      };

      const existingCreds = (await readData('creds')) as AuthenticationCreds | null;
      const creds: AuthenticationCreds = existingCreds || initAuthCreds();

      const state: AuthenticationState = {
        creds,
        keys: {
          get: async (type, ids) => {
            const result: Record<string, SignalDataTypeMap[typeof type]> = {};
            if (ids.length === 0) return result;

            const keysToFetch = ids.map((id) => `${type}-${id}`);
            const { data } = await sb
              .from('whatsapp_sessions')
              .select('key, value')
              .eq('session_id', DEFAULT_SESSION_ID)
              .in('key', keysToFetch);

            const byKey = new Map<string, string>();
            for (const row of data || []) {
              byKey.set(row.key as string, row.value as string);
            }

            for (const id of ids) {
              const raw = byKey.get(`${type}-${id}`);
              if (!raw) continue;
              try {
                let parsed = JSON.parse(raw, BufferJSON.reviver);
                if (type === 'app-state-sync-key' && parsed) {
                  parsed = proto.Message.AppStateSyncKeyData.fromObject(parsed);
                }
                result[id] = parsed;
              } catch {
                // ignore malformed entry
              }
            }

            return result;
          },
          set: async (data) => {
            const upserts: Array<{
              session_id: string;
              key: string;
              value: string;
              updated_at: string;
            }> = [];
            const deletes: string[] = [];
            const now = new Date().toISOString();

            for (const category of Object.keys(data) as Array<keyof SignalDataTypeMap>) {
              const entries = data[category];
              if (!entries) continue;
              for (const [id, value] of Object.entries(entries)) {
                const storageKey = `${category}-${id}`;
                if (value) {
                  upserts.push({
                    session_id: DEFAULT_SESSION_ID,
                    key: storageKey,
                    value: JSON.stringify(value, BufferJSON.replacer),
                    updated_at: now,
                  });
                } else {
                  deletes.push(storageKey);
                }
              }
            }

            if (upserts.length > 0) {
              await sb
                .from('whatsapp_sessions')
                .upsert(upserts, { onConflict: 'session_id,key' });
            }
            if (deletes.length > 0) {
              await sb
                .from('whatsapp_sessions')
                .delete()
                .eq('session_id', DEFAULT_SESSION_ID)
                .in('key', deletes);
            }
          },
        },
      };

      const saveCreds = async () => {
        await writeData('creds', creds);
      };

      // Remove helper unused warning guard
      void removeData;

      return { state, saveCreds, persistentCloud: true };
    }
  }

  // Fallback para disco local quando SUPABASE_SERVICE_ROLE_KEY ou tabela ainda não configurada
  fs.mkdirSync(SESSION_DIR, { recursive: true });
  const multi = await loadMultiFileAuthState(SESSION_DIR);
  return {
    state: multi.state,
    saveCreds: multi.saveCreds,
    persistentCloud: false,
  };
}
