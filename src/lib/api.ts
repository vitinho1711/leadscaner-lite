import type {
  AlphaReplyAnalysis,
  Conversation,
  FollowUpStageKey,
  GeneratedOutreachBundle,
  GoogleMapsCandidate,
  InstagramCandidate,
  IntegrationsStatus,
  Lead,
} from '../types';

export class ApiError extends Error {
  code?: string;
  keyName?: string;

  constructor(message: string, code?: string, keyName?: string) {
    super(message);
    this.code = code;
    this.keyName = keyName;
  }
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    throw new ApiError(
      String(data.error || `Erro na requisição (${response.status})`),
      data.code ? String(data.code) : undefined,
      data.keyName ? String(data.keyName) : undefined
    );
  }

  return data as T;
}

export async function fetchIntegrationsStatus(): Promise<IntegrationsStatus> {
  return requestJson<IntegrationsStatus>('/api/config/status');
}

export async function saveApiKeys(keys: Record<string, string | undefined>): Promise<{
  ok: boolean;
  status: IntegrationsStatus;
}> {
  return requestJson('/api/config/keys', {
    method: 'POST',
    body: JSON.stringify(keys),
  });
}

export async function searchGoogleMapsLeads(params: {
  niche: string;
  city: string;
  state: string;
  maxResults: number;
  onlyWithoutWebsite?: boolean;
}): Promise<{
  results: GoogleMapsCandidate[];
  queriesExecuted: number;
  totalScanned: number;
  excludedWithSite: number;
}> {
  return requestJson('/api/google-places/search', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function lookupInstagramProfile(username: string): Promise<{
  profile: Omit<InstagramCandidate, 'niche' | 'city' | 'status'>;
}> {
  return requestJson('/api/instagram/lookup', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
}

export async function generateAiOutreach(params: {
  lead: Lead;
  conversations: Conversation[];
  customContext?: string;
  messageTemplate?: string;
}): Promise<GeneratedOutreachBundle> {
  return requestJson<GeneratedOutreachBundle>('/api/ai/generate-outreach', {
    method: 'POST',
    body: JSON.stringify({ ...params, mode: 'full' }),
  });
}

export async function generateAiFollowUp(params: {
  lead: Lead;
  conversations: Conversation[];
  customContext?: string;
  followUpStage?: FollowUpStageKey;
}): Promise<{
  opportunity_summary: string;
  provider: string;
  model: string;
  message: string;
}> {
  return requestJson('/api/ai/generate-outreach', {
    method: 'POST',
    body: JSON.stringify({ ...params, mode: 'followup_contextual' }),
  });
}

export async function analyzeClientReply(params: {
  lead: Lead;
  clientReply: string;
  conversations: Conversation[];
  authorizedPricing?: string;
  sellerName?: string;
}): Promise<AlphaReplyAnalysis> {
  return requestJson<AlphaReplyAnalysis>('/api/ai/reply-assistant', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchAlphaCloserStatus(): Promise<import('../types').AlphaCloserStatus> {
  return requestJson('/api/whatsapp/closer/status');
}

export async function updateAlphaCloserConfigApi(
  patch: Partial<import('../types').AlphaCloserConfig>
): Promise<import('../types').AlphaCloserStatus> {
  return requestJson('/api/whatsapp/closer/config', {
    method: 'POST',
    body: JSON.stringify(patch),
  });
}

export async function syncLeadsForCloserApi(leads: Lead[]): Promise<{ ok: boolean; synced: number }> {
  return requestJson('/api/whatsapp/closer/sync-leads', {
    method: 'POST',
    body: JSON.stringify({ leads }),
  });
}

export async function resetCloserTestSessionApi(): Promise<{
  ok: boolean;
  status: import('../types').AlphaCloserStatus;
}> {
  return requestJson('/api/whatsapp/closer/test-reset', { method: 'POST' });
}

export async function startCloserTestSessionApi(): Promise<{
  ok: boolean;
  message: string;
  status: import('../types').AlphaCloserStatus;
}> {
  return requestJson('/api/whatsapp/closer/test-start', { method: 'POST' });
}

export interface WhatsAppQrStatus {
  status: 'disconnected' | 'connecting' | 'qr' | 'connected';
  qrDataUrl: string | null;
  phoneNumber: string | null;
  pushName: string | null;
  lastError: string | null;
  persistentCloudSession?: boolean;
  persistentCloudReason?: string | null;
}

export async function fetchWhatsAppQrStatus(): Promise<WhatsAppQrStatus> {
  return requestJson<WhatsAppQrStatus>('/api/whatsapp/qr/status');
}

export async function connectWhatsAppQrApi(): Promise<WhatsAppQrStatus> {
  return requestJson<WhatsAppQrStatus>('/api/whatsapp/qr/connect', {
    method: 'POST',
  });
}

export async function disconnectWhatsAppQrApi(): Promise<WhatsAppQrStatus> {
  return requestJson<WhatsAppQrStatus>('/api/whatsapp/qr/disconnect', {
    method: 'POST',
  });
}

export async function sendWhatsAppMessageApi(params: {
  phone: string;
  message: string;
}): Promise<{ ok: boolean; messageId: string | null; recipient: string; via?: string }> {
  return requestJson('/api/whatsapp/send', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}
