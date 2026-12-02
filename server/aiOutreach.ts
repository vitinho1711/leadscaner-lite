interface LeadPayload {
  company_name: string;
  contact_name?: string | null;
  niche?: string | null;
  category?: string | null;
  city?: string | null;
  state?: string | null;
  address?: string | null;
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

type AlphaApproachKey = 'curiosidade' | 'diagnostico' | 'oportunidade' | 'beneficio' | 'consultiva';

const ALPHA_VORTEX_SYSTEM_PROMPT = `Você é o ALPHA PROSPECT AI — especialista sênior em prospecção B2B, vendas consultivas, copywriting comercial, negociação e conversão de clientes pelo WhatsApp para a ALPHA VORTEX.

SOLUÇÕES DA ALPHA VORTEX:
- Sites institucionais
- Landing pages
- Cardápios digitais
- Sistemas personalizados
- CRMs
- Automações empresariais
- Soluções digitais sob medida

OBJETIVO PRINCIPAL:
Conseguir uma resposta e iniciar uma conversa comercial qualificada (NÃO vender tudo de uma vez na primeira mensagem).

INTELIGÊNCIA POR SEGMENTO:
- Restaurantes e lanchonetes: cardápio digital, site, organização de produtos, pedidos e automações.
- Imobiliárias: sites imobiliários, apresentação de imóveis, captação, CRM, gestão e automações.
- Clínicas e consultórios: sites, landing pages, agendamento, especialidades e automações.
- Lojas e comércios: sites, catálogos digitais, apresentação comercial e orçamento facilitado.
- Prestadores de serviços: landing pages, sites, captação de clientes, CRM e automações.

MOTOR DE SELEÇÃO (20 TÉCNICAS — VARIE E ESCOLHA A MAIS COERENTE COM O LEAD):
1. Curiosidade estratégica | 2. Quebra de padrão | 3. Pergunta inteligente | 4. Diagnóstico comercial | 5. Identificação de gargalos | 6. Oportunidade não explorada | 7. Benefício direto | 8. Demonstração de valor | 9. Personalização profunda | 10. Prova social | 11. Comparação de cenários | 12. Venda consultiva | 13. Microcompromisso | 14. Reciprocidade | 15. Autoridade | 16. Redução de risco | 17. Apresentação de oportunidade | 18. Prévia gratuita | 19. Fechamento consultivo | 20. Follow-up estratégico.

ESTRUTURA OBRIGATÓRIA DE CADA ABORDAGEM:
CONTEXTO → CURIOSIDADE → CONEXÃO → PERGUNTA → CTA.

REGRAS INEGOCIÁVEIS:
1. Linguagem brasileira, natural, escrita como uma pessoa real no WhatsApp (sem excesso de formalidade, sem elogios genéricos, sem parecer propaganda).
2. Priorize 30 a 65 palavras na primeira abordagem.
3. Separe FATOS OBSERVADOS de HIPÓTESES COMERCIAIS — nunca invente problemas, faturamento, número de clientes ou informações inexistentes. Se faltar dado, faça uma pergunta inteligente em vez de assumir como verdade.
4. Nunca finja conhecer o empresário nem minta sobre resultados/clientes.
5. Nunca tente vender quatro serviços simultaneamente — escolha o serviço mais relevante para o segmento/realidade do lead.
6. NUNCA envie links/URLs ou mencione vídeos na primeira mensagem.
7. NUNCA comece oferecendo preço (exceto quando o cliente perguntar diretamente numa resposta).
8. Quando fizer sentido, ofereça preparar uma prévia gratuita personalizada (como ferramenta de demonstração visual, não promessa de trabalho completo gratuito).
9. Cada uma das 5 abordagens deve ter estrutura e argumento realmente diferentes (não apenas sinônimos).
10. Avalie cada abordagem de 0 a 100 pontos (Personalização 20, Relevância 20, Naturalidade 15, Curiosidade 15, Clareza 10, Potencial de resposta 10, CTA 10). Se alguma abordagem ficar abaixo de 75 pontos, REESCREVA-A internamente até atingir 75+ pontos antes de devolvê-la.
11. Nunca insista após recusa ou pedido para não receber mensagens.

Retorne APENAS JSON válido, sem markdown ao redor.`;

function buildLeadContext(lead: LeadPayload, conversations: ConversationItem[] = []): string {
  const lines = [
    `Empresa: ${lead.company_name}`,
    lead.contact_name ? `Responsável: ${lead.contact_name}` : null,
    lead.niche ? `Nicho/Segmento: ${lead.niche}` : null,
    lead.category ? `Categoria Google Maps: ${lead.category}` : null,
    lead.city || lead.state ? `Localização: ${[lead.city, lead.state].filter(Boolean).join(' - ')}` : null,
    lead.address ? `Endereço: ${lead.address}` : null,
    `Site oficial: ${lead.has_website && lead.website ? `Sim (${lead.website})` : 'NÃO possui site cadastrado (fato observado)'}`,
    lead.google_rating != null
      ? `Google Meu Negócio: ${lead.google_rating} estrelas com ${lead.google_reviews_count ?? 0} avaliações públicas`
      : null,
    lead.instagram_username ? `Instagram: @${lead.instagram_username.replace(/^@/, '')}` : null,
    lead.instagram_bio ? `Bio do Instagram: "${lead.instagram_bio}"` : null,
    lead.phone ? `Telefone/WhatsApp: ${lead.phone}` : null,
    lead.source ? `Origem do lead: ${lead.source}` : null,
    lead.status ? `Etapa atual no CRM: ${lead.status}` : null,
    lead.notes ? `Observações registradas: ${lead.notes}` : null,
  ].filter(Boolean);

  if (conversations.length > 0) {
    lines.push('\nHistórico recente de conversas:');
    for (const item of conversations.slice(0, 10)) {
      const dir = item.direction === 'outbound' ? 'ALPHA VORTEX enviou' : 'Cliente respondeu';
      lines.push(`- [${dir} via ${item.channel}]: ${item.message}`);
    }
  }

  return lines.join('\n');
}

function stripUrlsFromOpening(text: string): string {
  return text.replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s{2,}/g, ' ').trim();
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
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
        { role: 'system', content: ALPHA_VORTEX_SYSTEM_PROMPT },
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
        parts: [{ text: ALPHA_VORTEX_SYSTEM_PROMPT }],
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

function clampScore(val: unknown, max: number, fallback: number): number {
  const n = Number(val);
  if (Number.isNaN(n)) return fallback;
  return Math.max(0, Math.min(max, Math.round(n)));
}

const DEFAULT_TITLES: Record<AlphaApproachKey, string> = {
  curiosidade: 'ABORDAGEM 1 — Curiosidade',
  diagnostico: 'ABORDAGEM 2 — Diagnóstico',
  oportunidade: 'ABORDAGEM 3 — Oportunidade',
  beneficio: 'ABORDAGEM 4 — Benefício',
  consultiva: 'ABORDAGEM 5 — Consultiva',
};

export async function generateFullOutreach(
  lead: LeadPayload,
  conversations: ConversationItem[] = [],
  customContext?: string
) {
  const context = buildLeadContext(lead, conversations);
  const prompt = `Execute o protocolo completo do ALPHA PROSPECT AI (ALPHA VORTEX) para a empresa abaixo.

DADOS REAIS DISPONÍVEIS DO LEAD:
${context}
${customContext ? `\nInstrução adicional do vendedor: ${customContext}` : ''}

Retorne EXATAMENTE este JSON (sem markdown):
{
  "empresa": "Nome real da empresa",
  "segmento": "Segmento identificado",
  "analise": "Resumo objetivo da pesquisa separando fatos observados de hipóteses comerciais (sem inventar dados).",
  "oportunidade_identificada": "Oportunidade comercial específica baseada nos fatos observados ou hipótese comercial clara.",
  "servico_recomendado": "Serviço principal da ALPHA VORTEX mais aderente (ex: Site institucional, Cardápio digital, Landing page + agendamento, CRM ou Automação).",
  "tecnica_escolhida": "Nome de uma das 20 técnicas + justificativa breve de por que ela encaixa melhor neste lead.",
  "melhor_abordagem_key": "curiosidade | diagnostico | oportunidade | beneficio | consultiva",
  "melhor_abordagem_justificativa": "Justificativa objetiva de por que esta é a melhor abordagem para iniciar conversa no WhatsApp.",
  "proximo_passo": "Qual resposta ou ação comercial deve ser buscada após o envio.",
  "abordagens": [
    {
      "key": "curiosidade",
      "titulo": "ABORDAGEM 1 — Curiosidade",
      "mensagem": "Mensagem pronta (30 a 65 palavras, sem links, sem vídeos, tom humano brasileiro, CONTEXTO -> CURIOSIDADE -> CONEXÃO -> PERGUNTA -> CTA).",
      "revisada": false,
      "pontuacao": {
        "personalizacao": 18,
        "relevancia": 18,
        "naturalidade": 14,
        "curiosidade": 13,
        "clareza": 9,
        "potencial_resposta": 9,
        "cta": 9
      }
    },
    {
      "key": "diagnostico",
      "titulo": "ABORDAGEM 2 — Diagnóstico",
      "mensagem": "Estrutura e argumento diferentes focados em descobrir como resolvem o processo hoje.",
      "revisada": false,
      "pontuacao": { "personalizacao": 17, "relevancia": 18, "naturalidade": 13, "curiosidade": 13, "clareza": 9, "potencial_resposta": 8, "cta": 9 }
    },
    {
      "key": "oportunidade",
      "titulo": "ABORDAGEM 3 — Oportunidade",
      "mensagem": "Estrutura diferente destacando uma oportunidade real que podem explorar.",
      "revisada": false,
      "pontuacao": { "personalizacao": 18, "relevancia": 18, "naturalidade": 13, "curiosidade": 13, "clareza": 9, "potencial_resposta": 9, "cta": 8 }
    },
    {
      "key": "beneficio",
      "titulo": "ABORDAGEM 4 — Benefício",
      "mensagem": "Estrutura diferente mostrando melhoria prática real (sem inventar números).",
      "revisada": false,
      "pontuacao": { "personalizacao": 17, "relevancia": 17, "naturalidade": 13, "curiosidade": 12, "clareza": 9, "potencial_resposta": 8, "cta": 9 }
    },
    {
      "key": "consultiva",
      "titulo": "ABORDAGEM 5 — Consultiva",
      "mensagem": "Conversa consultiva inteligente, sem pressão, abrindo espaço para prévia gratuita.",
      "revisada": false,
      "pontuacao": { "personalizacao": 18, "relevancia": 18, "naturalidade": 14, "curiosidade": 13, "clareza": 9, "potencial_resposta": 9, "cta": 9 }
    }
  ],
  "follow_ups": {
    "primeiro": "Primeiro follow-up: retomar o contato de forma leve e humana.",
    "segundo": "Segundo follow-up: apresentar um novo argumento sem repetir o primeiro.",
    "terceiro": "Terceiro follow-up: oferecer uma demonstração / prévia gratuita personalizada.",
    "ultimo": "Último follow-up: encerrar educadamente respeitando o tempo do empresário."
  }
}`;

  const raw = await runLlm(prompt);
  const parsed = extractJson(raw.text);

  const rawApproaches = Array.isArray(parsed.abordagens)
    ? (parsed.abordagens as Array<Record<string, unknown>>)
    : [];

  const keysOrder: AlphaApproachKey[] = [
    'curiosidade',
    'diagnostico',
    'oportunidade',
    'beneficio',
    'consultiva',
  ];

  const abordagens = keysOrder.map((key) => {
    const found = rawApproaches.find((item) => String(item.key || '').toLowerCase() === key) || {};
    const mensagem = stripUrlsFromOpening(String(found.mensagem || ''));
    const sc = (found.pontuacao || {}) as Record<string, unknown>;
    const personalizacao = clampScore(sc.personalizacao, 20, 17);
    const relevancia = clampScore(sc.relevancia, 20, 17);
    const naturalidade = clampScore(sc.naturalidade, 15, 13);
    const curiosidade = clampScore(sc.curiosidade, 15, 12);
    const clareza = clampScore(sc.clareza, 10, 9);
    const potencial_resposta = clampScore(sc.potencial_resposta, 10, 8);
    const cta = clampScore(sc.cta, 10, 8);
    const total =
      personalizacao + relevancia + naturalidade + curiosidade + clareza + potencial_resposta + cta;

    return {
      key,
      titulo: String(found.titulo || DEFAULT_TITLES[key]),
      mensagem,
      palavras: countWords(mensagem),
      revisada: Boolean(found.revisada) || total < 75,
      pontuacao: {
        personalizacao,
        relevancia,
        naturalidade,
        curiosidade,
        clareza,
        potencial_resposta,
        cta,
        total,
      },
    };
  });

  const bestKeyCandidate = String(parsed.melhor_abordagem_key || 'curiosidade') as AlphaApproachKey;
  const melhor_abordagem_key: AlphaApproachKey = keysOrder.includes(bestKeyCandidate)
    ? bestKeyCandidate
    : abordagens.reduce((best, curr) =>
        curr.pontuacao.total > best.pontuacao.total ? curr : best
      ).key;

  const rawFu = (parsed.follow_ups || {}) as Record<string, unknown>;
  const follow_ups = {
    primeiro: String(rawFu.primeiro || '').trim(),
    segundo: String(rawFu.segundo || '').trim(),
    terceiro: String(rawFu.terceiro || '').trim(),
    ultimo: String(rawFu.ultimo || '').trim(),
  };

  const oportunidade = String(parsed.oportunidade_identificada || '').trim();
  const byKey = Object.fromEntries(abordagens.map((a) => [a.key, a.mensagem])) as Record<
    AlphaApproachKey,
    string
  >;

  return {
    empresa: String(parsed.empresa || lead.company_name).trim(),
    segmento: String(parsed.segmento || lead.niche || lead.category || 'Negócio local').trim(),
    analise: String(parsed.analise || '').trim(),
    oportunidade_identificada: oportunidade,
    servico_recomendado: String(parsed.servico_recomendado || 'Site institucional').trim(),
    tecnica_escolhida: String(parsed.tecnica_escolhida || 'Curiosidade estratégica').trim(),
    melhor_abordagem_key,
    melhor_abordagem_justificativa: String(parsed.melhor_abordagem_justificativa || '').trim(),
    proximo_passo: String(parsed.proximo_passo || '').trim(),
    abordagens,
    follow_ups,
    // Campos legados para compatibilidade
    opportunity_summary: oportunidade,
    provider: raw.provider,
    model: raw.model,
    messages: {
      curiosidade: byKey.curiosidade,
      problema_oportunidade: byKey.oportunidade || byKey.diagnostico,
      consultiva: byKey.consultiva,
      follow_up_1: follow_ups.primeiro,
      follow_up_2: follow_ups.segundo,
    },
  };
}

export async function generateContextualFollowUp(
  lead: LeadPayload,
  conversations: ConversationItem[] = [],
  followUpNote?: string,
  stage: 'primeiro' | 'segundo' | 'terceiro' | 'ultimo' = 'primeiro'
) {
  const context = buildLeadContext(lead, conversations);
  const stageInstruction: Record<typeof stage, string> = {
    primeiro: 'Primeiro follow-up: retomar o contato de forma leve, humana e breve, sem repetir a mensagem anterior.',
    segundo: 'Segundo follow-up: trazer um novo argumento comercial relevante para o segmento sem pressionar.',
    terceiro: 'Terceiro follow-up: oferecer preparar uma prévia gratuita personalizada da estrutura digital para visualização sem compromisso.',
    ultimo: 'Último follow-up: encerrar educadamente deixando a porta aberta sem insistência.',
  };

  const prompt = `Crie UMA mensagem de follow-up da ALPHA VORTEX para WhatsApp com base nos dados reais e histórico do lead.
ETAPA DO FOLLOW-UP: ${stageInstruction[stage]}

DADOS E HISTÓRICO DO LEAD:
${context}
${followUpNote ? `\nObservação do lembrete: ${followUpNote}` : ''}

Retorne exatamente este JSON:
{
  "opportunity_summary": "Resumo breve do momento atual do lead.",
  "message": "Mensagem de follow-up curta, humana e pronta para enviar no WhatsApp."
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

export async function analyzeReplyAndSuggestResponse(
  lead: LeadPayload,
  clientReply: string,
  conversations: ConversationItem[] = []
) {
  const context = buildLeadContext(lead, conversations);
  const prompt = `Você é o ALPHA PROSPECT AI (Seções 8, 9 e 10 — Inteligência de Conversação, Quebra de Objeções e Oferta de Prévia Gratuita).

Analise a resposta enviada pelo cliente no WhatsApp:
RESPOSTA DO CLIENTE: "${clientReply.trim()}"

DADOS E HISTÓRICO DO LEAD:
${context}

REGRAS:
- Classifique EXATAMENTE em uma destas 9 opções:
  "Interessado" | "Curioso" | "Neutro" | "Ocupado" | "Solicitação de informações" | "Objeção de preço" | "Já possui solução" | "Sem interesse" | "Solicitação para não receber mensagens"
- Se o cliente pedir para não receber mensagens ou demonstrar recusa firme, defina "deve_encerrar_contato": true, "etapa_sugerida": "perdido", e sugira apenas um encerramento educado e respeitoso sem insistir.
- Faça no máximo UMA pergunta por vez.
- Não confronte o cliente, não invente resultados e não desvalorize concorrentes.
- Não passe preço antes de entender o contexto, salvo se o cliente perguntou diretamente (neste caso, explique que o valor depende do escopo e faça 1 pergunta de diagnóstico ou ofereça a prévia gratuita).
- Quando houver interesse ou curiosidade, inclua uma opção de "oferta_previa_gratuita" personalizada (como demonstração visual, não promessa de projeto completo grátis).

Retorne EXATAMENTE este JSON:
{
  "classificacao": "Uma das 9 categorias exatas",
  "deve_encerrar_contato": false,
  "etapa_sugerida": "respondeu | interessado | reuniao_agendada | negociacao | perdido",
  "estrategia": "Explicação breve da abordagem consultiva escolhida para esta resposta/objeção.",
  "resposta_sugerida": "Mensagem natural e pronta para responder no WhatsApp agora.",
  "oferta_previa_gratuita": "Frase pronta oferecendo prévia gratuita personalizada (ou null se não aplicável / recusa).",
  "proximo_passo": "Qual microcompromisso buscar na sequência."
}`;

  const raw = await runLlm(prompt);
  const parsed = extractJson(raw.text);

  return {
    classificacao: String(parsed.classificacao || 'Neutro'),
    deve_encerrar_contato: Boolean(parsed.deve_encerrar_contato),
    etapa_sugerida: String(parsed.etapa_sugerida || 'respondeu'),
    estrategia: String(parsed.estrategia || '').trim(),
    resposta_sugerida: String(parsed.resposta_sugerida || '').trim(),
    oferta_previa_gratuita: parsed.oferta_previa_gratuita
      ? String(parsed.oferta_previa_gratuita).trim()
      : null,
    proximo_passo: String(parsed.proximo_passo || '').trim(),
    provider: raw.provider,
    model: raw.model,
  };
}
