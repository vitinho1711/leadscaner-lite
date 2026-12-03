-- ============================================================================
-- LEAD SCANNER LITE — SESSÃO PERSISTENTE DO WHATSAPP NO SUPABASE
-- ============================================================================
-- Execute este script no SQL Editor do seu projeto Supabase.
-- Permite que a sessão do WhatsApp QR Code sobreviva a reinicializações do Render.
-- Protegida por RLS estrito (acesso exclusivo do servidor via SUPABASE_SERVICE_ROLE_KEY).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.whatsapp_sessions (
  session_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, key)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_id ON public.whatsapp_sessions(session_id);

ALTER TABLE public.whatsapp_sessions ENABLE ROW LEVEL SECURITY;

-- Nenhuma política pública é criada intencionalmente:
-- somente o backend autenticado com SUPABASE_SERVICE_ROLE_KEY lê/grava esta tabela.
