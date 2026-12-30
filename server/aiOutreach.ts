export interface LeadPayload {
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

export interface ConversationItem {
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
3. Separe FATOS OBSERVADOS de HIPÓTESES COMERCIAIS — nunca invente problemas, faturamento, número de clientes ou informações inexistentes. NUNCA afirme ou assuma que a empresa "não tem site" ou "não tem cardápio digital" (mesmo que não conste no Google); sempre PERGUNTE primeiro se já possuem estrutura própria ou como trabalham hoje.
4. Nunca finja conhecer o empresário nem minta sobre resultados/clientes.
5. Nunca tente vender quatro serviços simultaneamente — escolha o serviço mais relevante para o segmento/realidade do lead.
6. NUNCA envie links/URLs ou mencione vídeos na primeira mensagem.
7. NUNCA comece oferecendo preço (exceto quando o cliente perguntar diretamente numa resposta).
8. Quando fizer sentido, ofereça preparar uma prévia gratuita personalizada (como ferramenta de demonstração visual, não promessa de trabalho completo gratuito).
9. Cada uma das 5 abordagens deve ter estrutura e argumento realmente diferentes (não apenas sinônimos).
10. Avalie cada abordagem de 0 a 100 pontos (Personalização 20, Relevância 20, Naturalidade 15, Curiosidade 15, Clareza 10, Potencial de resposta 10, CTA 10). Se alguma abordagem ficar abaixo de 75 pontos, REESCREVA-A internamente até atingir 75+ pontos antes de devolvê-la.
11. Nunca insista após recusa ou pedido para não receber mensagens.

Retorne APENAS JSON válido, sem markdown ao redor.`;

export function buildLeadContext(lead: LeadPayload, conversations: ConversationItem[] = []): string {
  const lines = [
    `Empresa: ${lead.company_name}`,
    lead.contact_name ? `Responsável: ${lead.contact_name}` : null,
    lead.niche ? `Nicho/Segmento: ${lead.niche}` : null,
    lead.category ? `Categoria Google Maps: ${lead.category}` : null,
    lead.city || lead.state ? `Localização: ${[lead.city, lead.state].filter(Boolean).join(' - ')}` : null,
    lead.address ? `Endereço: ${lead.address}` : null,
    `Site no Google: ${lead.has_website && lead.website ? `Sim (${lead.website})` : 'Sem link listado no Google (NÃO presuma que não têm site ou cardápio — pergunte primeiro)'}`,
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
    for (const item of conversations.slice(0, 12)) {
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

export function extractJson(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('IA retornou formato inválido (não JSON).');
  }
}

async function callOpenAI(
  apiKey: string,
  model: string,
  userPrompt: string,
  systemPrompt = ALPHA_VORTEX_SYSTEM_PROMPT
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
        { role: 'system', content: systemPrompt },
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

const GEMINI_FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
];

// Evita repetir modelos que acabaram de retornar 429 (cota diária esgotada) durante um lote de disparos
const modelCooldownUntil = new Map<string, number>();

function isQuotaOrTransientError(status: number, message = ''): boolean {
  if ([404, 408, 429, 500, 502, 503, 504].includes(status)) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable')
  );
}

async function callGeminiSingle(
  apiKey: string,
  model: string,
  userPrompt: string,
  systemPrompt = ALPHA_VORTEX_SYSTEM_PROMPT
): Promise<{ ok: boolean; status: number; text?: string; errorMessage?: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const isGemma = model.toLowerCase().startsWith('gemma');
  const payload = isGemma
    ? {
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
          },
        ],
        generationConfig: {
          temperature: 0.75,
        },
      }
    : {
        systemInstruction: {
          parts: [{ text: systemPrompt }],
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
      };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(14_000),
      body: JSON.stringify(payload),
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
  } catch (err) {
    return {
      ok: false,
      status: 504,
      errorMessage: err instanceof Error ? err.message : 'Tempo limite excedido ao chamar Gemini.',
    };
  }
}

async function callGemini(
  apiKey: string,
  model: string,
  userPrompt: string,
  systemPrompt = ALPHA_VORTEX_SYSTEM_PROMPT
): Promise<{ text: string; provider: string; model: string }> {
  const candidates = Array.from(new Set([model, ...GEMINI_FALLBACK_MODELS]));
  const now = Date.now();
  let lastError = 'Falha ao consultar Gemini API.';
  let lastStatus = 502;

  for (const candidate of candidates) {
    const cooldownUntil = modelCooldownUntil.get(candidate) || 0;
    if (cooldownUntil > now) {
      continue;
    }

    const result = await callGeminiSingle(apiKey, candidate, userPrompt, systemPrompt);
    if (result.ok && result.text) {
      modelCooldownUntil.delete(candidate);
      return { text: result.text, provider: 'gemini', model: candidate };
    }

    lastError = result.errorMessage || lastError;
    lastStatus = result.status;

    if (result.status === 429) {
      // Cota esgotada neste modelo: pula automaticamente por 15 minutos
      modelCooldownUntil.set(candidate, now + 15 * 60 * 1000);
    } else if (result.status === 404) {
      modelCooldownUntil.set(candidate, now + 60 * 60 * 1000);
    } else if (result.status === 503 || result.status === 504) {
      modelCooldownUntil.set(candidate, now + 2 * 60 * 1000);
    }

    if (!isQuotaOrTransientError(result.status, result.errorMessage)) {
      break;
    }
  }

  throw Object.assign(new Error(lastError), {
    status: lastStatus,
    isQuotaOrTransient: isQuotaOrTransientError(lastStatus, lastError),
  });
}

export async function runLlm(
  userPrompt: string,
  systemPrompt = ALPHA_VORTEX_SYSTEM_PROMPT
): Promise<{ text: string; provider: string; model: string }> {
  const preferred = (process.env.AI_PROVIDER || '').toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiModel = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3-flash-preview';

  if (!openaiKey && !geminiKey) {
    throw Object.assign(
      new Error(
        'Nenhuma chave de API de Inteligência Artificial configurada. Adicione OPENAI_API_KEY ou GEMINI_API_KEY em Configurações.'
      ),
      { code: 'MISSING_API_KEY' }
    );
  }

  const order: Array<'gemini' | 'openai'> =
    preferred === 'openai'
      ? ['openai', 'gemini']
      : preferred === 'gemini'
      ? ['gemini', 'openai']
      : openaiKey
      ? ['openai', 'gemini']
      : ['gemini', 'openai'];

  let lastErr: unknown;
  for (const prov of order) {
    if (prov === 'gemini' && geminiKey) {
      try {
        return await callGemini(geminiKey, geminiModel, userPrompt, systemPrompt);
      } catch (err) {
        lastErr = err;
      }
    } else if (prov === 'openai' && openaiKey) {
      try {
        return await callOpenAI(openaiKey, openaiModel, userPrompt, systemPrompt);
      } catch (err) {
        lastErr = err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Falha ao consultar provedor de IA.');
}

interface SegmentPlaybook {
  segmento: string;
  servico: string;
  dorPrincipal: string;
  beneficioPratico: string;
  exemploPrev: string;
}

function detectSegmentPlaybook(lead: LeadPayload): SegmentPlaybook {
  const raw = `${lead.niche || ''} ${lead.category || ''} ${lead.company_name || ''}`.toLowerCase();

  if (
    /(restaurante|lanchonete|pizzaria|hamburgueria|bar|cafe|cafeteria|padaria|acai|açaí|sushi|churrasc|doceria|marmita|confeitaria|sorveteria)/.test(
      raw
    )
  ) {
    return {
      segmento: 'Restaurantes e Alimentação',
      servico: 'Cardápio digital + Site institucional',
      dorPrincipal: 'clientes pesquisando no Google sem encontrar um cardápio direto para ver os itens e pedir sem depender de aplicativos com comissão',
      beneficioPratico: 'organizar o cardápio online com botão direto para o WhatsApp e facilitar pedidos recorrentes',
      exemploPrev: 'uma prévia gratuita de como ficaria o cardápio digital e a página da empresa no celular',
    };
  }

  if (/(imobili|corretor|imoveis|imóveis|construtora|incorporadora|loteamento)/.test(raw)) {
    return {
      segmento: 'Imobiliárias e Corretores',
      servico: 'Site imobiliário + Captação automatizada',
      dorPrincipal: 'clientes buscando imóveis na região sem encontrar um catálogo organizado para filtrar opções antes de chamar no WhatsApp',
      beneficioPratico: 'apresentar os imóveis de forma profissional no Google e receber contatos já qualificados no WhatsApp',
      exemploPrev: 'uma prévia gratuita de um site imobiliário moderno com a marca da empresa',
    };
  }

  if (
    /(clinica|clínica|odont|dentista|medic|médic|estetic|estétic|fisioterap|psicolog|veterinar|pet|laborat|oftalmo|dermato|nutric|consultorio|consultório|salao|salão|barbearia)/.test(
      raw
    )
  ) {
    return {
      segmento: 'Clínicas, Saúde e Estética',
      servico: 'Site institucional / Landing page + Agendamento',
      dorPrincipal: 'pacientes pesquisando no Google Maps e ficando sem uma página própria com especialidades, diferenciais e agendamento rápido',
      beneficioPratico: 'passar mais credibilidade logo na pesquisa do Google e facilitar o agendamento direto pelo WhatsApp',
      exemploPrev: 'uma prévia gratuita de uma página profissional com especialidades e botão de agendamento',
    };
  }

  if (
    /(loja|comercio|comércio|boutique|moda|calcado|calçado|otica|ótica|papelaria|supermercado|mercado|farmacia|farmácia|autope|moveis|móveis|eletronic|eletrônic|joalheria|perfumaria|materiais)/.test(
      raw
    )
  ) {
    return {
      segmento: 'Lojas e Comércios Locais',
      servico: 'Site comercial + Catálogo digital',
      dorPrincipal: 'clientes encontrando a loja no mapa mas sem uma vitrine online para conferir produtos e pedir orçamento rápido',
      beneficioPratico: 'mostrar os produtos de forma organizada 24h no Google e direcionar orçamentos direto para o WhatsApp',
      exemploPrev: 'uma prévia gratuita de como ficaria a vitrine/catálogo digital da loja',
    };
  }

  return {
    segmento: lead.niche || lead.category || 'Prestadores de Serviços e Negócios Locais',
    servico: 'Site institucional / Landing page de captação',
    dorPrincipal: 'clientes pesquisando o serviço no Google e não encontrando um site próprio para conhecer o trabalho e pedir orçamento na hora',
    beneficioPratico: 'transformar buscas locais no Google em contatos qualificados chegando direto no WhatsApp',
    exemploPrev: 'uma prévia gratuita de como ficaria uma página profissional pensada para a empresa',
  };
}

function hashLeadSeed(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

function buildLocalFallbackOutreach(lead: LeadPayload, reason: string) {
  const pb = detectSegmentPlaybook(lead);
  const nome = lead.company_name.trim();
  const saudacao = lead.contact_name?.trim()
    ? `Olá, ${lead.contact_name.trim()}! Tudo bem?`
    : 'Olá, tudo bem?';
  const local = lead.city ? ` em ${lead.city}` : '';
  const ratingText =
    lead.google_rating != null && (lead.google_reviews_count ?? 0) > 0
      ? ` Vi que a ${nome} tem ${lead.google_rating} estrelas (${lead.google_reviews_count} avaliações) no Google`
      : ` Encontrei a ${nome}${local} pesquisando no Google`;
  const siteFact = !lead.has_website
    ? ' e notei que vocês ainda não têm um site próprio cadastrado por lá.'
    : ' e gostei bastante da presença de vocês na região.';

  const seed = hashLeadSeed(`${nome}|${lead.city || ''}|${lead.phone || ''}`);
  const intros = [
    `${saudacao}${ratingText}${siteFact}`,
    `${saudacao} Estava pesquisando empresas do segmento${local}, encontrei a ${nome}${siteFact}`,
    `${saudacao} Vi a ${nome}${local} no Google${siteFact}`,
  ];
  const intro = intros[seed % intros.length];

  const msgCuriosidade = `${intro} Hoje quem busca vocês no Google consegue ver os serviços e chamar direto, ou o atendimento acaba concentrado só no WhatsApp? Se fizer sentido, posso montar ${pb.exemploPrev} sem compromisso só para você ver na prática.`;
  const msgDiagnostico = `${saudacao}${ratingText}${siteFact} Como vocês estão captando novos clientes pela internet hoje — mais por indicação ou pelas buscas no Google? Pergunto porque trabalhamos com ${pb.servico.toLowerCase()} voltado para ${pb.segmento.toLowerCase()}.`;
  const msgOportunidade = `${saudacao} Pesquisei a ${nome}${local} no Google${siteFact} Como já existe procura na região, ter uma estrutura focada em ${pb.servico.toLowerCase()} ajuda a ${pb.beneficioPratico}. Posso te mostrar ${pb.exemploPrev}?`;
  const msgBeneficio = `${saudacao}${ratingText}${siteFact} Na ALPHA VORTEX ajudamos negócios de ${pb.segmento.toLowerCase()} a ${pb.beneficioPratico}. Se quiser dar uma olhada sem compromisso, monto ${pb.exemploPrev} — o que acha?`;
  const msgConsultiva = `${saudacao} Tudo certo por aí na ${nome}? Vi o perfil de vocês no Google${local}${siteFact} Você já chegou a pensar em estruturar ${pb.servico.toLowerCase()} para facilitar o contato dos clientes, ou isso não está nos planos agora?`;

  const keysOrder: AlphaApproachKey[] = [
    'curiosidade',
    'diagnostico',
    'oportunidade',
    'beneficio',
    'consultiva',
  ];
  const textos: Record<AlphaApproachKey, string> = {
    curiosidade: stripUrlsFromOpening(msgCuriosidade),
    diagnostico: stripUrlsFromOpening(msgDiagnostico),
    oportunidade: stripUrlsFromOpening(msgOportunidade),
    beneficio: stripUrlsFromOpening(msgBeneficio),
    consultiva: stripUrlsFromOpening(msgConsultiva),
  };

  const abordagens = keysOrder.map((key, idx) => {
    const mensagem = textos[key];
    const bonus = idx === seed % keysOrder.length ? 3 : 0;
    const pontuacao = {
      personalizacao: 17 + (lead.city ? 1 : 0) + (lead.google_rating ? 1 : 0),
      relevancia: 18,
      naturalidade: 13 + (bonus ? 1 : 0),
      curiosidade: 13,
      clareza: 9,
      potencial_resposta: 8 + (bonus ? 1 : 0),
      cta: 9,
      total: 0,
    };
    pontuacao.total =
      pontuacao.personalizacao +
      pontuacao.relevancia +
      pontuacao.naturalidade +
      pontuacao.curiosidade +
      pontuacao.clareza +
      pontuacao.potencial_resposta +
      pontuacao.cta;
    return {
      key,
      titulo: DEFAULT_TITLES[key],
      mensagem,
      palavras: countWords(mensagem),
      revisada: false,
      pontuacao,
    };
  });

  const bestKey = keysOrder[seed % 3]; // Alterna entre curiosidade, diagnostico e oportunidade para evitar repetição em lotes
  const follow_ups = {
    primeiro: `${saudacao} Passando só para saber se você chegou a ver minha mensagem sobre a presença digital da ${nome}. Faz sentido conversarmos rapidinho essa semana?`,
    segundo: `Oi! Lembrei da ${nome} porque empresas de ${pb.segmento.toLowerCase()}${local} costumam converter bem mais contatos quando o cliente encontra ${pb.servico.toLowerCase()} direto no Google. Vocês já estão usando algo parecido hoje?`,
    terceiro: `Olá! Sem querer tomar seu tempo: se você topasse, eu preparo ${pb.exemploPrev} para a ${nome} sem custo nem compromisso, só para você visualizar se faz sentido para o negócio. Posso montar?`,
    ultimo: `Olá! Como não tive retorno, imagino que o momento esteja corrido por aí na ${nome}. Vou encerrar por aqui para não incomodar, mas se um dia quiser ver uma prévia de ${pb.servico.toLowerCase()}, é só me chamar. Sucesso!`,
  };

  const oportunidade = !lead.has_website
    ? `A ${nome} está listada no Google${local} sem site oficial cadastrado — oportunidade clara para ${pb.servico.toLowerCase()} voltado a ${pb.beneficioPratico}.`
    : `Oportunidade de fortalecer a conversão digital da ${nome}${local} com ${pb.servico.toLowerCase()}.`;

  return {
    empresa: nome,
    segmento: pb.segmento,
    analise: `Fatos observados: ${nome}${local}${lead.google_rating != null ? ` (${lead.google_rating}★ / ${lead.google_reviews_count ?? 0} avaliações)` : ''}, ${lead.has_website ? 'possui site cadastrado' : 'sem site cadastrado no perfil'}. Hipótese comercial: ${pb.dorPrincipal}. (Gerado pelo motor local ALPHA VORTEX porque a cota gratuita da IA externa atingiu o limite: ${reason.slice(0, 120)})`,
    oportunidade_identificada: oportunidade,
    servico_recomendado: pb.servico,
    tecnica_escolhida: 'Curiosidade estratégica + Prévia gratuita personalizada',
    melhor_abordagem_key: bestKey,
    melhor_abordagem_justificativa: `Usa fatos reais observados da ${nome}${local} com pergunta leve de microcompromisso e oferta de prévia gratuita sem pressão.`,
    proximo_passo: 'Aguardar resposta sobre como atendem/captam hoje e enviar a prévia visual gratuita se demonstrarem interesse.',
    abordagens,
    follow_ups,
    opportunity_summary: oportunidade,
    provider: 'alpha-vortex-local',
    model: 'playbook-sem-cota',
    messages: {
      curiosidade: textos.curiosidade,
      problema_oportunidade: textos.oportunidade,
      consultiva: textos.consultiva,
      follow_up_1: follow_ups.primeiro,
      follow_up_2: follow_ups.segundo,
    },
  };
}

function buildLocalFallbackFollowUp(
  lead: LeadPayload,
  stage: 'primeiro' | 'segundo' | 'terceiro' | 'ultimo'
) {
  const full = buildLocalFallbackOutreach(lead, 'cota gratuita da IA atingida');
  return {
    opportunity_summary: full.oportunidade_identificada,
    provider: 'alpha-vortex-local',
    model: 'playbook-sem-cota',
    message: full.follow_ups[stage],
  };
}

function buildLocalFallbackReply(lead: LeadPayload, clientReply: string) {
  const pb = detectSegmentPlaybook(lead);
  const nome = lead.company_name.trim();
  const r = clientReply.toLowerCase();

  if (/(nao quero|não quero|pare|parar|remover|sair|bloquear|nao mande|não mande|sem interesse)/.test(r)) {
    const isOptOut = /(pare|parar|remover|nao mande|não mande|bloquear)/.test(r);
    return {
      classificacao: isOptOut ? 'Solicitação para não receber mensagens' : 'Sem interesse',
      deve_encerrar_contato: true,
      etapa_sugerida: 'perdido',
      estrategia: 'Respeitar imediatamente a decisão do cliente e encerrar de forma profissional sem insistir.',
      resposta_sugerida: `Perfeito, agradeço o retorno! Não vou mais enviar mensagens por aqui. Desejo muito sucesso para a ${nome}!`,
      oferta_previa_gratuita: null,
      proximo_passo: 'Marcar lead como perdido e não realizar novos disparos.',
      provider: 'alpha-vortex-local',
      model: 'playbook-sem-cota',
    };
  }

  if (/(preco|preço|valor|quanto custa|orçamento|orcamento|caro|dinheiro|investimento)/.test(r)) {
    return {
      classificacao: 'Objeção de preço',
      deve_encerrar_contato: false,
      etapa_sugerida: 'negociacao',
      estrategia: 'Contextualizar que o investimento varia conforme o escopo e reduzir o risco oferecendo uma prévia gratuita antes de falar em fechamento.',
      resposta_sugerida: `O valor varia bastante conforme o que a ${nome} realmente precisa — não gosto de passar um número solto sem entender o objetivo de vocês. Hoje a prioridade seria mais atrair novos clientes pelo Google ou organizar melhor os pedidos/atendimentos?`,
      oferta_previa_gratuita: `Se preferir, eu posso montar ${pb.exemploPrev} sem custo nenhum para você visualizar a qualidade antes de falarmos de valores. Faz sentido?`,
      proximo_passo: 'Entender a prioridade do cliente e liberar a prévia gratuita.',
      provider: 'alpha-vortex-local',
      model: 'playbook-sem-cota',
    };
  }

  if (/(ja tenho|já tenho|ja temos|já temos|tenho site|tenho agencia|tenho agência|sobrinho|fazendo)/.test(r)) {
    return {
      classificacao: 'Já possui solução',
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia: 'Valorizar a estrutura atual sem criticar e abrir curiosidade sobre conversão e geração de contatos.',
      resposta_sugerida: `Que ótimo que vocês já têm isso estruturado na ${nome}! Hoje essa estrutura atual já está trazendo contatos novos direto no WhatsApp toda semana, ou fica mais como cartão de visitas?`,
      oferta_previa_gratuita: `Se quiser, posso te enviar sem compromisso uma ideia rápida de otimização visual focada em conversão para comparar com o modelo atual.`,
      proximo_passo: 'Identificar se há gargalo de conversão ou oportunidade de melhoria.',
      provider: 'alpha-vortex-local',
      model: 'playbook-sem-cota',
    };
  }

  if (/(agora nao|agora não|sem tempo|corrido|depois|outra hora|semana que vem|mes que vem|mês que vem)/.test(r)) {
    return {
      classificacao: 'Ocupado',
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia: 'Respeitar a rotina corrida e propor um microcompromisso de baixíssimo esforço.',
      resposta_sugerida: `Imagino a correria aí na ${nome}, tranquilo! Para não tomar seu tempo agora, prefere que eu te retorne em alguns dias ou que eu já deixe pronta ${pb.exemploPrev} para você olhar só quando tiver 1 minuto livre?`,
      oferta_previa_gratuita: `Posso deixar ${pb.exemploPrev} pronta e te enviar aqui mesmo no WhatsApp para você ver no seu tempo, sem precisar de reunião agora.`,
      proximo_passo: 'Agendar follow-up na data combinada ou enviar a prévia assíncrona.',
      provider: 'alpha-vortex-local',
      model: 'playbook-sem-cota',
    };
  }

  return {
    classificacao: /(sim|quero|pode|manda|envia|mostra|como funciona|interess|legal|top)/.test(r)
      ? 'Interessado'
      : 'Curioso',
    deve_encerrar_contato: false,
    etapa_sugerida: 'interessado',
    estrategia: 'Aprofundar a conversa com 1 pergunta consultiva e oferecer a prévia gratuita personalizada como demonstração de valor.',
    resposta_sugerida: `Show! A ideia para a ${nome} é criar ${pb.servico.toLowerCase()} pensado para ${pb.beneficioPratico}. Antes de eu montar uma ideia bem alinhada, qual serviço ou produto de vocês você mais gostaria de destacar hoje?`,
    oferta_previa_gratuita: `Com isso eu já monto ${pb.exemploPrev} sem compromisso e te mando aqui no WhatsApp para você avaliar. Pode ser?`,
    proximo_passo: 'Coletar foco principal da empresa e entregar a prévia gratuita.',
    provider: 'alpha-vortex-local',
    model: 'playbook-sem-cota',
  };
}

function renderTemplateTokens(template: string, lead: LeadPayload): string {
  const nome = lead.company_name.trim();
  const cidade = lead.city?.trim() || 'sua região';
  const nicho = (lead.niche || lead.category || 'seu segmento').trim();
  const contato = lead.contact_name?.trim() || '';
  const nota =
    lead.google_rating != null
      ? `${lead.google_rating} estrelas${lead.google_reviews_count ? ` (${lead.google_reviews_count} avaliações)` : ''}`
      : 'boa presença no Google';

  return template
    .replace(/\{\s*empresa\s*\}|\[\s*empresa\s*\]/gi, nome)
    .replace(/\{\s*cidade\s*\}|\[\s*cidade\s*\]/gi, cidade)
    .replace(/\{\s*(nicho|segmento)\s*\}|\[\s*(nicho|segmento)\s*\]/gi, nicho)
    .replace(/\{\s*(contato|nome)\s*\}|\[\s*(contato|nome)\s*\]/gi, contato)
    .replace(/\{\s*nota\s*\}|\[\s*nota\s*\]/gi, nota)
    .replace(/\s+([,!.?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function applyNaturalSynonymVariant(text: string, variantIdx: number): string {
  const greetingRe = /^(ol[aá]|oi|opa|e\s*a[ií]|bom\s*dia|boa\s*tarde|boa\s*noite)([,!.\s]*(tudo\s*(bem|certo|joia|ótimo|otimo)\??)?)?/i;
  const greetings = [
    'Olá, tudo bem?',
    'Oi, tudo certo por aí?',
    'Opa, tudo bem?',
    'Olá! Tudo joia?',
    'Oi! Como vai?',
  ];

  let out = text.trim();
  if (variantIdx > 0 && greetingRe.test(out)) {
    out = out.replace(greetingRe, greetings[variantIdx % greetings.length] + ' ');
  } else if (variantIdx === 2 && !greetingRe.test(out)) {
    out = `Opa, tudo bem? ${out}`;
  } else if (variantIdx === 4 && !greetingRe.test(out)) {
    out = `Oi, tudo certo? ${out}`;
  }

  const swaps: Array<Array<[RegExp, string]>> = [
    [],
    [
      [/\bnotei que\b/gi, 'reparei que'],
      [/\bposso\b/gi, 'consigo'],
      [/\bsem compromisso\b/gi, 'sem custo nem compromisso'],
      [/\bainda não têm\b/gi, 'ainda não possuem'],
      [/\bainda não tem\b/gi, 'ainda não possui'],
    ],
    [
      [/\bencontrei\b/gi, 'vi'],
      [/\btrabalho\b/gi, 'atuo'],
      [/\bmontar\b/gi, 'preparar'],
      [/\bfaz sentido\b/gi, 'acha que vale a pena'],
    ],
    [
      [/\bvi a\b/gi, 'achei a'],
      [/\bvi o\b/gi, 'achei o'],
      [/\bnotei que\b/gi, 'percebi que'],
      [/\bte mostrar\b/gi, 'te enviar'],
      [/\bprévia gratuita\b/gi, 'demonstração gratuita'],
    ],
    [
      [/\bainda não têm\b/gi, 'ainda não contam com'],
      [/\bainda não tem\b/gi, 'ainda não conta com'],
      [/\bposso montar\b/gi, 'se você topar, eu preparo'],
      [/\bo que acha\b/gi, 'pode ser'],
    ],
  ];

  for (const [pattern, replacement] of swaps[variantIdx % swaps.length]) {
    out = out.replace(pattern, (match) => {
      const startsUpper = match.charAt(0) === match.charAt(0).toUpperCase() && match.charAt(0) !== match.charAt(0).toLowerCase();
      return startsUpper ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
    });
  }

  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

function buildCustomTemplateFallbackOutreach(
  lead: LeadPayload,
  messageTemplate: string,
  reason: string
) {
  const pb = detectSegmentPlaybook(lead);
  const nome = lead.company_name.trim();
  const local = lead.city ? ` em ${lead.city}` : '';
  const rendered = renderTemplateTokens(messageTemplate, lead);
  const hasCompanyMention = rendered.toLowerCase().includes(nome.toLowerCase());
  const templateHasUrl = /https?:\/\/|www\./i.test(messageTemplate);

  const ensureCompany = (text: string, idx: number): string => {
    const base = templateHasUrl ? text : stripUrlsFromOpening(text);
    if (hasCompanyMention) return base;
    const bridges = [
      `Vi a ${nome}${local} no Google — ${base.charAt(0).toLowerCase()}${base.slice(1)}`,
      `Sobre a ${nome}${local}: ${base}`,
      `${base} (falo pensando especificamente na ${nome}${local})`,
      `Olá! Estava olhando a ${nome}${local}. ${base}`,
      `${base} — vi o perfil da ${nome}${local} agora há pouco.`,
    ];
    return bridges[idx % bridges.length];
  };

  const keysOrder: AlphaApproachKey[] = [
    'curiosidade',
    'diagnostico',
    'oportunidade',
    'beneficio',
    'consultiva',
  ];

  const customTitles: Record<AlphaApproachKey, string> = {
    curiosidade: 'VARIAÇÃO 1 — Fiel ao seu modelo',
    diagnostico: 'VARIAÇÃO 2 — Natural e fluida',
    oportunidade: 'VARIAÇÃO 3 — Tom direto',
    beneficio: 'VARIAÇÃO 4 — Foco em valor',
    consultiva: 'VARIAÇÃO 5 — Conversacional leve',
  };

  const seed = hashLeadSeed(`${nome}|${lead.city || ''}|${lead.phone || ''}|${messageTemplate.slice(0, 40)}`);
  const textos: Record<AlphaApproachKey, string> = {
    curiosidade: ensureCompany(applyNaturalSynonymVariant(rendered, 0), 0),
    diagnostico: ensureCompany(applyNaturalSynonymVariant(rendered, 1), 1),
    oportunidade: ensureCompany(applyNaturalSynonymVariant(rendered, 2), 2),
    beneficio: ensureCompany(applyNaturalSynonymVariant(rendered, 3), 3),
    consultiva: ensureCompany(applyNaturalSynonymVariant(rendered, 4), 4),
  };

  const bestKey = keysOrder[seed % keysOrder.length];

  const abordagens = keysOrder.map((key) => {
    const mensagem = textos[key];
    const isBest = key === bestKey;
    const pontuacao = {
      personalizacao: 18 + (lead.city ? 1 : 0),
      relevancia: 18,
      naturalidade: 14,
      curiosidade: 13 + (isBest ? 1 : 0),
      clareza: 9,
      potencial_resposta: 9,
      cta: 9,
      total: 0,
    };
    pontuacao.total =
      pontuacao.personalizacao +
      pontuacao.relevancia +
      pontuacao.naturalidade +
      pontuacao.curiosidade +
      pontuacao.clareza +
      pontuacao.potencial_resposta +
      pontuacao.cta;

    return {
      key,
      titulo: customTitles[key],
      mensagem,
      palavras: countWords(mensagem),
      revisada: false,
      pontuacao,
    };
  });

  const follow_ups = {
    primeiro: `Oi! Passando só para ver se você conseguiu ler a mensagem que mandei sobre a ${nome}. Faz sentido falarmos rapidinho?`,
    segundo: `Olá! Lembrei da ${nome}${local} — se ainda fizer sentido testar aquela ideia que comentei, me dá um toque que eu preparo rapidinho.`,
    terceiro: `Oi! Sem querer tomar seu tempo: posso deixar pronta ${pb.exemploPrev} para a ${nome} sem compromisso, só para você dar uma olhada?`,
    ultimo: `Olá! Imagino que a rotina na ${nome} esteja corrida. Vou encerrar por aqui para não incomodar, mas se um dia quiser retomar é só chamar. Sucesso!`,
  };

  const oportunidade = `Variações geradas automaticamente a partir do seu estilo de mensagem personalizado para ${nome}${local}.`;

  return {
    empresa: nome,
    segmento: pb.segmento,
    analise: `Modo Estilo Personalizado ativo: 5 variações naturais criadas a partir do seu modelo base para ${nome}${local} (alternando aberturas e expressões para evitar repetição no WhatsApp). Fallback local acionado: ${reason.slice(0, 100)}`,
    oportunidade_identificada: oportunidade,
    servico_recomendado: pb.servico,
    tecnica_escolhida: 'Variação automática do modelo do usuário',
    melhor_abordagem_key: bestKey,
    melhor_abordagem_justificativa:
      'Preserva 100% o estilo, o tom e a proposta da sua mensagem modelo com fraseado único para este lead.',
    proximo_passo: 'Aguardar resposta do lead e conduzir para a demonstração/reunião.',
    abordagens,
    follow_ups,
    opportunity_summary: oportunidade,
    provider: 'alpha-vortex-local',
    model: 'variacao-modelo-usuario',
    messages: {
      curiosidade: textos.curiosidade,
      problema_oportunidade: textos.oportunidade,
      consultiva: textos.consultiva,
      follow_up_1: follow_ups.primeiro,
      follow_up_2: follow_ups.segundo,
    },
  };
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

const CUSTOM_TEMPLATE_TITLES: Record<AlphaApproachKey, string> = {
  curiosidade: 'VARIAÇÃO 1 — Fiel ao seu modelo',
  diagnostico: 'VARIAÇÃO 2 — Abertura alternativa',
  oportunidade: 'VARIAÇÃO 3 — Tom mais direto',
  beneficio: 'VARIAÇÃO 4 — Foco no benefício',
  consultiva: 'VARIAÇÃO 5 — Conversacional leve',
};

export async function generateFullOutreach(
  lead: LeadPayload,
  conversations: ConversationItem[] = [],
  customContext?: string,
  messageTemplate?: string
) {
  const context = buildLeadContext(lead, conversations);
  const trimmedTemplate = messageTemplate?.trim() || '';
  const templateHasUrl = /https?:\/\/|www\./i.test(trimmedTemplate);

  const templateInstruction = trimmedTemplate
    ? `
⚠️ MODO MODELO DE MENSAGEM PERSONALIZADO (PRIORIDADE MÁXIMA):
O usuário definiu o seguinte MODELO / ESTILO DE MENSAGEM BASE:
"""
${trimmedTemplate}
"""

REGRAS OBRIGATÓRIAS PARA ESTE MODO:
1. TODAS as 5 abordagens no JSON DEVEM ser 5 VARIAÇÕES NATURAIS, AUTÊNTICAS E DISTINTAS ENTRE SI baseadas EXATAMENTE no estilo, tom de voz, estrutura, oferta e chamada para ação desse modelo base do usuário.
2. Personalize cada variação com os dados reais do lead (substituindo {empresa}, {cidade}, {nicho}, {contato}, {nota} se presentes, ou inserindo organicamente o nome da empresa/cidade/nicho mesmo se não houver chaves).
3. Varie saudações, conectivos, ordem das ideias e formulação da pergunta final entre as 5 variações para que cada disparo no WhatsApp pareça escrito à mão (evitando texto repetido/spam), SEM perder a ideia, o estilo e o comprimento aproximado do modelo do usuário.
4. Use estes títulos: "VARIAÇÃO 1 — Fiel ao seu modelo", "VARIAÇÃO 2 — Abertura alternativa", "VARIAÇÃO 3 — Tom mais direto", "VARIAÇÃO 4 — Foco no benefício", "VARIAÇÃO 5 — Conversacional leve".
5. ${templateHasUrl ? 'Mantenha o link/URL presente no modelo do usuário caso faça sentido.' : 'Não adicione links/URLs que não estejam no modelo do usuário.'}
6. Os 4 follow-ups também devem continuar a conversa mantendo o mesmo tom e estilo do modelo do usuário.
`
    : '';

  const prompt = `Execute o protocolo completo do ALPHA PROSPECT AI (ALPHA VORTEX) para a empresa abaixo.

DADOS REAIS DISPONÍVEIS DO LEAD:
${context}
${customContext ? `\nInstrução adicional do vendedor: ${customContext}` : ''}${templateInstruction}

Retorne EXATAMENTE este JSON (sem markdown):
{
  "empresa": "Nome real da empresa",
  "segmento": "Segmento identificado",
  "analise": "Resumo objetivo da pesquisa separando fatos observados de hipóteses comerciais (sem inventar dados).",
  "oportunidade_identificada": "Oportunidade comercial específica baseada nos fatos observados ou hipótese comercial clara.",
  "servico_recomendado": "Serviço principal da ALPHA VORTEX mais aderente (ex: Site institucional, Cardápio digital, Landing page + agendamento, CRM ou Automação).",
  "tecnica_escolhida": "Nome da técnica escolhida (ou 'Variação do estilo do usuário' se houver modelo base) + justificativa breve.",
  "melhor_abordagem_key": "curiosidade | diagnostico | oportunidade | beneficio | consultiva",
  "melhor_abordagem_justificativa": "Justificativa objetiva de por que esta é a melhor abordagem para iniciar conversa no WhatsApp.",
  "proximo_passo": "Qual resposta ou ação comercial deve ser buscada após o envio.",
  "abordagens": [
    {
      "key": "curiosidade",
      "titulo": "${trimmedTemplate ? CUSTOM_TEMPLATE_TITLES.curiosidade : DEFAULT_TITLES.curiosidade}",
      "mensagem": "Mensagem pronta, natural em português brasileiro.",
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
      "titulo": "${trimmedTemplate ? CUSTOM_TEMPLATE_TITLES.diagnostico : DEFAULT_TITLES.diagnostico}",
      "mensagem": "Segunda variação com abertura e construção diferentes.",
      "revisada": false,
      "pontuacao": { "personalizacao": 17, "relevancia": 18, "naturalidade": 13, "curiosidade": 13, "clareza": 9, "potencial_resposta": 8, "cta": 9 }
    },
    {
      "key": "oportunidade",
      "titulo": "${trimmedTemplate ? CUSTOM_TEMPLATE_TITLES.oportunidade : DEFAULT_TITLES.oportunidade}",
      "mensagem": "Terceira variação com ritmo diferente e bem natural.",
      "revisada": false,
      "pontuacao": { "personalizacao": 18, "relevancia": 18, "naturalidade": 13, "curiosidade": 13, "clareza": 9, "potencial_resposta": 9, "cta": 8 }
    },
    {
      "key": "beneficio",
      "titulo": "${trimmedTemplate ? CUSTOM_TEMPLATE_TITLES.beneficio : DEFAULT_TITLES.beneficio}",
      "mensagem": "Quarta variação destacando o ganho prático.",
      "revisada": false,
      "pontuacao": { "personalizacao": 17, "relevancia": 17, "naturalidade": 13, "curiosidade": 12, "clareza": 9, "potencial_resposta": 8, "cta": 9 }
    },
    {
      "key": "consultiva",
      "titulo": "${trimmedTemplate ? CUSTOM_TEMPLATE_TITLES.consultiva : DEFAULT_TITLES.consultiva}",
      "mensagem": "Quinta variação com tom consultivo e leve.",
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

  let raw: { text: string; provider: string; model: string };
  let parsed: Record<string, unknown>;
  try {
    raw = await runLlm(prompt);
    parsed = extractJson(raw.text);
  } catch (err) {
    const e = err as Error & { code?: string };
    if (e.code === 'MISSING_API_KEY') throw err;
    console.warn(`[AI Outreach] Fallback local ativado (${e.message?.slice(0, 140)})`);
    if (trimmedTemplate) {
      return buildCustomTemplateFallbackOutreach(
        lead,
        trimmedTemplate,
        e.message || 'cota da IA indisponível'
      );
    }
    return buildLocalFallbackOutreach(lead, e.message || 'cota da IA indisponível');
  }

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

  const titlesMap = trimmedTemplate ? CUSTOM_TEMPLATE_TITLES : DEFAULT_TITLES;

  const abordagens = keysOrder.map((key) => {
    const found = rawApproaches.find((item) => String(item.key || '').toLowerCase() === key) || {};
    const rawMsg = String(found.mensagem || '').trim();
    const mensagem = templateHasUrl ? rawMsg : stripUrlsFromOpening(rawMsg);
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
      titulo: String(found.titulo || titlesMap[key]),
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

  try {
    const raw = await runLlm(prompt);
    const parsed = extractJson(raw.text);

    return {
      opportunity_summary: String(parsed.opportunity_summary || '').trim(),
      provider: raw.provider,
      model: raw.model,
      message: String(parsed.message || '').trim(),
    };
  } catch (err) {
    const e = err as Error & { code?: string };
    if (e.code === 'MISSING_API_KEY') throw err;
    console.warn(`[AI FollowUp] Fallback local ativado (${e.message?.slice(0, 140)})`);
    return buildLocalFallbackFollowUp(lead, stage);
  }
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

  try {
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
  } catch (err) {
    const e = err as Error & { code?: string };
    if (e.code === 'MISSING_API_KEY') throw err;
    console.warn(`[AI Reply] Fallback local ativado (${e.message?.slice(0, 140)})`);
    return buildLocalFallbackReply(lead, clientReply);
  }
}
