interface LeadPayload {
  company_name: string;
  contact_name?: string | null;
  niche?: string | null;
  category?: string | null;
  city?: string | null;
  state?: string | null;
  website?: string | null;
  has_website?: boolean;
  phone?: string | null;
  instagram_username?: string | null;
  instagram_bio?: string | null;
  google_rating?: number | null;
  google_reviews_count?: number | null;
  source?: string;
  notes?: string | null;
  status?: string;
}

interface ConversationItem {
  channel: string;
  direction: 'outbound' | 'inbound';
  message: string;
  sent_at: string;
}

const SYSTEM_PROMPT = `Você é um estrategista comercial B2B especialista em prospecção consultiva para venda de sites profissionais e estruturação de presença digital para empresas locais no Brasil.

REGRAS OBRIGATÓRIAS DAS MENSAGENS (SIGA TODAS SEM EXCEÇÃO):
1. Escreva em português do Brasil com linguagem 100% humana, natural e direta — como uma pessoa real mandando mensagem no WhatsApp ou Direct do Instagram.
2. NUNCA pareça mensagem automática, script pronto, marketing agressivo ou texto corporativo frio ("Prezado", "Temos a solução ideal", "Alavanque seus resultados").
3. Seja curto e objetivo: cada mensagem deve ter entre 2 e 4 frases curtas.
4. Personalize usando EXCLUSIVAMENTE informações reais fornecidas nos dados da empresa (nome da empresa, cidade, nicho, nota/quantidade de avaliações no Google, perfil/bio do Instagram, ausência de site).
5. Desperte curiosidade genuína com uma pergunta leve no final.
6. NUNCA comece oferecendo preço, valores, pacotes ou desconto.
7. NUNCA invente problemas, dados, acessos, métricas ou informações que não estejam nos dados enviados.
8. NUNCA inclua links ou URLs nas mensagens iniciais (curiosidade, problema_oportunidade e consultiva).
9. Priorize a oferta de montar uma prévia gratuita do site (sem compromisso) para a empresa visualizar como ficaria no ar.

Retorne APENAS JSON válido, sem markdown ao redor.`;

function buildLeadContext(lead: LeadPayload, conversations: ConversationItem[] = []): string {
  const lines = [
    `Empresa: ${lead.company_name}`,
    lead.contact_name ? `Responsável: ${lead.contact_name}` : null,
    lead.niche ? `Nicho: ${lead.niche}` : null,
    lead.category ? `Categoria: ${lead.category}` : null,
    lead.city || lead.state ? `Localização: ${[lead.city, lead.state].filter(Boolean).join(' - ')}` : null,
    `Possui site cadastrado: ${lead.has_website && lead.website ? `Sim (${lead.website})` : 'Não possui site identificado'}`,
    lead.google_rating != null
      ? `Avaliação Google Maps: ${lead.google_rating} estrelas (${lead.google_reviews_count ?? 0} avaliações)`
      : null,
    lead.instagram_username ? `Instagram: @${lead.instagram_username.replace(/^@/, '')}` : null,
    lead.instagram_bio ? `Bio do Instagram: "${lead.instagram_bio}"` : null,
    lead.source ? `Origem do lead: ${lead.source}` : null,
    lead.status ? `Etapa atual no CRM: ${lead.status}` : null,
    lead.notes ? `Observações registradas: ${lead.notes}` : null,
  ].filter(Boolean);

  if (conversations.length > 0) {
    lines.push('\nHistórico recente de contato:');
    for (const item of conversations.slice(0, 8)) {
      const dir = item.direction === 'outbound' ? 'Enviada' : 'Recebida';
      lines.push(`- [${dir} via ${item.channel}]: ${item.message}`);
    }
  }

  return lines.join('\n');
}

function stripUrlsFromOpening(text: string): string {
  return text.replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s{2,}/g, ' ').trim();
}

function extractJson(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as Record<string, unknown>;
}

async function callOpenAI(
  apiKey: string,
  model: string,
  userPrompt: string
): Promise<{ text: string; provider: string; model: string }> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.75,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (!response.ok || data.error) {
    throw new Error(data.error?.message || `OpenAI API retornou HTTP ${response.status}`);
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('OpenAI retornou resposta vazia.');
  }

  return { text: content, provider: 'openai', model };
}

async function callGeminiSingle(
  apiKey: string,
  model: string,
  userPrompt: string
): Promise<{ ok: boolean; status: number; text?: string; errorMessage?: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.75,
        responseMimeType: 'application/json',
      },
    }),
  });

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };

  if (!response.ok || data.error) {
    return {
      ok: false,
      status: response.status,
      errorMessage: data.error?.message || `Gemini API retornou HTTP ${response.status}`,
    };
  }

  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    return { ok: false, status: 500, errorMessage: 'Gemini retornou resposta vazia.' };
  }

  return { ok: true, status: response.status, text: content };
}

async function callGemini(
  apiKey: string,
  model: string,
  userPrompt: string
): Promise<{ text: string; provider: string; model: string }> {
  const candidates = Array.from(
    new Set([
      model,
      'gemini-3-flash-preview',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.1-flash-lite-preview',
    ])
  );

  let lastError = 'Falha ao consultar Gemini API.';

  for (const candidate of candidates) {
    const result = await callGeminiSingle(apiKey, candidate, userPrompt);
    if (result.ok && result.text) {
      return { text: result.text, provider: 'gemini', model: candidate };
    }
    lastError = result.errorMessage || lastError;
    // Só faz fallback automático em 503 (alta demanda) ou 404 (modelo descontinuado)
    if (result.status !== 503 && result.status !== 404) {
      break;
    }
  }

  throw new Error(lastError);
}

async function runLlm(userPrompt: string): Promise<{ text: string; provider: string; model: string }> {
  const preferred = (process.env.AI_PROVIDER || '').toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiModel = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3-flash-preview';

  if (preferred === 'gemini' && geminiKey) {
    return callGemini(geminiKey, geminiModel, userPrompt);
  }
  if (preferred === 'openai' && openaiKey) {
    return callOpenAI(openaiKey, openaiModel, userPrompt);
  }
  if (openaiKey) {
    return callOpenAI(openaiKey, openaiModel, userPrompt);
  }
  if (geminiKey) {
    return callGemini(geminiKey, geminiModel, userPrompt);
  }

  throw Object.assign(
    new Error(
      'Nenhuma chave de API de Inteligência Artificial configurada. Adicione OPENAI_API_KEY ou GEMINI_API_KEY em Configurações.'
    ),
    { code: 'MISSING_API_KEY' }
  );
}

export async function generateFullOutreach(
  lead: LeadPayload,
  conversations: ConversationItem[] = [],
  customContext?: string
) {
  const context = buildLeadContext(lead, conversations);
  const prompt = `Analise os dados reais desta empresa e crie uma análise objetiva de oportunidade comercial + 5 mensagens personalizadas seguindo rigorosamente todas as regras.

DADOS REAIS DO LEAD:
${context}
${customContext ? `\nInstrução adicional do usuário: ${customContext}` : ''}

Retorne exatamente este formato JSON:
{
  "opportunity_summary": "Resumo objetivo em 2 frases da principal oportunidade comercial identificada nos dados reais (sem inventar fatos).",
  "messages": {
    "curiosidade": "Abordagem 1 — Abordagem por curiosidade (sem links, sem preço, curta, oferecendo prévia gratuita do site).",
    "problema_oportunidade": "Abordagem 2 — Abordagem identificando um problema ou oportunidade real dos dados (sem links, sem preço, oferecendo prévia gratuita).",
    "consultiva": "Abordagem 3 — Abordagem comercial consultiva (sem links, sem preço, tom parceiro, oferecendo prévia gratuita do site).",
    "follow_up_1": "Primeiro follow-up curto e leve, retomando o contato sem pressão.",
    "follow_up_2": "Segundo follow-up educado e direto, oferecendo encerrar ou enviar a prévia gratuita quando fizer sentido."
  }
}`;

  const raw = await runLlm(prompt);
  const parsed = extractJson(raw.text);
  const msgs = (parsed.messages || {}) as Record<string, string>;

  return {
    opportunity_summary: String(parsed.opportunity_summary || '').trim(),
    provider: raw.provider,
    model: raw.model,
    messages: {
      curiosidade: stripUrlsFromOpening(String(msgs.curiosidade || '')),
      problema_oportunidade: stripUrlsFromOpening(String(msgs.problema_oportunidade || '')),
      consultiva: stripUrlsFromOpening(String(msgs.consultiva || '')),
      follow_up_1: String(msgs.follow_up_1 || '').trim(),
      follow_up_2: String(msgs.follow_up_2 || '').trim(),
    },
  };
}

export async function generateContextualFollowUp(
  lead: LeadPayload,
  conversations: ConversationItem[] = [],
  followUpNote?: string
) {
  const context = buildLeadContext(lead, conversations);
  const prompt = `Com base nos dados reais da empresa e no histórico de contato abaixo, crie UMA nova mensagem curta de acompanhamento (follow-up) natural, humana, objetiva, sem pressão e sem mencionar preço, reforçando a facilidade de ver uma prévia gratuita do site.

DADOS E HISTÓRICO DO LEAD:
${context}
${followUpNote ? `\nObservação do lembrete de follow-up: ${followUpNote}` : ''}

Retorne exatamente este formato JSON:
{
  "opportunity_summary": "Contexto breve do momento atual do lead.",
  "message": "Mensagem de follow-up pronta para enviar."
}`;

  const raw = await runLlm(prompt);
  const parsed = extractJson(raw.text);

  return {
    opportunity_summary: String(parsed.opportunity_summary || '').trim(),
    provider: raw.provider,
    model: raw.model,
    message: String(parsed.message || '').trim(),
  };
}
