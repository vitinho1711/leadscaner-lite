-- ============================================================================
-- LEAD SCANNER LITE — SCHEMA SUPABASE (PostgreSQL + RLS + Deduplicação)
-- ============================================================================
-- Execute este script no SQL Editor do seu projeto Supabase.
-- Ele cria todas as tabelas, índices de deduplicação, triggers e políticas RLS.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABELA: users
-- Espelho público de auth.users para perfil e preferências do usuário.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  company_name TEXT,
  default_city TEXT,
  default_state TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. TABELA: campaigns
-- Campanhas de prospecção por nicho, cidade e origem (Google Maps / Instagram).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('google_maps', 'instagram', 'manual', 'csv')),
  niche TEXT NOT NULL,
  city TEXT,
  state TEXT,
  target_count INTEGER DEFAULT 20,
  imported_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. TABELA: leads
-- Núcleo do CRM com deduplicação por telefone, Instagram e Google Place ID.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,

  -- Dados da empresa
  company_name TEXT NOT NULL,
  contact_name TEXT,
  phone TEXT,
  normalized_phone TEXT,
  instagram_username TEXT,
  normalized_instagram TEXT,
  instagram_url TEXT,
  instagram_bio TEXT,
  website TEXT,
  has_website BOOLEAN NOT NULL DEFAULT FALSE,

  -- Localização e segmentação
  address TEXT,
  city TEXT,
  state TEXT,
  niche TEXT,
  category TEXT,

  -- Metadados de origem
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('google_maps', 'instagram', 'manual', 'csv')),
  google_place_id TEXT,
  google_maps_url TEXT,
  google_rating NUMERIC(2,1),
  google_reviews_count INTEGER,

  -- Pipeline CRM (9 etapas)
  status TEXT NOT NULL DEFAULT 'novo_lead' CHECK (
    status IN (
      'novo_lead',
      'qualificado',
      'abordagem_enviada',
      'respondeu',
      'interessado',
      'reuniao_agendada',
      'negociacao',
      'fechado',
      'perdido'
    )
  ),

  -- Acompanhamento
  notes TEXT,
  last_contact_at TIMESTAMPTZ,
  next_follow_up_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices de busca e performance
CREATE INDEX IF NOT EXISTS idx_leads_user_status ON public.leads(user_id, status);
CREATE INDEX IF NOT EXISTS idx_leads_user_source ON public.leads(user_id, source);
CREATE INDEX IF NOT EXISTS idx_leads_user_has_website ON public.leads(user_id, has_website);
CREATE INDEX IF NOT EXISTS idx_leads_user_created_at ON public.leads(user_id, created_at DESC);

-- Índices únicos parciais para evitar duplicidade por usuário
CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_user_google_place_id
  ON public.leads(user_id, google_place_id)
  WHERE google_place_id IS NOT NULL AND google_place_id <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_user_normalized_phone
  ON public.leads(user_id, normalized_phone)
  WHERE normalized_phone IS NOT NULL AND normalized_phone <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_user_normalized_instagram
  ON public.leads(user_id, normalized_instagram)
  WHERE normalized_instagram IS NOT NULL AND normalized_instagram <> '';

-- ----------------------------------------------------------------------------
-- 4. TABELA: conversations
-- Histórico de interações e mensagens trocadas com o lead.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'instagram', 'telefone', 'email', 'nota')),
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  message TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_lead_sent ON public.conversations(lead_id, sent_at DESC);

-- ----------------------------------------------------------------------------
-- 5. TABELA: outreach_messages
-- Mensagens de abordagem e follow-up geradas pela IA para cada lead.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.outreach_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  message_type TEXT NOT NULL CHECK (
    message_type IN (
      'curiosidade',
      'problema_oportunidade',
      'consultiva',
      'follow_up_1',
      'follow_up_2',
      'follow_up_contextual'
    )
  ),
  opportunity_summary TEXT,
  content TEXT NOT NULL,
  ai_provider TEXT,
  is_used BOOLEAN NOT NULL DEFAULT FALSE,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outreach_messages_lead ON public.outreach_messages(lead_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. TABELA: follow_ups
-- Lembretes agendados de acompanhamento comercial.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  due_at TIMESTAMPTZ NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'instagram', 'telefone', 'email')),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'concluido', 'cancelado')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_follow_ups_user_due ON public.follow_ups(user_id, status, due_at ASC);
CREATE INDEX IF NOT EXISTS idx_follow_ups_lead ON public.follow_ups(lead_id);

-- ----------------------------------------------------------------------------
-- TRIGGERS: updated_at e sincronização de auth.users -> public.users
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_campaigns_updated_at ON public.campaigns;
CREATE TRIGGER trg_campaigns_updated_at BEFORE UPDATE ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_follow_ups_updated_at ON public.follow_ups;
CREATE TRIGGER trg_follow_ups_updated_at BEFORE UPDATE ON public.follow_ups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) — Proteção estrita por usuário autenticado
-- ----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outreach_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;

-- users
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own" ON public.users
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "users_insert_own" ON public.users;
CREATE POLICY "users_insert_own" ON public.users
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- campaigns
DROP POLICY IF EXISTS "campaigns_all_own" ON public.campaigns;
CREATE POLICY "campaigns_all_own" ON public.campaigns
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- leads
DROP POLICY IF EXISTS "leads_all_own" ON public.leads;
CREATE POLICY "leads_all_own" ON public.leads
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- conversations
DROP POLICY IF EXISTS "conversations_all_own" ON public.conversations;
CREATE POLICY "conversations_all_own" ON public.conversations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- outreach_messages
DROP POLICY IF EXISTS "outreach_messages_all_own" ON public.outreach_messages;
CREATE POLICY "outreach_messages_all_own" ON public.outreach_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- follow_ups
DROP POLICY IF EXISTS "follow_ups_all_own" ON public.follow_ups;
CREATE POLICY "follow_ups_all_own" ON public.follow_ups
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Sincroniza usuários que já existiam em auth.users antes da migration
INSERT INTO public.users (id, email, full_name)
SELECT
  id,
  email,
  COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1))
FROM auth.users
ON CONFLICT (id) DO NOTHING;
