import fs from 'node:fs';
import path from 'node:path';
import {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeWASocket,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

export type WhatsAppQrStateStatus = 'disconnected' | 'connecting' | 'qr' | 'connected';

export interface WhatsAppQrStatus {
  status: WhatsAppQrStateStatus;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  pushName: string | null;
  lastError: string | null;
}

const SESSION_DIR = path.resolve(process.cwd(), 'server', 'wa-session');
const logger = pino({ level: 'silent' });

let activeSocket: WASocket | null = null;
let isStarting = false;
let manualDisconnect = false;

const state: WhatsAppQrStatus = {
  status: 'disconnected',
  qrDataUrl: null,
  phoneNumber: null,
  pushName: null,
  lastError: null,
};

function clearSessionDir(): void {
  try {
    if (fs.existsSync(SESSION_DIR)) {
      fs.rmSync(SESSION_DIR, { recursive: true, force: true });
    }
  } catch {
    // ignore cleanup errors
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
  return { ...state };
}

export function isWhatsAppQrConnected(): boolean {
  return state.status === 'connected' && activeSocket !== null;
}

export async function connectWhatsAppQr(): Promise<WhatsAppQrStatus> {
  if (state.status === 'connected' && activeSocket) {
    return getWhatsAppQrStatus();
  }
  if (isStarting) {
    return getWhatsAppQrStatus();
  }

  isStarting = true;
  manualDisconnect = false;
  state.status = 'connecting';
  state.lastError = null;
  state.qrDataUrl = null;

  try {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
    const { state: authState, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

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
    });

    activeSocket = sock;

    sock.ev.on('creds.update', saveCreds);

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
        state.status = 'connected';
        state.qrDataUrl = null;
        state.lastError = null;
        state.phoneNumber = formatJidToPhone(sock.user?.id);
        state.pushName = sock.user?.name || null;
        isStarting = false;
      }

      if (connection === 'close') {
        isStarting = false;
        const statusCode = (
          lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
        )?.output?.statusCode;

        const isLoggedOut = statusCode === DisconnectReason.loggedOut;
        const shouldReconnect = !manualDisconnect && !isLoggedOut;

        activeSocket = null;
        state.qrDataUrl = null;
        state.phoneNumber = null;
        state.pushName = null;

        if (isLoggedOut) {
          clearSessionDir();
          state.status = 'disconnected';
          state.lastError = 'Sessão desconectada no celular. Gere um novo QR Code para reconectar.';
        } else if (shouldReconnect) {
          // Ex: código 515 (restartRequired) logo após escanear o QR Code
          state.status = 'connecting';
          setTimeout(() => {
            if (!manualDisconnect) {
              void connectWhatsAppQr();
            }
          }, 1500);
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

  clearSessionDir();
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
      // Tenta variante sem o 9º dígito para contas registradas no formato antigo
      const altDigits = `${digits.slice(0, 4)}${digits.slice(5)}`;
      const altCheck = await activeSocket.onWhatsApp(altDigits);
      const altValid = altCheck?.find((item) => item.exists);
      if (altValid?.jid) {
        targetJid = altValid.jid;
      }
    }
  } catch {
    // fallback para JID padrão se onWhatsApp falhar temporariamente
  }

  const sent = await activeSocket.sendMessage(targetJid, { text: bodyText });

  return {
    ok: true,
    messageId: sent?.key?.id || null,
    recipient: targetJid,
    via: 'qr_session',
  };
}
