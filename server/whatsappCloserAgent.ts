import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  detectAutomatedMenu,
  runAlphaCloserProReply,
  type CloserContactType,
} from './alphaCloserPro.ts';
import type { ConversationItem, LeadPayload } from './aiOutreach.ts';

export interface AlphaCloserConfig {
  enabled: boolean;
  sellerName: string;
  authorizedPricing: string;
  onlyApproachedLeads: boolean;
  autoUpdateCrmStage: boolean;
  testPhone: string;
  testCompanyName: string;
  testNiche: string;
  testCity: string;
  testModeOnly: boolean;
  trainingNotes: string;
}

export interface CloserActivityLog {
  id: string;
  timestamp: string;
  action:
    | 'replied'
    | 'bot_transfer'
    | 'closed_optout'
    | 'ignored_personal'
    | 'ignored_stage'
    | 'paused_bot_loop'
    | 'error';
  companyName: string | null;
  phoneMasked: string;
  contactType: CloserContactType | 'desconhecido';
  classification: string | null;
  incomingPreview: string;
  replyPreview: string | null;
  suggestedStage: string | null;
  note?: string;
}

interface SyncedLeadRecord extends LeadPayload {
  id: string;
  user_id?: string;
  normalized_phone?: string | null;
}

const TRAINING_LEAD_ID = '__training_lead__';

const DEFAULT_CONFIG: AlphaCloserConfig = {
  enabled: false,
  sellerName: 'Vitor',
  authorizedPricing: 'Cardápio digital: R$ 500,00\nDesign: R$ 350,00\nForma de pagamento: 50% no início e 50% no final',
  onlyApproachedLeads: true,
  autoUpdateCrmStage: true,
  testPhone: '',
  testCompanyName: 'Hamburgueria Teste',
  testNiche: 'Hamburgueria',
  testCity: 'São Paulo',
  testModeOnly: false,
  trainingNotes: '',
};

const CONFIG_KEY = 'alpha_closer_config';
const DEFAULT_SESSION_ID = 'default';
const LOCAL_CONFIG_PATH = path.resolve(process.cwd(), 'server', 'wa-session', 'alpha-closer-config.json');

let config: AlphaCloserConfig = { ...DEFAULT_CONFIG };
let configLoaded = false;

const syncedLeadsById = new Map<string, SyncedLeadRecord>();
const memoryConversationsByLead = new Map<string, ConversationItem[]>();
const activityLogs: CloserActivityLog[] = [];
const botRepliesByJid = new Map<string, { count: number; lastAt: number }>();
const closedJids = new Set<string>();
const pendingBuffers = new Map<
  string,
  {
    jid: string;
    senderPhone: string;
    texts: string[];
    timer: ReturnType<typeof setTimeout>;
  }
>();

const stats = {
  repliedCount: 0,
  botTransferCount: 0,
  ignoredPersonalCount: 0,
  closedOptOutCount: 0,
};

type ReplySenderFn = (jid: string, text: string) => Promise<void>;
let replySender: ReplySenderFn | null = null;

export function registerCloserReplySender(fn: ReplySenderFn): void {
  replySender = fn;
}

function getAdminSupabase(): SupabaseClient | null {
  const url = process.env.VITE_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || '';
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_KEY?.trim() ||
    '';
  if (!url || !serviceKey || serviceKey.startsWith('sb_publishable_')) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function phoneVariants(raw: string | null | undefined): string[] {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length < 8) return [];

  const set = new Set<string>();
  set.add(digits);

  // Remove prefixo 55 se presente para gerar formas nacionais e internacionais
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  set.add(local);
  set.add(`55${local}`);

  // Variação do 9º dígito brasileiro (DDD + 9 + 8 dígitos <-> DDD + 8 dígitos)
  if (local.length === 11 && local[2] === '9') {
    const without9 = `${local.slice(0, 2)}${local.slice(3)}`;
    set.add(without9);
    set.add(`55${without9}`);
  } else if (local.length === 10) {
    const with9 = `${local.slice(0, 2)}9${local.slice(2)}`;
    set.add(with9);
    set.add(`55${with9}`);
  }

  return Array.from(set);
}

function maskPhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length < 6) return '***';
  return `+${d.slice(0, 4)}****${d.slice(-4)}`;
}

function pushLog(entry: Omit<CloserActivityLog, 'id' | 'timestamp'>): void {
  activityLogs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (activityLogs.length > 40) {
    activityLogs.length = 40;
  }
}

export async function loadAlphaCloserConfig(): Promise<AlphaCloserConfig> {
  if (configLoaded) return { ...config };
  const sb = getAdminSupabase();

  if (sb) {
    try {
      const { data, error } = await sb
        .from('whatsapp_sessions')
        .select('value')
        .eq('session_id', DEFAULT_SESSION_ID)
        .eq('key', CONFIG_KEY)
        .maybeSingle();
      if (!error && data?.value) {
        const parsed = JSON.parse(String(data.value)) as Partial<AlphaCloserConfig>;
        config = { ...DEFAULT_CONFIG, ...parsed };
        configLoaded = true;
        return { ...config };
      }
    } catch {
      // fallback to local file
    }
  }

  try {
    if (fs.existsSync(LOCAL_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_CONFIG_PATH, 'utf-8')) as Partial<AlphaCloserConfig>;
      config = { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch {
    // keep defaults
  }

  configLoaded = true;
  return { ...config };
}

export async function updateAlphaCloserConfig(
  patch: Partial<AlphaCloserConfig>
): Promise<AlphaCloserConfig> {
  await loadAlphaCloserConfig();
  config = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : config.enabled,
    sellerName:
      patch.sellerName !== undefined
        ? String(patch.sellerName).trim() || 'Vitor'
        : config.sellerName,
    authorizedPricing:
      patch.authorizedPricing !== undefined
        ? String(patch.authorizedPricing)
        : config.authorizedPricing,
    onlyApproachedLeads:
      patch.onlyApproachedLeads !== undefined
        ? Boolean(patch.onlyApproachedLeads)
        : config.onlyApproachedLeads,
    autoUpdateCrmStage:
      patch.autoUpdateCrmStage !== undefined
        ? Boolean(patch.autoUpdateCrmStage)
        : config.autoUpdateCrmStage,
    testPhone:
      patch.testPhone !== undefined ? String(patch.testPhone).trim() : config.testPhone,
    testCompanyName:
      patch.testCompanyName !== undefined
        ? String(patch.testCompanyName).trim() || 'Hamburgueria Teste'
        : config.testCompanyName,
    testNiche:
      patch.testNiche !== undefined
        ? String(patch.testNiche).trim() || 'Hamburgueria'
        : config.testNiche,
    testCity:
      patch.testCity !== undefined
        ? String(patch.testCity).trim() || 'São Paulo'
        : config.testCity,
    testModeOnly:
      patch.testModeOnly !== undefined ? Boolean(patch.testModeOnly) : config.testModeOnly,
    trainingNotes:
      patch.trainingNotes !== undefined ? String(patch.trainingNotes) : config.trainingNotes,
  };

  const serialized = JSON.stringify(config);
  const sb = getAdminSupabase();
  if (sb) {
    try {
      await sb.from('whatsapp_sessions').upsert(
        {
          session_id: DEFAULT_SESSION_ID,
          key: CONFIG_KEY,
          value: serialized,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'session_id,key' }
      );
    } catch {
      // fallback to local file
    }
  }

  try {
    fs.mkdirSync(path.dirname(LOCAL_CONFIG_PATH), { recursive: true });
    fs.writeFileSync(LOCAL_CONFIG_PATH, serialized, 'utf-8');
  } catch {
    // ignore disk error
  }

  return { ...config };
}

export function resetTestTrainingSession(): void {
  memoryConversationsByLead.delete(TRAINING_LEAD_ID);
  const testSet = new Set(phoneVariants(config.testPhone));
  for (const jid of Array.from(closedJids)) {
    const digits = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (phoneVariants(digits).some((v) => testSet.has(v))) {
      closedJids.delete(jid);
    }
  }
  for (const jid of Array.from(botRepliesByJid.keys())) {
    const digits = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (phoneVariants(digits).some((v) => testSet.has(v))) {
      botRepliesByJid.delete(jid);
    }
  }
}

export async function buildTestTrainingLead(): Promise<SyncedLeadRecord> {
  const cfg = await loadAlphaCloserConfig();
  return {
    id: TRAINING_LEAD_ID,
    company_name: cfg.testCompanyName || 'Hamburgueria Teste',
    niche: cfg.testNiche || 'Hamburgueria',
    city: cfg.testCity || 'São Paulo',
    phone: cfg.testPhone,
    normalized_phone: cfg.testPhone.replace(/\D/g, ''),
    has_website: false,
    status: 'abordagem_enviada',
    source: 'manual',
    notes: 'Lead simulado para treinamento ao vivo da IA via Número Teste.',
  };
}

export function recordTestOpeningOutbound(message: string): void {
  const nowIso = new Date().toISOString();
  const mem = memoryConversationsByLead.get(TRAINING_LEAD_ID) || [];
  mem.push({ channel: 'whatsapp', direction: 'outbound', message, sent_at: nowIso });
  memoryConversationsByLead.set(TRAINING_LEAD_ID, mem.slice(-20));
}

function isTestPhoneMatch(senderPhone: string, configuredTestPhone: string): boolean {
  if (!configuredTestPhone?.trim()) return false;
  const testSet = new Set(phoneVariants(configuredTestPhone));
  if (testSet.size === 0) return false;
  return phoneVariants(senderPhone).some((v) => testSet.has(v));
}

export function syncLeadsForCloser(leads: SyncedLeadRecord[]): number {
  syncedLeadsById.clear();
  for (const lead of leads) {
    if (lead?.id && lead?.company_name) {
      syncedLeadsById.set(lead.id, lead);
    }
  }
  return syncedLeadsById.size;
}

export async function getAlphaCloserStatus() {
  const currentConfig = await loadAlphaCloserConfig();
  return {
    config: currentConfig,
    stats: { ...stats },
    syncedLeadsCount: syncedLeadsById.size,
    cloudCrmLookupEnabled: Boolean(getAdminSupabase()),
    logs: activityLogs.slice(0, 30),
  };
}

async function findMatchingCrmLead(senderPhone: string): Promise<SyncedLeadRecord | null> {
  const incomingSet = new Set(phoneVariants(senderPhone));
  if (incomingSet.size === 0) return null;

  // 1. Primeiro consulta Supabase (funciona 24/7 mesmo com o navegador fechado)
  const sb = getAdminSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('leads')
        .select(
          'id,user_id,company_name,contact_name,niche,category,city,state,address,website,has_website,phone,normalized_phone,instagram_username,instagram_bio,google_rating,google_reviews_count,source,notes,status'
        )
        .not('phone', 'is', null)
        .limit(1000);

      if (!error && Array.isArray(data)) {
        for (const row of data as SyncedLeadRecord[]) {
          const candidates = [
            ...phoneVariants(row.normalized_phone),
            ...phoneVariants(row.phone),
          ];
          if (candidates.some((c) => incomingSet.has(c))) {
            return row;
          }
        }
      }
    } catch {
      // fallback para memória
    }
  }

  // 2. Fallback: cache sincronizado pelo frontend (funciona também em modo localStorage)
  for (const lead of syncedLeadsById.values()) {
    const candidates = [
      ...phoneVariants(lead.normalized_phone),
      ...phoneVariants(lead.phone),
    ];
    if (candidates.some((c) => incomingSet.has(c))) {
      return lead;
    }
  }

  return null;
}

async function fetchLeadConversations(leadId: string): Promise<ConversationItem[]> {
  const sb = getAdminSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('conversations')
        .select('channel,direction,message,sent_at')
        .eq('lead_id', leadId)
        .order('sent_at', { ascending: false })
        .limit(12);
      if (!error && Array.isArray(data)) {
        return (data as ConversationItem[]).reverse();
      }
    } catch {
      // fallback
    }
  }
  return memoryConversationsByLead.get(leadId) || [];
}

async function persistConversationAndStage(params: {
  lead: SyncedLeadRecord;
  inboundText: string;
  outboundText: string | null;
  nextStage: string | null;
}): Promise<void> {
  const { lead, inboundText, outboundText, nextStage } = params;
  const nowIso = new Date().toISOString();

  const mem = memoryConversationsByLead.get(lead.id) || [];
  mem.push({ channel: 'whatsapp', direction: 'inbound', message: inboundText, sent_at: nowIso });
  if (outboundText) {
    mem.push({ channel: 'whatsapp', direction: 'outbound', message: outboundText, sent_at: nowIso });
  }
  memoryConversationsByLead.set(lead.id, mem.slice(-20));

  const sb = getAdminSupabase();
  if (!sb || !lead.user_id) return;

  try {
    const rows: Array<Record<string, unknown>> = [
      {
        user_id: lead.user_id,
        lead_id: lead.id,
        channel: 'whatsapp',
        direction: 'inbound',
        message: inboundText,
        sent_at: nowIso,
      },
    ];
    if (outboundText) {
      rows.push({
        user_id: lead.user_id,
        lead_id: lead.id,
        channel: 'whatsapp',
        direction: 'outbound',
        message: outboundText,
        sent_at: new Date(Date.now() + 1000).toISOString(),
      });
    }
    await sb.from('conversations').insert(rows);

    const updatePayload: Record<string, unknown> = {
      last_contact_at: nowIso,
      updated_at: nowIso,
    };
    if (config.autoUpdateCrmStage && nextStage) {
      const validStages = new Set([
        'respondeu',
        'interessado',
        'reuniao_agendada',
        'negociacao',
        'fechado',
        'perdido',
      ]);
      if (validStages.has(nextStage)) {
        updatePayload.status = nextStage;
      }
    }
    await sb.from('leads').update(updatePayload).eq('id', lead.id);
  } catch (err) {
    console.warn('[ALPHA CLOSER PRO] Erro ao salvar conversa/etapa no Supabase:', err);
  }
}

async function processBufferedIncoming(jid: string, senderPhone: string, combinedText: string): Promise<void> {
  const currentConfig = await loadAlphaCloserConfig();
  if (!currentConfig.enabled || !replySender) return;

  const isTrainingContact = isTestPhoneMatch(senderPhone, currentConfig.testPhone);

  if (closedJids.has(jid)) {
    return;
  }

  // Se o Modo Somente Treinamento estiver ligado, responde APENAS o Número Teste
  if (!isTrainingContact && currentConfig.testModeOnly) {
    return;
  }

  // REGRA ABSOLUTA (Seção 2): verifica se é o Número Teste OU uma empresa prospectada no CRM
  const lead = isTrainingContact
    ? await buildTestTrainingLead()
    : await findMatchingCrmLead(senderPhone);

  if (!lead) {
    stats.ignoredPersonalCount += 1;
    pushLog({
      action: 'ignored_personal',
      companyName: null,
      phoneMasked: maskPhone(senderPhone),
      contactType: 'contato_pessoal',
      classification: null,
      incomingPreview: '(mensagem particular ignorada por privacidade)',
      replyPreview: null,
      suggestedStage: null,
      note: 'Número fora do CRM — ignorado automaticamente pela Regra Absoluta (Seção 2).',
    });
    return;
  }

  // Não responder leads reais já encerrados (perdido ou fechado)
  if (!isTrainingContact && (lead.status === 'perdido' || lead.status === 'fechado')) {
    pushLog({
      action: 'ignored_stage',
      companyName: lead.company_name,
      phoneMasked: maskPhone(senderPhone),
      contactType: 'responsavel_empresa',
      classification: null,
      incomingPreview: combinedText.slice(0, 120),
      replyPreview: null,
      suggestedStage: lead.status,
      note: `Lead já está na etapa "${lead.status}" — sem resposta automática.`,
    });
    return;
  }

  // Se o filtro "apenas leads já abordados" estiver ativo, ignora leads reais que ainda não receberam abordagem
  if (
    !isTrainingContact &&
    currentConfig.onlyApproachedLeads &&
    (lead.status === 'novo_lead' || lead.status === 'qualificado')
  ) {
    pushLog({
      action: 'ignored_stage',
      companyName: lead.company_name,
      phoneMasked: maskPhone(senderPhone),
      contactType: 'responsavel_empresa',
      classification: null,
      incomingPreview: combinedText.slice(0, 120),
      replyPreview: null,
      suggestedStage: lead.status,
      note: 'Lead ainda não abordado (filtro "somente leads abordados" ativo).',
    });
    return;
  }

  // Proteção anti-loop contra bots/menus automáticos (Seção 3)
  const botCheck = detectAutomatedMenu(combinedText);
  if (botCheck.isBot) {
    const prevBot = botRepliesByJid.get(jid);
    const twelveHoursAgo = Date.now() - 12 * 60 * 60 * 1000;
    if (prevBot && prevBot.lastAt > twelveHoursAgo && prevBot.count >= 1) {
      pushLog({
        action: 'paused_bot_loop',
        companyName: isTrainingContact ? `[TREINO] ${lead.company_name}` : lead.company_name,
        phoneMasked: maskPhone(senderPhone),
        contactType: 'atendimento_automatizado',
        classification: 'Neutro',
        incomingPreview: combinedText.slice(0, 120),
        replyPreview: null,
        suggestedStage: null,
        note: 'Menu automático repetido — pausado para não ficar em loop com bot (Seção 3).',
      });
      return;
    }
  }

  try {
    const history = isTrainingContact
      ? memoryConversationsByLead.get(TRAINING_LEAD_ID) || []
      : await fetchLeadConversations(lead.id);

    const result = await runAlphaCloserProReply({
      lead,
      clientReply: combinedText,
      conversations: history,
      authorizedPricing: currentConfig.authorizedPricing,
      sellerName: currentConfig.sellerName,
      trainingNotes: currentConfig.trainingNotes,
    });

    const displayCompany = isTrainingContact ? `[TREINO] ${lead.company_name}` : lead.company_name;

    if (!result.deve_responder || !result.resposta_sugerida.trim()) {
      stats.ignoredPersonalCount += 1;
      pushLog({
        action: 'ignored_personal',
        companyName: displayCompany,
        phoneMasked: maskPhone(senderPhone),
        contactType: result.tipo_contato,
        classification: result.classificacao,
        incomingPreview: combinedText.slice(0, 120),
        replyPreview: null,
        suggestedStage: result.etapa_sugerida,
        note: result.estrategia,
      });
      return;
    }

    if (result.tipo_contato === 'atendimento_automatizado') {
      const prev = botRepliesByJid.get(jid);
      botRepliesByJid.set(jid, { count: (prev?.count || 0) + 1, lastAt: Date.now() });
    }

    if (result.deve_encerrar_contato) {
      closedJids.add(jid);
    }

    await replySender(jid, result.resposta_sugerida);

    if (isTrainingContact) {
      const nowIso = new Date().toISOString();
      const mem = memoryConversationsByLead.get(TRAINING_LEAD_ID) || [];
      mem.push({ channel: 'whatsapp', direction: 'inbound', message: combinedText, sent_at: nowIso });
      mem.push({
        channel: 'whatsapp',
        direction: 'outbound',
        message: result.resposta_sugerida,
        sent_at: new Date(Date.now() + 1000).toISOString(),
      });
      memoryConversationsByLead.set(TRAINING_LEAD_ID, mem.slice(-20));
    } else {
      await persistConversationAndStage({
        lead,
        inboundText: combinedText,
        outboundText: result.resposta_sugerida,
        nextStage: result.etapa_sugerida,
      });
    }

    if (result.deve_encerrar_contato) {
      stats.closedOptOutCount += 1;
    } else if (result.tipo_contato === 'atendimento_automatizado') {
      stats.botTransferCount += 1;
    } else {
      stats.repliedCount += 1;
    }

    pushLog({
      action: result.deve_encerrar_contato
        ? 'closed_optout'
        : result.tipo_contato === 'atendimento_automatizado'
        ? 'bot_transfer'
        : 'replied',
      companyName: displayCompany,
      phoneMasked: maskPhone(senderPhone),
      contactType: result.tipo_contato,
      classification: result.classificacao,
      incomingPreview: combinedText.slice(0, 140),
      replyPreview: result.resposta_sugerida.slice(0, 200),
      suggestedStage: result.etapa_sugerida,
      note: `${result.provider}:${result.model} • ${result.estrategia}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido no ALPHA CLOSER PRO.';
    pushLog({
      action: 'error',
      companyName: isTrainingContact ? `[TREINO] ${lead.company_name}` : lead.company_name,
      phoneMasked: maskPhone(senderPhone),
      contactType: 'responsavel_empresa',
      classification: null,
      incomingPreview: combinedText.slice(0, 120),
      replyPreview: null,
      suggestedStage: null,
      note: msg,
    });
  }
}

export function handleIncomingWhatsAppMessage(params: {
  jid: string;
  senderPhone: string;
  text: string;
}): void {
  const { jid, senderPhone, text } = params;
  const trimmed = text.trim();
  if (!trimmed) return;

  // Ignora grupos, transmissões, status e canais
  if (
    jid.endsWith('@g.us') ||
    jid.endsWith('@broadcast') ||
    jid.endsWith('@newsletter') ||
    jid === 'status@broadcast'
  ) {
    return;
  }

  // Agrupa mensagens enviadas em sequência rápida (4s) para responder como humano, sem spam
  const existing = pendingBuffers.get(jid);
  if (existing) {
    clearTimeout(existing.timer);
    existing.texts.push(trimmed);
    existing.timer = setTimeout(() => {
      pendingBuffers.delete(jid);
      void processBufferedIncoming(jid, existing.senderPhone, existing.texts.join('\n'));
    }, 4_000);
    return;
  }

  const timer = setTimeout(() => {
    const buf = pendingBuffers.get(jid);
    pendingBuffers.delete(jid);
    if (buf) {
      void processBufferedIncoming(jid, buf.senderPhone, buf.texts.join('\n'));
    }
  }, 4_000);

  pendingBuffers.set(jid, {
    jid,
    senderPhone,
    texts: [trimmed],
    timer,
  });
}
