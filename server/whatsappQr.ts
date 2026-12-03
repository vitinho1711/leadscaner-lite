import {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeWASocket,
  type WASocket,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import {
  clearPersistedWhatsAppSession,
  createPersistentAuthState,
  hasPersistedWhatsAppSession,
  isCloudSessionPersistenceEnabled,
} from './whatsappAuthStore.ts';

export type WhatsAppQrStateStatus = 'disconnected' | 'connecting' | 'qr' | 'connected';

export interface WhatsAppQrStatus {
  status: WhatsAppQrStateStatus;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  pushName: string | null;
  lastError: string | null;
  persistentCloudSession: boolean;
}

const logger = pino({ level: 'silent' });

let activeSocket: WASocket | null = null;
let isStarting = false;
let manualDisconnect = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempts = 0;

const state: WhatsAppQrStatus = {
  status: 'disconnected',
  qrDataUrl: null,
  phoneNumber: null,
  pushName: null,
  lastError: null,
  persistentCloudSession: false,
};

function clearReconnectTimer(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function formatJidToPhone(jid?: string | null): string | null {
  if (!jid) return null;
  const digits = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!digits) return null;
  return `+${digits}`;
}

function normalizeBrazilianDigits(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 10) {
    throw new Error('Número de telefone inválido (informe DDD + número).');
  }
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function getWhatsAppQrStatus(): WhatsAppQrStatus {
  return {
    ...state,
    persistentCloudSession: state.persistentCloudSession || isCloudSessionPersistenceEnabled(),
  };
}

export function isWhatsAppQrConnected(): boolean {
  return state.status === 'connected' && activeSocket !== null;
}

export async function autoRestoreWhatsAppSession(): Promise<void> {
  try {
    const exists = await hasPersistedWhatsAppSession();
    if (!exists) return;
    console.log('[WhatsApp] Sessão salva encontrada — reconectando automaticamente...');
    await connectWhatsAppQr();
  } catch (err) {
    console.error('[WhatsApp] Falha ao restaurar sessão salva:', err);
  }
}

export async function connectWhatsAppQr(): Promise<WhatsAppQrStatus> {
  if (state.status === 'connected' && activeSocket) {
    return getWhatsAppQrStatus();
  }
  if (isStarting) {
    return getWhatsAppQrStatus();
  }

  clearReconnectTimer();
  isStarting = true;
  manualDisconnect = false;
  state.status = 'connecting';
  state.lastError = null;
  state.qrDataUrl = null;

  try {
    const { state: authState, saveCreds, persistentCloud } = await createPersistentAuthState();
    state.persistentCloudSession = persistentCloud;

    let version: [number, number, number] | undefined;
    try {
      const fetched = await fetchLatestBaileysVersion();
      version = fetched.version;
    } catch {
      version = undefined;
    }

    if (activeSocket) {
      try {
        activeSocket.end(undefined);
      } catch {
        // ignore
      }
      activeSocket = null;
    }

    const sock = makeWASocket({
      auth: authState,
      logger,
      version,
      browser: ['Lead Scanner Lite', 'Chrome', '122.0.0'],
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      keepAliveIntervalMs: 25_000,
      connectTimeoutMs: 60_000,
      defaultQueryTimeoutMs: 60_000,
      retryRequestDelayMs: 2_000,
    });

    activeSocket = sock;

    sock.ev.on('creds.update', async () => {
      try {
        await saveCreds();
      } catch {
        // ignore transient save error
      }
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          state.qrDataUrl = await QRCode.toDataURL(qr, {
            width: 300,
            margin: 2,
            color: { dark: '#090A0C', light: '#FFFFFF' },
          });
          state.status = 'qr';
          state.lastError = null;
        } catch (err) {
          state.lastError =
            err instanceof Error ? err.message : 'Falha ao renderizar imagem do QR Code.';
        }
      }

      if (connection === 'open') {
        reconnectAttempts = 0;
        clearReconnectTimer();
        state.status = 'connected';
        state.qrDataUrl = null;
        state.lastError = null;
        state.phoneNumber = formatJidToPhone(sock.user?.id);
        state.pushName = sock.user?.name || null;
        isStarting = false;
        console.log(
          `[WhatsApp] Conectado (${state.phoneNumber || 'ok'}) • persistência nuvem: ${
            state.persistentCloudSession ? 'SIM' : 'local'
          }`
        );
      }

      if (connection === 'close') {
        isStarting = false;
        const statusCode = (
          lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
        )?.output?.statusCode;

        const isLoggedOut = statusCode === DisconnectReason.loggedOut;
        const isReplaced = statusCode === DisconnectReason.connectionReplaced;
        const shouldReconnect = !manualDisconnect && !isLoggedOut && !isReplaced;

        activeSocket = null;
        state.qrDataUrl = null;
        state.phoneNumber = null;
        state.pushName = null;

        if (isLoggedOut) {
          await clearPersistedWhatsAppSession();
          state.status = 'disconnected';
          state.lastError =
            'Sessão encerrada pelo celular. Clique em "Gerar QR Code" para conectar novamente.';
        } else if (isReplaced) {
          state.status = 'disconnected';
          state.lastError =
            'Sessão substituída por outra conexão ativa. Clique em "Gerar QR Code" para reconectar.';
        } else if (shouldReconnect) {
          // Reconexão automática com backoff suave (ex: 515 restartRequired, 408/428 queda temporária)
          reconnectAttempts += 1;
          const delayMs = Math.min(30_000, Math.max(1_500, reconnectAttempts * 2_500));
          state.status = 'connecting';
          clearReconnectTimer();
          reconnectTimer = setTimeout(() => {
            if (!manualDisconnect) {
              void connectWhatsAppQr();
            }
          }, delayMs);
        } else {
          state.status = 'disconnected';
        }
      }
    });

    // Aguarda brevemente até chegar o primeiro QR ou conexão aberta (máx 4s)
    const startedAt = Date.now();
    while (
      state.status === 'connecting' &&
      !state.qrDataUrl &&
      Date.now() - startedAt < 4000
    ) {
      await new Promise((r) => setTimeout(r, 250));
    }

    isStarting = false;
    return getWhatsAppQrStatus();
  } catch (err) {
    isStarting = false;
    state.status = 'disconnected';
    state.qrDataUrl = null;
    state.lastError = err instanceof Error ? err.message : 'Erro ao iniciar conexão WhatsApp.';
    return getWhatsAppQrStatus();
  }
}

export async function disconnectWhatsAppQr(): Promise<WhatsAppQrStatus> {
  manualDisconnect = true;
  isStarting = false;
  reconnectAttempts = 0;
  clearReconnectTimer();

  if (activeSocket) {
    try {
      await activeSocket.logout();
    } catch {
      try {
        activeSocket.end(undefined);
      } catch {
        // ignore
      }
    }
    activeSocket = null;
  }

  await clearPersistedWhatsAppSession();
  state.status = 'disconnected';
  state.qrDataUrl = null;
  state.phoneNumber = null;
  state.pushName = null;
  state.lastError = null;

  return getWhatsAppQrStatus();
}

export async function sendWhatsAppQrMessage(
  rawPhone: string,
  message: string
): Promise<{ ok: boolean; messageId: string | null; recipient: string; via: 'qr_session' }> {
  if (!activeSocket || state.status !== 'connected') {
    throw new Error('WhatsApp via QR Code não está conectado. Escaneie o QR Code primeiro.');
  }

  const bodyText = message.trim();
  if (!bodyText) {
    throw new Error('A mensagem não pode estar vazia.');
  }

  const digits = normalizeBrazilianDigits(rawPhone);
  let targetJid = `${digits}@s.whatsapp.net`;

  // Verifica no WhatsApp o JID exato (resolve automaticamente o 9º dígito no Brasil)
  try {
    const checkList = await activeSocket.onWhatsApp(digits);
    const firstValid = checkList?.find((item) => item.exists);
    if (firstValid?.jid) {
      targetJid = firstValid.jid;
    } else if (digits.startsWith('55') && digits.length === 13 && digits[4] === '9') {
      const altDigits = `${digits.slice(0, 4)}${digits.slice(5)}`;
      const altCheck = await activeSocket.onWhatsApp(altDigits);
      const altValid = altCheck?.find((item) => item.exists);
      if (altValid?.jid) {
        targetJid = altValid.jid;
      }
    }
  } catch {
    // fallback para JID padrão
  }

  const sent = await activeSocket.sendMessage(targetJid, { text: bodyText });

  return {
    ok: true,
    messageId: sent?.key?.id || null,
    recipient: targetJid,
    via: 'qr_session',
  };
}
