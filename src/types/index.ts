export type LeadStatus =
  | 'novo_lead'
  | 'qualificado'
  | 'abordagem_enviada'
  | 'respondeu'
  | 'interessado'
  | 'reuniao_agendada'
  | 'negociacao'
  | 'fechado'
  | 'perdido';

export type LeadSource = 'google_maps' | 'instagram' | 'manual' | 'csv';

export type ConversationChannel = 'whatsapp' | 'instagram' | 'telefone' | 'email' | 'nota';

export type OutreachMessageType =
  | 'curiosidade'
  | 'problema_oportunidade'
  | 'consultiva'
  | 'follow_up_1'
  | 'follow_up_2'
  | 'follow_up_contextual';

export type AlphaApproachKey =
  | 'curiosidade'
  | 'diagnostico'
  | 'oportunidade'
  | 'beneficio'
  | 'consultiva';

export type FollowUpStageKey = 'primeiro' | 'segundo' | 'terceiro' | 'ultimo';

export type FollowUpStatus = 'pendente' | 'concluido' | 'cancelado';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  company_name: string | null;
  default_city: string | null;
  default_state: string | null;
  created_at: string;
}

export interface Campaign {
  id: string;
  user_id: string;
  name: string;
  source: LeadSource;
  niche: string;
  city: string | null;
  state: string | null;
  target_count: number;
  imported_count: number;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: string;
  user_id: string;
  campaign_id: string | null;
  company_name: string;
  contact_name: string | null;
  phone: string | null;
  normalized_phone: string | null;
  instagram_username: string | null;
  normalized_instagram: string | null;
  instagram_url: string | null;
  instagram_bio: string | null;
  website: string | null;
  has_website: boolean;
  address: string | null;
  city: string | null;
  state: string | null;
  niche: string | null;
  category: string | null;
  source: LeadSource;
  google_place_id: string | null;
  google_maps_url: string | null;
  google_rating: number | null;
  google_reviews_count: number | null;
  status: LeadStatus;
  notes: string | null;
  last_contact_at: string | null;
  next_follow_up_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  lead_id: string;
  channel: ConversationChannel;
  direction: 'outbound' | 'inbound';
  message: string;
  sent_at: string;
  created_at: string;
}

export interface OutreachMessage {
  id: string;
  user_id: string;
  lead_id: string;
  message_type: OutreachMessageType;
  opportunity_summary: string | null;
  content: string;
  ai_provider: string | null;
  is_used: boolean;
  used_at: string | null;
  created_at: string;
}

export interface FollowUp {
  id: string;
  user_id: string;
  lead_id: string;
  due_at: string;
  channel: 'whatsapp' | 'instagram' | 'telefone' | 'email';
  note: string | null;
  status: FollowUpStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoogleMapsCandidate {
  google_place_id: string;
  company_name: string;
  phone: string | null;
  address: string | null;
  website: string | null;
  has_website: boolean;
  google_rating: number | null;
  google_reviews_count: number | null;
  category: string | null;
  google_maps_url: string | null;
  city: string;
  state: string;
  niche: string;
}

export interface InstagramCandidate {
  company_name: string;
  instagram_username: string;
  instagram_url: string;
  instagram_bio: string | null;
  website: string | null;
  phone: string | null;
  niche: string | null;
  city: string | null;
  status: LeadStatus;
  followers_count?: number | null;
  media_count?: number | null;
}

export interface AlphaScoreBreakdown {
  personalizacao: number;
  relevancia: number;
  naturalidade: number;
  curiosidade: number;
  clareza: number;
  potencial_resposta: number;
  cta: number;
  total: number;
}

export interface AlphaApproachItem {
  key: AlphaApproachKey;
  titulo: string;
  mensagem: string;
  palavras: number;
  pontuacao: AlphaScoreBreakdown;
  revisada: boolean;
}

export interface GeneratedOutreachBundle {
  empresa: string;
  segmento: string;
  analise: string;
  oportunidade_identificada: string;
  servico_recomendado: string;
  tecnica_escolhida: string;
  melhor_abordagem_key: AlphaApproachKey;
  melhor_abordagem_justificativa: string;
  proximo_passo: string;
  abordagens: AlphaApproachItem[];
  follow_ups: {
    primeiro: string;
    segundo: string;
    terceiro: string;
    ultimo: string;
  };
  // Compatibilidade legada
  opportunity_summary: string;
  provider: string;
  model: string;
  messages: {
    curiosidade: string;
    problema_oportunidade: string;
    consultiva: string;
    follow_up_1: string;
    follow_up_2: string;
  };
}

export type CloserContactType =
  | 'responsavel_empresa'
  | 'atendimento_automatizado'
  | 'contato_pessoal'
  | 'empresa_sem_decisor';

export interface AlphaReplyAnalysis {
  tipo_contato?: CloserContactType;
  deve_responder?: boolean;
  classificacao:
    | 'Interessado'
    | 'Curioso'
    | 'Neutro'
    | 'Ocupado'
    | 'Solicitação de informações'
    | 'Objeção de preço'
    | 'Já possui solução'
    | 'Sem interesse'
    | 'Solicitação para não receber mensagens';
  deve_encerrar_contato: boolean;
  etapa_sugerida: LeadStatus;
  estrategia: string;
  resposta_sugerida: string;
  oferta_previa_gratuita: string | null;
  proximo_passo: string;
  provider: string;
  model: string;
}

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

export interface AlphaCloserStatus {
  config: AlphaCloserConfig;
  stats: {
    repliedCount: number;
    botTransferCount: number;
    ignoredPersonalCount: number;
    closedOptOutCount: number;
  };
  syncedLeadsCount: number;
  cloudCrmLookupEnabled: boolean;
  logs: CloserActivityLog[];
}

export interface IntegrationsStatus {
  supabase: {
    configured: boolean;
    urlPreview: string | null;
  };
  googlePlaces: {
    configured: boolean;
  };
  ai: {
    configured: boolean;
    provider: 'openai' | 'gemini' | null;
    openaiConfigured: boolean;
    geminiConfigured: boolean;
    openaiModel: string;
    geminiModel: string;
  };
  instagram: {
    configured: boolean;
  };
  whatsapp: {
    configured: boolean;
    phoneNumberIdPreview: string | null;
  };
}

export type ActivePage =
  | 'dashboard'
  | 'google-maps'
  | 'instagram'
  | 'whatsapp-auto'
  | 'ai-outreach'
  | 'crm'
  | 'follow-ups'
  | 'settings';
