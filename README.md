# Lead Scanner Lite

CRM SaaS minimalista e inteligente para prospecção B2B de empresas sem site ou presença digital estruturada, integrando Google Maps (Google Places API), Instagram (API oficial + cadastro manual/CSV), geração de abordagens personalizadas com IA, Pipeline Kanban e gestão de follow-ups.

## Stack Tecnológica

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Vite
- **Backend API Proxy:** Express + TypeScript (`server/`)
- **Banco de Dados & Auth:** Supabase (PostgreSQL + Auth + Row Level Security) com modo de persistência local imediato enquanto as chaves não são configuradas
- **Integrações:** Google Places API (New), OpenAI / Google Gemini API, Meta Instagram Graph API (Business Discovery)

## Como Executar

```bash
npm install
cp .env.example .env
npm run dev
```

- Frontend: `http://localhost:5173`
- API Local: `http://localhost:3001`

Para build e execução em produção:

```bash
npm run build
npm start
```

## Configuração do Banco de Dados (Supabase)

1. Crie um projeto no [Supabase](https://supabase.com).
2. Abra o **SQL Editor** e execute integralmente o arquivo:
   `supabase/migrations/001_initial_schema.sql`
3. O script cria as 6 tabelas (`users`, `campaigns`, `leads`, `conversations`, `outreach_messages`, `follow_ups`), triggers automáticos, índices únicos anti-duplicidade (`google_place_id`, `normalized_phone`, `normalized_instagram`) e políticas de **Row Level Security (RLS)**.
4. Copie `Project URL` e `anon public key` para `.env` ou configure diretamente na aba **Configurações** da aplicação.

## Credenciais Necessárias (`.env`)

| Variável | Onde obter | Obrigatória para |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Settings → API | Banco na nuvem + Auth + RLS |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Settings → API | Banco na nuvem + Auth + RLS |
| `GOOGLE_PLACES_API_KEY` | Google Cloud Console → Places API (New) | Módulo Google Maps |
| `OPENAI_API_KEY` ou `GEMINI_API_KEY` | OpenAI Platform / Google AI Studio | Gerador de Abordagens IA e Follow-ups IA |
| `INSTAGRAM_ACCESS_TOKEN` + `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Meta for Developers (Graph API) | Consulta automática Business Discovery (opcional; cadastro manual e CSV funcionam sem esta chave) |
