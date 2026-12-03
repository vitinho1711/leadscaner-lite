import type { InstagramCandidate, LeadStatus } from '../types';

export function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8) return null;
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function normalizeInstagram(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
  const handle = (urlMatch ? urlMatch[1] : trimmed)
    .replace(/^@+/, '')
    .replace(/\/.*$/, '')
    .trim()
    .toLowerCase();
  return handle || null;
}

export function buildInstagramUrl(usernameOrUrl?: string | null): string | null {
  const handle = normalizeInstagram(usernameOrUrl);
  if (!handle) return null;
  return `https://www.instagram.com/${handle}/`;
}

const WA_MODE_STORAGE_KEY = 'lead_scanner_whatsapp_mode';

export type WhatsAppLaunchMode = 'web' | 'app';

export function getWhatsAppLaunchMode(): WhatsAppLaunchMode {
  if (typeof window === 'undefined') return 'web';
  const saved = window.localStorage.getItem(WA_MODE_STORAGE_KEY);
  if (saved === 'app' || saved === 'web') return saved;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return isMobile ? 'app' : 'web';
}

export function setWhatsAppLaunchMode(mode: WhatsAppLaunchMode): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(WA_MODE_STORAGE_KEY, mode);
}

export function buildWhatsAppUrl(
  phone?: string | null,
  message?: string,
  mode?: WhatsAppLaunchMode
): string | null {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  const resolvedMode = mode || getWhatsAppLaunchMode();

  if (resolvedMode === 'web') {
    const params = new URLSearchParams({ phone: normalized });
    if (message?.trim()) {
      params.set('text', message.trim());
    }
    return `https://web.whatsapp.com/send?${params.toString()}`;
  }

  const base = `https://wa.me/${normalized}`;
  if (message?.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

export function normalizeWebsite(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function daysSince(iso?: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diffMs = Date.now() - d.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function toLocalDateTimeInputValue(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

// RFC-4180 CSV parser supporting comma or semicolon delimiters
export function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) return [];

  const firstLine = text.split(/\r?\n/)[0] || '';
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (char === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (char === '\n' || char === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const VALID_STATUSES: LeadStatus[] = [
  'novo_lead',
  'qualificado',
  'abordagem_enviada',
  'respondeu',
  'interessado',
  'reuniao_agendada',
  'negociacao',
  'fechado',
  'perdido',
];

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function parseInstagramCsv(rawText: string): InstagramCandidate[] {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) return [];

  const headers = rows[0].map(normalizeHeader);
  const idx = (candidates: string[]) => headers.findIndex((h) => candidates.includes(h));

  const companyIdx = idx(['nome_da_empresa', 'empresa', 'company_name', 'nome', 'name']);
  const userIdx = idx(['nome_de_usuario', 'usuario', 'username', 'instagram', 'handle', 'perfil']);
  const urlIdx = idx(['link_do_perfil', 'link', 'url', 'instagram_url', 'profile_url']);
  const bioIdx = idx(['biografia', 'bio', 'instagram_bio', 'descricao']);
  const siteIdx = idx(['site_na_bio', 'site', 'website', 'url_site']);
  const phoneIdx = idx(['whatsapp_divulgado', 'whatsapp', 'telefone', 'phone', 'celular']);
  const nicheIdx = idx(['nicho', 'niche', 'categoria', 'segmento']);
  const cityIdx = idx(['cidade', 'city', 'localizacao']);
  const statusIdx = idx(['status_do_lead', 'status', 'etapa']);

  const parsed: InstagramCandidate[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const get = (col: number) => (col >= 0 ? (r[col] || '').trim() : '');

    const rawUser = get(userIdx) || get(urlIdx);
    const username = normalizeInstagram(rawUser);
    const companyName = get(companyIdx) || (username ? `@${username}` : '');
    if (!companyName && !username) continue;

    const rawStatus = normalizeHeader(get(statusIdx)) as LeadStatus;
    const status: LeadStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'novo_lead';

    parsed.push({
      company_name: companyName,
      instagram_username: username || '',
      instagram_url: get(urlIdx) || (username ? `https://www.instagram.com/${username}/` : ''),
      instagram_bio: get(bioIdx) || null,
      website: get(siteIdx) || null,
      phone: get(phoneIdx) || null,
      niche: get(nicheIdx) || null,
      city: get(cityIdx) || null,
      status,
    });
  }

  return parsed;
}

export function getInstagramCsvTemplate(): string {
  return [
    'nome_da_empresa,nome_de_usuario,link_do_perfil,biografia,site_na_bio,whatsapp_divulgado,nicho,cidade,status_do_lead',
    'Clínica Odonto Sorriso,clinicaodontosorriso,https://www.instagram.com/clinicaodontosorriso/,"Implantes e estética dental em Campinas. Agende pelo WhatsApp.",,19991234567,Clínicas Odontológicas,Campinas,novo_lead',
    'Imobiliária Horizonte,imobhorizonte,https://www.instagram.com/imobhorizonte/,"Compra e locação de imóveis residenciais. Atendimento personalizado.",,11987654321,Imobiliárias,São Paulo,novo_lead',
  ].join('\n');
}
