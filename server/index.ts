import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import {
  analyzeReplyAndSuggestResponse,
  generateContextualFollowUp,
  generateFullOutreach,
} from './aiOutreach.ts';
import { getIntegrationsStatus, loadEnv, saveEnvKeys } from './envStore.ts';
import { searchGooglePlaces } from './googlePlaces.ts';
import { lookupInstagramBusinessProfile } from './instagramApi.ts';
import { sendWhatsAppCloudMessage } from './whatsappApi.ts';
import {
  autoRestoreWhatsAppSession,
  connectWhatsAppQr,
  disconnectWhatsAppQr,
  getWhatsAppQrStatus,
  isWhatsAppQrConnected,
  sendWhatsAppQrMessage,
} from './whatsappQr.ts';

loadEnv();

const app = express();
const PORT = Number(process.env.PORT || process.env.API_PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Health & integrations status
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'lead-scanner-lite-api' });
});

app.get('/api/config/status', (_req, res) => {
  res.json(getIntegrationsStatus());
});

app.post('/api/config/keys', (req, res) => {
  try {
    const body = (req.body || {}) as Record<string, string | undefined>;
    saveEnvKeys(body);
    res.json({
      ok: true,
      status: getIntegrationsStatus(),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Erro ao salvar configurações.',
    });
  }
});

// Google Places API (New) — Prospecção Google Maps
app.post('/api/google-places/search', async (req, res) => {
  try {
    const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
    if (!apiKey) {
      res.status(400).json({
        code: 'MISSING_API_KEY',
        keyName: 'GOOGLE_PLACES_API_KEY',
        error:
          'Chave GOOGLE_PLACES_API_KEY não configurada. Adicione sua chave da Google Places API (New) em Configurações para pesquisar empresas reais.',
      });
      return;
    }

    const { niche, city, state, maxResults, onlyWithoutWebsite } = req.body as {
      niche?: string;
      city?: string;
      state?: string;
      maxResults?: number;
      onlyWithoutWebsite?: boolean;
    };

    if (!niche?.trim() || !city?.trim() || !state?.trim()) {
      res.status(400).json({
        error: 'Informe nicho empresarial, cidade e estado para realizar a busca.',
      });
      return;
    }

    const result = await searchGooglePlaces(
      {
        niche,
        city,
        state,
        maxResults: maxResults || 20,
        onlyWithoutWebsite: onlyWithoutWebsite !== false,
      },
      apiKey
    );

    res.json(result);
  } catch (error) {
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Falha ao consultar Google Places API.',
    });
  }
});

// Instagram Graph API — Consulta autorizada Business Discovery
app.post('/api/instagram/lookup', async (req, res) => {
  try {
    const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
    const businessAccountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID?.trim();

    if (!accessToken || !businessAccountId) {
      res.status(400).json({
        code: 'MISSING_API_KEY',
        keyName: 'INSTAGRAM_ACCESS_TOKEN e INSTAGRAM_BUSINESS_ACCOUNT_ID',
        error:
          'Credenciais da Instagram Graph API (Business Discovery) não configuradas. Configure em Configurações ou utilize o cadastro manual / importação CSV.',
      });
      return;
    }

    const { username } = req.body as { username?: string };
    if (!username?.trim()) {
      res.status(400).json({ error: 'Informe um @usuário ou link do perfil do Instagram.' });
      return;
    }

    const profile = await lookupInstagramBusinessProfile(username, accessToken, businessAccountId);
    res.json({ profile });
  } catch (error) {
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Falha ao consultar Instagram Graph API.',
    });
  }
});

// ALPHA VORTEX — Gerador de Abordagens e Follow-up Contextual
app.post('/api/ai/generate-outreach', async (req, res) => {
  try {
    const { lead, conversations, mode, customContext, messageTemplate, followUpStage } = req.body as {
      lead?: Record<string, unknown>;
      conversations?: Array<{
        channel: string;
        direction: 'outbound' | 'inbound';
        message: string;
        sent_at: string;
      }>;
      mode?: 'full' | 'followup_contextual';
      customContext?: string;
      messageTemplate?: string;
      followUpStage?: 'primeiro' | 'segundo' | 'terceiro' | 'ultimo';
    };

    if (!lead || !lead.company_name) {
      res.status(400).json({ error: 'Selecione um lead válido para gerar a abordagem.' });
      return;
    }

    if (mode === 'followup_contextual') {
      const result = await generateContextualFollowUp(
        lead as unknown as Parameters<typeof generateContextualFollowUp>[0],
        conversations || [],
        customContext,
        followUpStage || 'primeiro'
      );
      res.json(result);
      return;
    }

    const result = await generateFullOutreach(
      lead as unknown as Parameters<typeof generateFullOutreach>[0],
      conversations || [],
      customContext,
      messageTemplate
    );
    res.json(result);
  } catch (error) {
    const err = error as Error & { code?: string };
    if (err.code === 'MISSING_API_KEY') {
      res.status(400).json({
        code: 'MISSING_API_KEY',
        keyName: 'OPENAI_API_KEY ou GEMINI_API_KEY',
        error: err.message,
      });
      return;
    }
    res.status(502).json({
      error: err.message || 'Falha ao gerar mensagens com IA.',
    });
  }
});

// ALPHA VORTEX — Inteligência de Conversação & Quebra de Objeções
app.post('/api/ai/reply-assistant', async (req, res) => {
  try {
    const { lead, clientReply, conversations } = req.body as {
      lead?: Record<string, unknown>;
      clientReply?: string;
      conversations?: Array<{
        channel: string;
        direction: 'outbound' | 'inbound';
        message: string;
        sent_at: string;
      }>;
    };

    if (!lead || !lead.company_name) {
      res.status(400).json({ error: 'Selecione um lead válido.' });
      return;
    }
    if (!clientReply?.trim()) {
      res.status(400).json({ error: 'Cole a resposta ou selecione uma objeção do cliente.' });
      return;
    }

    const result = await analyzeReplyAndSuggestResponse(
      lead as unknown as Parameters<typeof analyzeReplyAndSuggestResponse>[0],
      clientReply,
      conversations || []
    );
    res.json(result);
  } catch (error) {
    const err = error as Error & { code?: string };
    if (err.code === 'MISSING_API_KEY') {
      res.status(400).json({
        code: 'MISSING_API_KEY',
        keyName: 'OPENAI_API_KEY ou GEMINI_API_KEY',
        error: err.message,
      });
      return;
    }
    res.status(502).json({
      error: err.message || 'Falha ao analisar resposta com ALPHA PROSPECT AI.',
    });
  }
});

// WhatsApp QR Code — Conexão direta via escaneamento no celular
app.get('/api/whatsapp/qr/status', (_req, res) => {
  res.json(getWhatsAppQrStatus());
});

app.post('/api/whatsapp/qr/connect', async (_req, res) => {
  try {
    const status = await connectWhatsAppQr();
    res.json(status);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Erro ao gerar QR Code do WhatsApp.',
    });
  }
});

app.post('/api/whatsapp/qr/disconnect', async (_req, res) => {
  try {
    const status = await disconnectWhatsAppQr();
    res.json(status);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Erro ao desconectar WhatsApp.',
    });
  }
});

// Envio automático WhatsApp (usa sessão QR Code se conectada, ou WhatsApp Cloud API da Meta)
app.post('/api/whatsapp/send', async (req, res) => {
  try {
    const { phone, message } = req.body as { phone?: string; message?: string };
    if (!phone?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Informe telefone e mensagem para envio no WhatsApp.' });
      return;
    }

    if (isWhatsAppQrConnected()) {
      const result = await sendWhatsAppQrMessage(phone, message);
      res.json(result);
      return;
    }

    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

    if (!accessToken || !phoneNumberId) {
      res.status(400).json({
        code: 'MISSING_API_KEY',
        keyName: 'WhatsApp QR Code ou WHATSAPP_ACCESS_TOKEN',
        error:
          'Conecte seu WhatsApp escaneando o QR Code no topo da tela (ou configure a WhatsApp Cloud API em Configurações) para disparar automaticamente.',
      });
      return;
    }

    const result = await sendWhatsAppCloudMessage({
      phone,
      message,
      accessToken,
      phoneNumberId,
    });
    res.json(result);
  } catch (error) {
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Falha ao enviar mensagem no WhatsApp.',
    });
  }
});

// Em produção, servir o bundle React compilado em dist/
if (process.env.NODE_ENV === 'production') {
  const distPath = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Lead Scanner Lite API] rodando em http://0.0.0.0:${PORT}`);
  void autoRestoreWhatsAppSession();
});
