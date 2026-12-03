import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { fetchIntegrationsStatus } from '../lib/api';
import { DataRepository, type CreateLeadInput } from '../lib/repository';
import { getSupabaseClient, getSupabaseConfig } from '../lib/supabase';
import type {
  ActivePage,
  Campaign,
  Conversation,
  ConversationChannel,
  FollowUp,
  FollowUpStatus,
  IntegrationsStatus,
  Lead,
  LeadSource,
  OutreachMessage,
  OutreachMessageType,
} from '../types';

export interface ToastItem {
  id: string;
  message: string;
  variant: 'success' | 'error' | 'info';
}

interface AppContextValue {
  // Navigation
  activePage: ActivePage;
  setActivePage: (page: ActivePage) => void;
  selectedLeadIdForModal: string | null;
  setSelectedLeadIdForModal: (id: string | null) => void;
  selectedLeadIdForAi: string | null;
  setSelectedLeadIdForAi: (id: string | null) => void;
  openAiForLead: (leadId: string) => void;
  autoDispatchLeadIds: string[];
  autoStartDispatch: boolean;
  sendLeadsToAutoDispatch: (leadIds: string[], autoStart?: boolean) => void;
  clearAutoDispatchTrigger: () => void;

  // Auth & Database mode
  supabaseConfigured: boolean;
  authLoading: boolean;
  user: User | null;
  storageMode: 'supabase' | 'local';
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;

  // Integrations status
  integrations: IntegrationsStatus;
  refreshIntegrations: () => Promise<void>;

  // Data collections
  loadingData: boolean;
  campaigns: Campaign[];
  leads: Lead[];
  conversations: Conversation[];
  outreachMessages: OutreachMessage[];
  followUps: FollowUp[];
  reloadAll: () => Promise<void>;

  // Mutations
  createCampaign: (input: {
    name: string;
    source: LeadSource;
    niche: string;
    city?: string | null;
    state?: string | null;
    target_count?: number;
    imported_count?: number;
  }) => Promise<Campaign>;
  importLeads: (inputs: CreateLeadInput[]) => Promise<{ inserted: Lead[]; skippedDuplicates: number }>;
  updateLead: (
    id: string,
    patch: Partial<CreateLeadInput> & {
      last_contact_at?: string | null;
      next_follow_up_at?: string | null;
    }
  ) => Promise<Lead>;
  deleteLead: (id: string) => Promise<void>;
  addConversation: (input: {
    lead_id: string;
    channel: ConversationChannel;
    direction: 'outbound' | 'inbound';
    message: string;
  }) => Promise<Conversation>;
  saveOutreachMessages: (
    leadId: string,
    items: Array<{
      message_type: OutreachMessageType;
      opportunity_summary?: string | null;
      content: string;
      ai_provider?: string | null;
    }>
  ) => Promise<OutreachMessage[]>;
  markOutreachUsed: (messageId: string) => Promise<void>;
  createFollowUp: (input: {
    lead_id: string;
    due_at: string;
    channel: 'whatsapp' | 'instagram' | 'telefone' | 'email';
    note?: string | null;
  }) => Promise<FollowUp>;
  updateFollowUpStatus: (id: string, status: FollowUpStatus) => Promise<void>;
  deleteFollowUp: (id: string) => Promise<void>;

  // Toasts
  toasts: ToastItem[];
  showToast: (message: string, variant?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_INTEGRATIONS: IntegrationsStatus = {
  supabase: { configured: false, urlPreview: null },
  googlePlaces: { configured: false },
  ai: {
    configured: false,
    provider: null,
    openaiConfigured: false,
    geminiConfigured: false,
    openaiModel: 'gpt-4o-mini',
    geminiModel: 'gemini-3-flash-preview',
  },
  instagram: { configured: false },
  whatsapp: { configured: false, phoneNumberIdPreview: null },
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [selectedLeadIdForModal, setSelectedLeadIdForModal] = useState<string | null>(null);
  const [selectedLeadIdForAi, setSelectedLeadIdForAi] = useState<string | null>(null);
  const [autoDispatchLeadIds, setAutoDispatchLeadIds] = useState<string[]>([]);
  const [autoStartDispatch, setAutoStartDispatch] = useState(false);

  const [supabaseConfigured, setSupabaseConfigured] = useState(() => getSupabaseConfig().configured);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  const [integrations, setIntegrations] = useState<IntegrationsStatus>(DEFAULT_INTEGRATIONS);
  const [loadingData, setLoadingData] = useState(true);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [outreachMessages, setOutreachMessages] = useState<OutreachMessage[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, variant: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshIntegrations = useCallback(async () => {
    const clientCfg = getSupabaseConfig();
    setSupabaseConfigured(clientCfg.configured);
    try {
      const serverStatus = await fetchIntegrationsStatus();
      setIntegrations({
        ...serverStatus,
        supabase: {
          configured: clientCfg.configured || serverStatus.supabase.configured,
          urlPreview:
            serverStatus.supabase.urlPreview ||
            (clientCfg.url ? new URL(clientCfg.url).host : null),
        },
      });
    } catch {
      setIntegrations((prev) => ({
        ...prev,
        supabase: {
          configured: clientCfg.configured,
          urlPreview: clientCfg.url ? clientCfg.url : null,
        },
      }));
    }
  }, []);

  // Auth lifecycle
  useEffect(() => {
    void refreshIntegrations();
    const client = getSupabaseClient();
    if (!client) {
      setAuthLoading(false);
      setUser(null);
      return;
    }

    let active = true;
    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshIntegrations]);

  // Keep-alive leve a cada 4 min enquanto a aba estiver aberta (evita hibernação durante uso)
  useEffect(() => {
    const timer = window.setInterval(() => {
      fetch('/api/health').catch(() => {});
    }, 4 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const repository = useMemo(() => {
    return new DataRepository(supabaseConfigured ? user?.id ?? null : null);
  }, [supabaseConfigured, user?.id]);

  const reloadAll = useCallback(async () => {
    if (supabaseConfigured && !user) {
      setCampaigns([]);
      setLeads([]);
      setConversations([]);
      setOutreachMessages([]);
      setFollowUps([]);
      setLoadingData(false);
      return;
    }
    setLoadingData(true);
    try {
      const data = await repository.loadAll();
      setCampaigns(data.campaigns);
      setLeads(data.leads);
      setConversations(data.conversations);
      setOutreachMessages(data.outreach_messages);
      setFollowUps(data.follow_ups);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Erro ao carregar dados do banco.',
        'error'
      );
    } finally {
      setLoadingData(false);
    }
  }, [repository, supabaseConfigured, user, showToast]);

  useEffect(() => {
    if (!authLoading) {
      void reloadAll();
    }
  }, [authLoading, reloadAll]);

  const signIn = useCallback(async (email: string, password: string) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase não configurado.');
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase não configurado.');
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw new Error(error.message);
    return { needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
    setUser(null);
    showToast('Sessão encerrada.', 'info');
  }, [showToast]);

  const createCampaign = useCallback(
    async (input: {
      name: string;
      source: LeadSource;
      niche: string;
      city?: string | null;
      state?: string | null;
      target_count?: number;
      imported_count?: number;
    }) => {
      const created = await repository.createCampaign(input);
      setCampaigns((prev) => [created, ...prev]);
      return created;
    },
    [repository]
  );

  const importLeads = useCallback(
    async (inputs: CreateLeadInput[]) => {
      const result = await repository.createLeadsBatch(inputs, leads);
      if (result.inserted.length > 0) {
        setLeads((prev) => [...result.inserted, ...prev]);
      }
      return result;
    },
    [repository, leads]
  );

  const updateLead = useCallback(
    async (
      id: string,
      patch: Partial<CreateLeadInput> & {
        last_contact_at?: string | null;
        next_follow_up_at?: string | null;
      }
    ) => {
      const updated = await repository.updateLead(id, patch);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      return updated;
    },
    [repository]
  );

  const deleteLead = useCallback(
    async (id: string) => {
      await repository.deleteLead(id);
      setLeads((prev) => prev.filter((l) => l.id !== id));
      setConversations((prev) => prev.filter((c) => c.lead_id !== id));
      setOutreachMessages((prev) => prev.filter((m) => m.lead_id !== id));
      setFollowUps((prev) => prev.filter((f) => f.lead_id !== id));
      if (selectedLeadIdForModal === id) setSelectedLeadIdForModal(null);
      if (selectedLeadIdForAi === id) setSelectedLeadIdForAi(null);
      showToast('Lead removido do CRM.', 'info');
    },
    [repository, selectedLeadIdForModal, selectedLeadIdForAi, showToast]
  );

  const addConversation = useCallback(
    async (input: {
      lead_id: string;
      channel: ConversationChannel;
      direction: 'outbound' | 'inbound';
      message: string;
    }) => {
      const created = await repository.addConversation(input);
      setConversations((prev) => [created, ...prev]);
      setLeads((prev) =>
        prev.map((l) =>
          l.id === input.lead_id ? { ...l, last_contact_at: created.sent_at } : l
        )
      );
      return created;
    },
    [repository]
  );

  const saveOutreachMessages = useCallback(
    async (
      leadId: string,
      items: Array<{
        message_type: OutreachMessageType;
        opportunity_summary?: string | null;
        content: string;
        ai_provider?: string | null;
      }>
    ) => {
      const created = await repository.saveOutreachMessages(leadId, items);
      setOutreachMessages((prev) => [...created, ...prev]);
      return created;
    },
    [repository]
  );

  const markOutreachUsed = useCallback(
    async (messageId: string) => {
      await repository.markOutreachUsed(messageId);
      const now = new Date().toISOString();
      setOutreachMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, is_used: true, used_at: now } : m))
      );
    },
    [repository]
  );

  const createFollowUp = useCallback(
    async (input: {
      lead_id: string;
      due_at: string;
      channel: 'whatsapp' | 'instagram' | 'telefone' | 'email';
      note?: string | null;
    }) => {
      const created = await repository.createFollowUp(input);
      setFollowUps((prev) => [...prev, created].sort((a, b) => a.due_at.localeCompare(b.due_at)));
      setLeads((prev) =>
        prev.map((l) =>
          l.id === input.lead_id ? { ...l, next_follow_up_at: created.due_at } : l
        )
      );
      return created;
    },
    [repository]
  );

  const updateFollowUpStatus = useCallback(
    async (id: string, status: FollowUpStatus) => {
      const updated = await repository.updateFollowUpStatus(id, status);
      setFollowUps((prev) => prev.map((f) => (f.id === id ? updated : f)));
    },
    [repository]
  );

  const deleteFollowUp = useCallback(
    async (id: string) => {
      await repository.deleteFollowUp(id);
      setFollowUps((prev) => prev.filter((f) => f.id !== id));
    },
    [repository]
  );

  const openAiForLead = useCallback((leadId: string) => {
    setSelectedLeadIdForModal(null);
    setSelectedLeadIdForAi(leadId);
    setActivePage('ai-outreach');
  }, []);

  const sendLeadsToAutoDispatch = useCallback((leadIds: string[], autoStart = true) => {
    setSelectedLeadIdForModal(null);
    setAutoDispatchLeadIds(leadIds);
    setAutoStartDispatch(autoStart);
    setActivePage('whatsapp-auto');
  }, []);

  const clearAutoDispatchTrigger = useCallback(() => {
    setAutoDispatchLeadIds([]);
    setAutoStartDispatch(false);
  }, []);

  const value: AppContextValue = {
    activePage,
    setActivePage,
    selectedLeadIdForModal,
    setSelectedLeadIdForModal,
    selectedLeadIdForAi,
    setSelectedLeadIdForAi,
    openAiForLead,
    autoDispatchLeadIds,
    autoStartDispatch,
    sendLeadsToAutoDispatch,
    clearAutoDispatchTrigger,
    supabaseConfigured,
    authLoading,
    user,
    storageMode: repository.mode,
    signIn,
    signUp,
    signOut,
    integrations,
    refreshIntegrations,
    loadingData,
    campaigns,
    leads,
    conversations,
    outreachMessages,
    followUps,
    reloadAll,
    createCampaign,
    importLeads,
    updateLead,
    deleteLead,
    addConversation,
    saveOutreachMessages,
    markOutreachUsed,
    createFollowUp,
    updateFollowUpStatus,
    deleteFollowUp,
    toasts,
    showToast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider');
  return ctx;
}
