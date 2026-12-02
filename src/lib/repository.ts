import type {
  Campaign,
  Conversation,
  ConversationChannel,
  FollowUp,
  FollowUpStatus,
  Lead,
  LeadSource,
  LeadStatus,
  OutreachMessage,
  OutreachMessageType,
} from '../types';
import { getSupabaseClient } from './supabase';
import { normalizeInstagram, normalizePhone, normalizeWebsite } from './utils';

export interface CreateLeadInput {
  campaign_id?: string | null;
  company_name: string;
  contact_name?: string | null;
  phone?: string | null;
  instagram_username?: string | null;
  instagram_url?: string | null;
  instagram_bio?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  niche?: string | null;
  category?: string | null;
  source?: LeadSource;
  google_place_id?: string | null;
  google_maps_url?: string | null;
  google_rating?: number | null;
  google_reviews_count?: number | null;
  status?: LeadStatus;
  notes?: string | null;
}

export interface DuplicateMatch {
  reason: 'google_place_id' | 'telefone' | 'instagram';
  existingLead: Lead;
}

interface LocalDbState {
  campaigns: Campaign[];
  leads: Lead[];
  conversations: Conversation[];
  outreach_messages: OutreachMessage[];
  follow_ups: FollowUp[];
}

const LOCAL_DB_KEY = 'lead_scanner_lite_db_v1';
const LOCAL_USER_ID = 'local-workspace-user';

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readLocalDb(): LocalDbState {
  if (typeof window === 'undefined') {
    return { campaigns: [], leads: [], conversations: [], outreach_messages: [], follow_ups: [] };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_DB_KEY);
    if (!raw) {
      return { campaigns: [], leads: [], conversations: [], outreach_messages: [], follow_ups: [] };
    }
    const parsed = JSON.parse(raw) as Partial<LocalDbState>;
    return {
      campaigns: parsed.campaigns || [],
      leads: parsed.leads || [],
      conversations: parsed.conversations || [],
      outreach_messages: parsed.outreach_messages || [],
      follow_ups: parsed.follow_ups || [],
    };
  } catch {
    return { campaigns: [], leads: [], conversations: [], outreach_messages: [], follow_ups: [] };
  }
}

function writeLocalDb(state: LocalDbState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(state));
}

export function findDuplicateLead(
  existingLeads: Lead[],
  candidate: {
    google_place_id?: string | null;
    phone?: string | null;
    instagram_username?: string | null;
    instagram_url?: string | null;
  }
): DuplicateMatch | null {
  const normPhone = normalizePhone(candidate.phone);
  const normIg = normalizeInstagram(candidate.instagram_username || candidate.instagram_url);
  const placeId = candidate.google_place_id?.trim() || null;

  for (const lead of existingLeads) {
    if (placeId && lead.google_place_id && lead.google_place_id === placeId) {
      return { reason: 'google_place_id', existingLead: lead };
    }
    if (normPhone && lead.normalized_phone && lead.normalized_phone === normPhone) {
      return { reason: 'telefone', existingLead: lead };
    }
    if (normIg && lead.normalized_instagram && lead.normalized_instagram === normIg) {
      return { reason: 'instagram', existingLead: lead };
    }
  }
  return null;
}

function buildLeadRecord(input: CreateLeadInput, userId: string): Omit<Lead, 'id' | 'created_at' | 'updated_at'> {
  const website = normalizeWebsite(input.website);
  const normalizedPhone = normalizePhone(input.phone);
  const normalizedIg = normalizeInstagram(input.instagram_username || input.instagram_url);
  const igUrl =
    input.instagram_url?.trim() || (normalizedIg ? `https://www.instagram.com/${normalizedIg}/` : null);

  return {
    user_id: userId,
    campaign_id: input.campaign_id ?? null,
    company_name: input.company_name.trim(),
    contact_name: input.contact_name?.trim() || null,
    phone: input.phone?.trim() || null,
    normalized_phone: normalizedPhone,
    instagram_username: normalizedIg,
    normalized_instagram: normalizedIg,
    instagram_url: igUrl,
    instagram_bio: input.instagram_bio?.trim() || null,
    website,
    has_website: Boolean(website),
    address: input.address?.trim() || null,
    city: input.city?.trim() || null,
    state: input.state?.trim()?.toUpperCase() || null,
    niche: input.niche?.trim() || null,
    category: input.category?.trim() || null,
    source: input.source || 'manual',
    google_place_id: input.google_place_id?.trim() || null,
    google_maps_url: input.google_maps_url?.trim() || null,
    google_rating: input.google_rating ?? null,
    google_reviews_count: input.google_reviews_count ?? null,
    status: input.status || 'novo_lead',
    notes: input.notes?.trim() || null,
    last_contact_at: null,
    next_follow_up_at: null,
  };
}

export class DataRepository {
  private userId: string;
  private useSupabase: boolean;

  constructor(userId: string | null) {
    const client = getSupabaseClient();
    this.useSupabase = Boolean(client && userId);
    this.userId = userId || LOCAL_USER_ID;
  }

  get mode(): 'supabase' | 'local' {
    return this.useSupabase ? 'supabase' : 'local';
  }

  async loadAll(): Promise<LocalDbState> {
    const client = getSupabaseClient();
    if (this.useSupabase && client) {
      const [campaignsRes, leadsRes, convRes, outreachRes, followUpsRes] = await Promise.all([
        client.from('campaigns').select('*').order('created_at', { ascending: false }),
        client.from('leads').select('*').order('created_at', { ascending: false }),
        client.from('conversations').select('*').order('sent_at', { ascending: false }),
        client.from('outreach_messages').select('*').order('created_at', { ascending: false }),
        client.from('follow_ups').select('*').order('due_at', { ascending: true }),
      ]);

      if (leadsRes.error) throw new Error(leadsRes.error.message);
      if (campaignsRes.error) throw new Error(campaignsRes.error.message);
      if (convRes.error) throw new Error(convRes.error.message);
      if (outreachRes.error) throw new Error(outreachRes.error.message);
      if (followUpsRes.error) throw new Error(followUpsRes.error.message);

      return {
        campaigns: (campaignsRes.data || []) as Campaign[],
        leads: (leadsRes.data || []) as Lead[],
        conversations: (convRes.data || []) as Conversation[],
        outreach_messages: (outreachRes.data || []) as OutreachMessage[],
        follow_ups: (followUpsRes.data || []) as FollowUp[],
      };
    }

    return readLocalDb();
  }

  async createCampaign(input: {
    name: string;
    source: LeadSource;
    niche: string;
    city?: string | null;
    state?: string | null;
    target_count?: number;
    imported_count?: number;
  }): Promise<Campaign> {
    const now = new Date().toISOString();
    const client = getSupabaseClient();

    if (this.useSupabase && client) {
      const { data, error } = await client
        .from('campaigns')
        .insert({
          user_id: this.userId,
          name: input.name,
          source: input.source,
          niche: input.niche,
          city: input.city ?? null,
          state: input.state ?? null,
          target_count: input.target_count ?? 20,
          imported_count: input.imported_count ?? 0,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as Campaign;
    }

    const db = readLocalDb();
    const campaign: Campaign = {
      id: createUuid(),
      user_id: this.userId,
      name: input.name,
      source: input.source,
      niche: input.niche,
      city: input.city ?? null,
      state: input.state ?? null,
      target_count: input.target_count ?? 20,
      imported_count: input.imported_count ?? 0,
      created_at: now,
      updated_at: now,
    };
    db.campaigns.unshift(campaign);
    writeLocalDb(db);
    return campaign;
  }

  async createLeadsBatch(
    inputs: CreateLeadInput[],
    existingLeads: Lead[]
  ): Promise<{ inserted: Lead[]; skippedDuplicates: number }> {
    const inserted: Lead[] = [];
    let skippedDuplicates = 0;
    const knownLeads = [...existingLeads];

    const toInsert: Array<Omit<Lead, 'id' | 'created_at' | 'updated_at'>> = [];

    for (const input of inputs) {
      if (!input.company_name?.trim()) continue;
      const dup = findDuplicateLead(knownLeads, input);
      if (dup) {
        skippedDuplicates += 1;
        continue;
      }
      const record = buildLeadRecord(input, this.userId);
      toInsert.push(record);
      knownLeads.push({
        ...record,
        id: 'pending',
        created_at: '',
        updated_at: '',
      });
    }

    if (toInsert.length === 0) {
      return { inserted: [], skippedDuplicates };
    }

    const client = getSupabaseClient();
    if (this.useSupabase && client) {
      for (const row of toInsert) {
        const { data, error } = await client.from('leads').insert(row).select().single();
        if (error) {
          if (error.code === '23505') {
            skippedDuplicates += 1;
            continue;
          }
          throw new Error(error.message);
        }
        inserted.push(data as Lead);
      }
      return { inserted, skippedDuplicates };
    }

    const db = readLocalDb();
    const now = new Date().toISOString();
    for (const row of toInsert) {
      const lead: Lead = {
        ...row,
        id: createUuid(),
        created_at: now,
        updated_at: now,
      };
      db.leads.unshift(lead);
      inserted.push(lead);
    }
    writeLocalDb(db);
    return { inserted, skippedDuplicates };
  }

  async updateLead(
    id: string,
    patch: Partial<CreateLeadInput> & {
      last_contact_at?: string | null;
      next_follow_up_at?: string | null;
    }
  ): Promise<Lead> {
    const updates: Record<string, unknown> = {};
    if (patch.company_name !== undefined) updates.company_name = patch.company_name.trim();
    if (patch.contact_name !== undefined) updates.contact_name = patch.contact_name?.trim() || null;
    if (patch.phone !== undefined) {
      updates.phone = patch.phone?.trim() || null;
      updates.normalized_phone = normalizePhone(patch.phone);
    }
    if (patch.instagram_username !== undefined || patch.instagram_url !== undefined) {
      const normIg = normalizeInstagram(patch.instagram_username || patch.instagram_url);
      updates.instagram_username = normIg;
      updates.normalized_instagram = normIg;
      updates.instagram_url =
        patch.instagram_url?.trim() || (normIg ? `https://www.instagram.com/${normIg}/` : null);
    }
    if (patch.instagram_bio !== undefined) updates.instagram_bio = patch.instagram_bio?.trim() || null;
    if (patch.website !== undefined) {
      const normSite = normalizeWebsite(patch.website);
      updates.website = normSite;
      updates.has_website = Boolean(normSite);
    }
    if (patch.address !== undefined) updates.address = patch.address?.trim() || null;
    if (patch.city !== undefined) updates.city = patch.city?.trim() || null;
    if (patch.state !== undefined) updates.state = patch.state?.trim()?.toUpperCase() || null;
    if (patch.niche !== undefined) updates.niche = patch.niche?.trim() || null;
    if (patch.category !== undefined) updates.category = patch.category?.trim() || null;
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.notes !== undefined) updates.notes = patch.notes?.trim() || null;
    if (patch.last_contact_at !== undefined) updates.last_contact_at = patch.last_contact_at;
    if (patch.next_follow_up_at !== undefined) updates.next_follow_up_at = patch.next_follow_up_at;

    const client = getSupabaseClient();
    if (this.useSupabase && client) {
      const { data, error } = await client
        .from('leads')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as Lead;
    }

    const db = readLocalDb();
    const index = db.leads.findIndex((l) => l.id === id);
    if (index === -1) throw new Error('Lead não encontrado.');
    const updated: Lead = {
      ...db.leads[index],
      ...updates,
      updated_at: new Date().toISOString(),
    };
    db.leads[index] = updated;
    writeLocalDb(db);
    return updated;
  }

  async deleteLead(id: string): Promise<void> {
    const client = getSupabaseClient();
    if (this.useSupabase && client) {
      const { error } = await client.from('leads').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }

    const db = readLocalDb();
    db.leads = db.leads.filter((l) => l.id !== id);
    db.conversations = db.conversations.filter((c) => c.lead_id !== id);
    db.outreach_messages = db.outreach_messages.filter((m) => m.lead_id !== id);
    db.follow_ups = db.follow_ups.filter((f) => f.lead_id !== id);
    writeLocalDb(db);
  }

  async addConversation(input: {
    lead_id: string;
    channel: ConversationChannel;
    direction: 'outbound' | 'inbound';
    message: string;
  }): Promise<Conversation> {
    const now = new Date().toISOString();
    const client = getSupabaseClient();

    if (this.useSupabase && client) {
      const { data, error } = await client
        .from('conversations')
        .insert({
          user_id: this.userId,
          lead_id: input.lead_id,
          channel: input.channel,
          direction: input.direction,
          message: input.message.trim(),
          sent_at: now,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      await client.from('leads').update({ last_contact_at: now }).eq('id', input.lead_id);
      return data as Conversation;
    }

    const db = readLocalDb();
    const conv: Conversation = {
      id: createUuid(),
      user_id: this.userId,
      lead_id: input.lead_id,
      channel: input.channel,
      direction: input.direction,
      message: input.message.trim(),
      sent_at: now,
      created_at: now,
    };
    db.conversations.unshift(conv);
    const leadIdx = db.leads.findIndex((l) => l.id === input.lead_id);
    if (leadIdx !== -1) {
      db.leads[leadIdx] = { ...db.leads[leadIdx], last_contact_at: now, updated_at: now };
    }
    writeLocalDb(db);
    return conv;
  }

  async saveOutreachMessages(
    leadId: string,
    items: Array<{
      message_type: OutreachMessageType;
      opportunity_summary?: string | null;
      content: string;
      ai_provider?: string | null;
    }>
  ): Promise<OutreachMessage[]> {
    const now = new Date().toISOString();
    const client = getSupabaseClient();

    if (this.useSupabase && client) {
      const rows = items.map((item) => ({
        user_id: this.userId,
        lead_id: leadId,
        message_type: item.message_type,
        opportunity_summary: item.opportunity_summary ?? null,
        content: item.content,
        ai_provider: item.ai_provider ?? null,
        is_used: false,
      }));
      const { data, error } = await client.from('outreach_messages').insert(rows).select();
      if (error) throw new Error(error.message);
      return (data || []) as OutreachMessage[];
    }

    const db = readLocalDb();
    const created: OutreachMessage[] = items.map((item) => ({
      id: createUuid(),
      user_id: this.userId,
      lead_id: leadId,
      message_type: item.message_type,
      opportunity_summary: item.opportunity_summary ?? null,
      content: item.content,
      ai_provider: item.ai_provider ?? null,
      is_used: false,
      used_at: null,
      created_at: now,
    }));
    db.outreach_messages.unshift(...created);
    writeLocalDb(db);
    return created;
  }

  async markOutreachUsed(messageId: string): Promise<void> {
    const now = new Date().toISOString();
    const client = getSupabaseClient();

    if (this.useSupabase && client) {
      const { error } = await client
        .from('outreach_messages')
        .update({ is_used: true, used_at: now })
        .eq('id', messageId);
      if (error) throw new Error(error.message);
      return;
    }

    const db = readLocalDb();
    const idx = db.outreach_messages.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      db.outreach_messages[idx] = { ...db.outreach_messages[idx], is_used: true, used_at: now };
      writeLocalDb(db);
    }
  }

  async createFollowUp(input: {
    lead_id: string;
    due_at: string;
    channel: 'whatsapp' | 'instagram' | 'telefone' | 'email';
    note?: string | null;
  }): Promise<FollowUp> {
    const now = new Date().toISOString();
    const client = getSupabaseClient();

    if (this.useSupabase && client) {
      const { data, error } = await client
        .from('follow_ups')
        .insert({
          user_id: this.userId,
          lead_id: input.lead_id,
          due_at: input.due_at,
          channel: input.channel,
          note: input.note?.trim() || null,
          status: 'pendente',
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      await client
        .from('leads')
        .update({ next_follow_up_at: input.due_at })
        .eq('id', input.lead_id);
      return data as FollowUp;
    }

    const db = readLocalDb();
    const followUp: FollowUp = {
      id: createUuid(),
      user_id: this.userId,
      lead_id: input.lead_id,
      due_at: input.due_at,
      channel: input.channel,
      note: input.note?.trim() || null,
      status: 'pendente',
      completed_at: null,
      created_at: now,
      updated_at: now,
    };
    db.follow_ups.push(followUp);
    const leadIdx = db.leads.findIndex((l) => l.id === input.lead_id);
    if (leadIdx !== -1) {
      db.leads[leadIdx] = {
        ...db.leads[leadIdx],
        next_follow_up_at: input.due_at,
        updated_at: now,
      };
    }
    writeLocalDb(db);
    return followUp;
  }

  async updateFollowUpStatus(id: string, status: FollowUpStatus): Promise<FollowUp> {
    const now = new Date().toISOString();
    const completedAt = status === 'concluido' ? now : null;
    const client = getSupabaseClient();

    if (this.useSupabase && client) {
      const { data, error } = await client
        .from('follow_ups')
        .update({ status, completed_at: completedAt })
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as FollowUp;
    }

    const db = readLocalDb();
    const idx = db.follow_ups.findIndex((f) => f.id === id);
    if (idx === -1) throw new Error('Follow-up não encontrado.');
    const updated: FollowUp = {
      ...db.follow_ups[idx],
      status,
      completed_at: completedAt,
      updated_at: now,
    };
    db.follow_ups[idx] = updated;
    writeLocalDb(db);
    return updated;
  }

  async deleteFollowUp(id: string): Promise<void> {
    const client = getSupabaseClient();
    if (this.useSupabase && client) {
      const { error } = await client.from('follow_ups').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }

    const db = readLocalDb();
    db.follow_ups = db.follow_ups.filter((f) => f.id !== id);
    writeLocalDb(db);
  }
}
