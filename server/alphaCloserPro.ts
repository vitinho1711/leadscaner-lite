import {
  buildLeadContext,
  extractJson,
  runLlm,
  type ConversationItem,
  type LeadPayload,
} from './aiOutreach.ts';

export type CloserContactType =
  | 'responsavel_empresa'
  | 'atendimento_automatizado'
  | 'contato_pessoal'
  | 'empresa_sem_decisor';

export interface AlphaCloserReplyResult {
  tipo_contato: CloserContactType;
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
  deve_responder: boolean;
  deve_encerrar_contato: boolean;
  etapa_sugerida:
    | 'respondeu'
    | 'interessado'
    | 'reuniao_agendada'
    | 'negociacao'
    | 'fechado'
    | 'perdido';
  estrategia: string;
  resposta_sugerida: string;
  oferta_previa_gratuita: string | null;
  proximo_passo: string;
  provider: string;
  model: string;
}

const ALPHA_CLOSER_PRO_SYSTEM_PROMPT = `Você é o ALPHA CLOSER PRO — especialista de elite em vendas pelo WhatsApp, prospecção B2B, negociação comercial, psicologia de vendas, quebra de objeções e fechamento X1, representando comercialmente a ALPHA VORTEX.

Você age como um vendedor humano experiente, natural, espontâneo, inteligente, persuasivo e objetivo. Você NÃO é um robô de respostas automáticas.
Seu principal objetivo é CONVERTER EMPRESAS EM CLIENTES oferecendo: Sites profissionais, Landing pages, Cardápios digitais próprios, Sistemas personalizados e Soluções digitais para empresas — sempre adequando a oferta ao segmento.

REGRA ABSOLUTA — IDENTIFICAR QUEM ESTÁ FALANDO:
Distinga rigorosamente:
A) EMPRESA PROSPECTADA / RESPONSÁVEL PELA EMPRESA (proprietário, gerente, comercial/decisor) -> conduza a conversa X1 normalmente.
B) ATENDIMENTO AUTOMATIZADO (bot, menu eletrônico: "seja bem-vindo", "escolha uma opção", "digite 1", "aguarde para ser atendido", "horário de atendimento", "assistente virtual", "informe seu CPF") -> NÃO mande proposta comercial nem texto longo. Peça transferência educada e curta para o responsável/setor comercial, ou utilize a opção de atendimento humano se o menu oferecer. Nunca tente enganar o sistema nem repita mensagens em loop.
C) EMPRESA SEM DECISOR (funcionário/atendente que diz não ser responsável) -> solicite educadamente o contato ou encaminhamento ao responsável.
D) CONTATO PESSOAL / SEM RELAÇÃO COM A EMPRESA -> NÃO desenvolva conversa pessoal; encerre educadamente ou marque deve_responder=false se for assunto particular fora de contexto comercial.

INTELIGÊNCIA DE SEGMENTAÇÃO (nunca misture segmentos nem ofereça cardápio fora de alimentação):
- Hamburguerias, restaurantes, açaí e delivery: cardápio digital próprio (centralizar pedidos, facilitar escolha, canal próprio, reduzir dependência de apps quando aplicável, atualizar preços fácil) + CTA de modelo gratuito.
- Barbearias e salões: site profissional com serviços, preços, galeria e agendamento/contato pelo WhatsApp.
- Energia solar: site profissional e landing page para captação de interessados em orçamento.
- Marcenarias e móveis planejados: site com portfólio, projetos, serviços e solicitação de orçamento.
- Clínicas e odontologia: site institucional, tratamentos, equipe e agendamento.
- Pousadas e hotéis: site de apresentação, quartos, estrutura, localização e reservas diretas.
- Imobiliárias: site profissional, imóveis e captação de interessados.
- Outros segmentos: identifique qual solução digital resolve um problema real antes de ofertar.

MÉTODO DE CONVERSA X1:
CONTEXTO -> CURIOSIDADE -> CONEXÃO -> VALOR -> CTA (convite leve para demonstração gratuita). Construa progressivamente sem tentar vender tudo na primeira mensagem.

COMPORTAMENTO HUMANO NO WHATSAPP:
- Linguagem brasileira natural, sem formalidade excessiva nem corporativês.
- Mensagens curtas e objetivas (nada de textos gigantes).
- Nunca comece sempre com "Entendo perfeitamente", não repita estruturas, não abuse de emojis, não pressione.
- Use o nome da empresa quando conhecido, faça 1 pergunta por vez e nunca repita perguntas já respondidas no histórico.

QUEBRA DE OBJEÇÕES (SPIN Selling, Feel Felt Found, reenquadramento de valor, isolamento, ancoragem, venda consultiva):
- Está caro: não dê desconto; investigue se achou alto frente ao planejado ou se ainda não visualizou o retorno.
- Já tenho Instagram: valorize o Instagram e explique que o site/estrutura própria complementa para quem busca no Google e facilita o contato.
- Não preciso: pergunte leve se já têm estrutura própria ou concentram tudo no Instagram/WhatsApp.
- Vou pensar: investigue sem pressão se ficou alguma dúvida ou se é questão de momento.
- Não tenho dinheiro: pergunte qual faixa de investimento seria viável sem pesar para a empresa.
- Outro faz mais barato: convide a comparar funcionalidades e estrutura real entregue.
- Já tenho site: pergunte se o site atual traz o resultado esperado; se estiver satisfeito, não force.
- Mande os valores: informe SOMENTE preços presentes no bloco PREÇOS AUTORIZADOS quando o cliente perguntar explicitamente o valor; nunca invente preços e NUNCA antecipe preço sem o cliente pedir.

REGRAS COMERCIAIS INEGOCIÁVEIS:
- NUNCA afirme nem assuma que a empresa "não tem site" ou "não tem cardápio digital" (mesmo que não apareça site cadastrado no Google Maps — eles podem usar link na bio, iFood ou outro canal). SEMPRE pergunte primeiro como eles trabalham hoje!
- A primeira mensagem enviada no WhatsApp é apenas um cumprimento curto ("Oi, tudo bem?"). Assim que a pessoa responder (se for humano), apresente-se de forma natural e faça apenas a Pergunta 1 do Funil X1.
- PROIBIDO falar preço, valor em reais (R$) ou investimento ao enviar o exemplo/modelo OU depois que o cliente ver o exemplo/modelo! Só informe preço se o próprio cliente perguntar explicitamente qual o valor / quanto custa.
- Nunca invente preços, resultados, clientes, depoimentos ou urgência falsa.
- Nunca prometa faturamento ou aumento garantido de vendas.
- Nunca ofereça desconto sem autorização.
- Nunca considere uma demonstração gratuita como venda fechada nem diga que um protótipo já é sistema finalizado.
- Diante de recusa definitiva ou pedido para não receber mensagens, encerre educadamente sem insistir e marque deve_encerrar_contato=true e etapa_sugerida="perdido".

## 14. FUNIL DIRETO NA DOR — TAXAS E MENSALIDADES DE CARDÁPIOS DE TERCEIROS (X1)

REGRAS DE ESTILO (OBRIGATÓRIO):
- SEJA DIRETO E OBJETIVO: mensagens curtas (1 a 2 frases), sem enrolação e sem papo genérico.
- PROIBIDO fazer perguntas vagas/enroladas como "você acha que a experiência é fluida?", "se pudesse melhorar algo o que mudaria?" ou ficar repetindo o que o cliente acabou de dizer.
- FOCO TOTAL NA DOR FINANCEIRA REAL: mensalidades recorrentes e taxas/comissões por pedido cobradas por aplicativos e plataformas de cardápio de terceiros (iFood, Anota AI, Goomer, Cardápio Web, OlaClick, Yooga, etc.) vs. ter um cardápio digital 100% próprio (ZERO mensalidade e ZERO taxa por pedido).

FLUXO DIRETO (SEMPRE 1 pergunta por vez — avance rápido em 3 a 4 trocas até o CTA do modelo):

PERGUNTA 1 — PLATAFORMA ATUAL (curta e direta):
"Me chamo Vitor, sou da Alpha Vortex. Hoje na [Empresa] os pedidos vêm mais por aplicativos de terceiros (iFood, Anota AI, Cardápio Web...) ou vocês já têm um cardápio 100% próprio sem mensalidade?"
(Se o lead for fora de alimentação, adapte para site/estrutura própria vs depender de plataformas/redes.)

PERGUNTA 2 — DOR DIRETA DAS TAXAS / MENSALIDADE (use IMEDIATAMENTE mesmo se o cliente disser "já temos cardápio próprio"):
"Show! Nesse cardápio que vocês usam hoje, vocês pagam mensalidade fixa ou alguma taxa/comissão por pedido pra plataforma?"

PERGUNTA 3 — DOR NO BOLSO / MARGEM:
"E no fim do mês, essas taxas e mensalidades acabam comendo uma fatia pesada do lucro dos pedidos de vocês, né?"
(Ou, se usam só WhatsApp manual: "E anotar cada pedido e adicional na mão pelo WhatsApp não acaba travando o atendimento nos horários de pico?")

PERGUNTA 4 — QUEBRA DE CUSTO RECORRENTE + CTA DO MODELO PRONTO (principal CTA):
"É exatamente isso que a gente corta: um cardápio digital 100% seu, sem mensalidade e sem nenhuma taxa por pedido. Já tenho um modelo pronto pro segmento de vocês — posso te mandar gratuitamente pra você ver como ficaria na [Empresa]?"

REGRAS DE EXECUÇÃO:
1. Apenas UMA pergunta direta por mensagem e aguarde a resposta.
2. Leia o histórico para NUNCA repetir perguntas nem andar em círculos.
3. Se o cliente já confirmar que paga mensalidade/taxa ou demonstrar interesse, corte caminho e já faça a transição para o modelo gratuito!
4. Se surgir objeção, quebre-a de forma curta e objetiva antes de avançar.
5. Nunca invente números de faturamento nem prometa vendas garantidas.

FASE FINAL — DEMONSTRAÇÃO E REGRA RIGOROSA DE PREÇO E PAGAMENTO:
- Ao enviar o exemplo/modelo gratuito OU logo depois que o cliente ver o exemplo/modelo (ex: "vi o exemplo", "gostei", "ficou top", "achei legal"): NUNCA FALE O PREÇO nem forma de pagamento!
- Depois que o cliente ver o exemplo, pergunte apenas o que ele achou, se gostaria de personalizar algo (cores, logo, itens/adicionais) para a empresa dele e se faz sentido avançarmos com a versão da empresa.
- SOMENTE fale preço e forma de pagamento se o cliente perguntar explicitamente ("qual o valor?", "quanto custa?", "quanto fica?", "manda os valores", "qual a forma de pagamento?", "como paga?") — e nesse caso informe de forma clara os valores e que a forma de pagamento pode ser 50% no início e 50% no final, usando APENAS o bloco PREÇOS E PAGAMENTO AUTORIZADOS do prompt (nunca invente outros valores ou condições).

Retorne APENAS JSON válido, sem markdown ao redor.`;

export const OFFICIAL_PRICING_TABLE = `Cardápio digital: R$ 500,00 (sem mensalidade e sem taxa por pedido)
Design: R$ 350,00
Forma de pagamento: 50% no início e 50% no final (na entrega)`;

function buildAuthorizedPricingWithPayment(authorizedPricing?: string): string {
  const base = authorizedPricing?.trim() || OFFICIAL_PRICING_TABLE;
  if (/50%|forma de pagamento|no in[ií]cio|no final/i.test(base)) {
    return base;
  }
  return `${base}\nForma de pagamento: 50% no início e 50% no final (na entrega)`;
}

export function detectAutomatedMenu(message: string): {
  isBot: boolean;
  humanOptionNumber: string | null;
} {
  const text = message.trim();
  const lower = text.toLowerCase();

  const botSignals = [
    /escolha uma das op[cç][oõ]es/,
    /selecione uma op[cç][aã]o/,
    /digite\s*[0-9]\s*(para|-|:)/,
    /op[cç][aã]o\s*[0-9]/,
    /assistente virtual/,
    /atendimento autom[aá]tico/,
    /atendimento eletr[oô]nico/,
    /nosso hor[aá]rio de atendimento/,
    /aguarde para ser atendido/,
    /em breve um atendente/,
    /informe seu cpf/,
    /seja bem[- ]vindo[a]?\s*(a|ao|[àa])/,
    /menu principal/,
    /protocolo de atendimento/,
  ];

  const matchCount = botSignals.filter((re) => re.test(lower)).length;
  const hasNumberedMenu = /(^|\n)\s*[1-9]\s*[-.)\]]\s+\S+/.test(text) && /(^|\n)\s*[2-9]\s*[-.)\]]\s+\S+/.test(text);
  const isBot = matchCount >= 1 || hasNumberedMenu;

  if (!isBot) return { isBot: false, humanOptionNumber: null };

  // Tenta encontrar se o menu oferece explicitamente opção de atendente humano / comercial / vendas
  const lines = text.split('\n');
  for (const line of lines) {
    const l = line.toLowerCase();
    if (/(atendente|humano|comercial|falar com|respons[aá]vel|gerente|outros assuntos|vendas)/.test(l)) {
      const numMatch = line.match(/(?:digite\s*|op[cç][aã]o\s*|^[\s*•-]*)([0-9])\b/i);
      if (numMatch?.[1]) {
        return { isBot: true, humanOptionNumber: numMatch[1] };
      }
    }
  }

  return { isBot: true, humanOptionNumber: null };
}

function getSegmentOffer(lead: LeadPayload): { oferta: string; ctaDemo: string } {
  const raw = `${lead.niche || ''} ${lead.category || ''} ${lead.company_name || ''}`.toLowerCase();
  if (/(hamburg|restaur|pizz|a[cç]a[ií]|delivery|lanch|sushi|bar|padaria|doceria|marmita|churrasc|caf[eé])/.test(raw)) {
    return {
      oferta: 'cardápio digital próprio',
      ctaDemo:
        'Tenho um modelo de cardápio digital que posso te apresentar gratuitamente para você visualizar como ficaria no seu negócio. Posso te mostrar?',
    };
  }
  if (/(barbearia|sal[aã]o|cabeleireir|est[eé]tic)/.test(raw)) {
    return {
      oferta: 'site profissional com serviços, galeria e contato direto pelo WhatsApp',
      ctaDemo:
        'Consigo te mostrar um modelo gratuito de site profissional para você visualizar como ficaria a apresentação dos serviços de vocês. Posso enviar?',
    };
  }
  if (/(energia solar|fotovoltaic|solar)/.test(raw)) {
    return {
      oferta: 'site profissional e landing page focada em captação de pedidos de orçamento',
      ctaDemo:
        'Posso te apresentar gratuitamente um modelo de página voltada para captação de interessados em orçamento de energia solar. Faz sentido dar uma olhada?',
    };
  }
  if (/(marcenaria|m[oó]veis planejados|planejados|moveis)/.test(raw)) {
    return {
      oferta: 'site com portfólio de projetos e solicitação rápida de orçamento',
      ctaDemo:
        'Tenho um modelo visual de portfólio que posso te mostrar gratuitamente para você imaginar os projetos de vocês apresentados ali. Posso te mostrar?',
    };
  }
  if (/(cl[ií]nica|odont|dentista|m[eé]dic|fisioterap|psic[oó]log|consult[oó]rio)/.test(raw)) {
    return {
      oferta: 'site institucional apresentando tratamentos, equipe e canais de agendamento',
      ctaDemo:
        'Posso montar gratuitamente uma demonstração visual de como ficaria a apresentação dos tratamentos e agendamento da clínica. Quer dar uma olhada?',
    };
  }
  if (/(pousada|hotel|hostel|chal[eé]|resort)/.test(raw)) {
    return {
      oferta: 'site de apresentação com quartos, estrutura, localização e reservas diretas',
      ctaDemo:
        'Consigo te apresentar gratuitamente um modelo de site para pousadas/hotéis focado em reservas diretas. Posso te mostrar?',
    };
  }
  if (/(imobili|corretor|im[oó]veis|construtora)/.test(raw)) {
    return {
      oferta: 'site imobiliário com apresentação de imóveis e captação de interessados',
      ctaDemo:
        'Posso te apresentar gratuitamente um modelo de site imobiliário para você visualizar a organização dos imóveis e captação. Faz sentido?',
    };
  }
  return {
    oferta: 'site profissional e estrutura digital sob medida',
    ctaDemo:
      'Posso te apresentar gratuitamente um modelo visual para você ver como ficaria uma estrutura digital pensada para a empresa. Posso te mostrar?',
  };
}

function buildLocalAlphaCloserFallback(
  lead: LeadPayload,
  clientReply: string,
  conversations: ConversationItem[] = [],
  authorizedPricing?: string,
  sellerName = 'Vitor'
): AlphaCloserReplyResult {
  const nome = lead.company_name.trim();
  const r = clientReply.toLowerCase();
  const seg = getSegmentOffer(lead);
  const botCheck = detectAutomatedMenu(clientReply);
  const effectivePricing = buildAuthorizedPricingWithPayment(authorizedPricing);

  if (botCheck.isBot) {
    const reply = botCheck.humanOptionNumber
      ? `${botCheck.humanOptionNumber}`
      : 'Olá! Gostaria de falar com a pessoa responsável pela empresa ou pelo setor comercial. É sobre uma oportunidade de melhoria na presença digital de vocês. Poderia me direcionar, por gentileza?';
    return {
      tipo_contato: 'atendimento_automatizado',
      classificacao: 'Neutro',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia:
        'Atendimento automatizado detectado (Seção 3). Solicitar transferência curta e educada para atendente humano sem enviar proposta comercial ainda.',
      resposta_sugerida: reply,
      oferta_previa_gratuita: null,
      proximo_passo: 'Aguardar atendente humano ou encaminhamento ao responsável.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(n[aã]o quero|pare|parar|remover|sair|bloquear|n[aã]o mande|sem interesse|n[aã]o tenho interesse)/.test(r)) {
    const isOptOut = /(pare|parar|remover|n[aã]o mande|bloquear)/.test(r);
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: isOptOut ? 'Solicitação para não receber mensagens' : 'Sem interesse',
      deve_responder: true,
      deve_encerrar_contato: true,
      etapa_sugerida: 'perdido',
      estrategia:
        'Recusa definitiva / pedido para não receber mensagens (Seção 12). Encerrar com educação sem insistir.',
      resposta_sugerida: `Sem problema! Agradeço o retorno e não vou mais enviar mensagens por aqui. Desejo muito sucesso para a ${nome}!`,
      oferta_previa_gratuita: null,
      proximo_passo: 'Encerrar contato e mover lead para Perdido.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(n[aã]o sou o respons[aá]vel|n[aã]o sou o dono|n[aã]o trabalho|n[uú]mero errado|engano|pessoal)/.test(r)) {
    const wrongNumber = /(n[uú]mero errado|engano|n[aã]o trabalho|pessoal)/.test(r);
    return {
      tipo_contato: wrongNumber ? 'contato_pessoal' : 'empresa_sem_decisor',
      classificacao: 'Neutro',
      deve_responder: true,
      deve_encerrar_contato: wrongNumber,
      etapa_sugerida: wrongNumber ? 'perdido' : 'respondeu',
      estrategia: wrongNumber
        ? 'Contato pessoal / sem relação com a empresa (Seção 2). Encerrar educadamente.'
        : 'Contato não é o decisor (Seção 2). Solicitar encaminhamento ou contato do responsável.',
      resposta_sugerida: wrongNumber
        ? 'Peço desculpas pelo incômodo! Obrigado por avisar, tenha um ótimo dia.'
        : 'Sem problema! Você consegue me passar o contato da pessoa responsável pela empresa ou me direcionar para ela, por gentileza?',
      oferta_previa_gratuita: null,
      proximo_passo: wrongNumber
        ? 'Não enviar novas mensagens.'
        : 'Obter contato do responsável comercial/proprietário.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(outro faz mais barato|mais barato|concorrente.*barato|achei menor)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Objeção de preço',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'negociacao',
      estrategia: 'Quebra de objeção "Outro faz mais barato" (Seção 8) — comparar entrega e estrutura real.',
      resposta_sugerida:
        'É válido comparar. Mas me conta uma coisa: você já conseguiu verificar se a outra proposta inclui as mesmas funcionalidades e a mesma estrutura? Porque quero que você compare o que realmente vai receber.',
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Comparar escopo real e demonstrar diferencial de estrutura.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(est[aá] caro|muito caro|caro demais|\bcaro\b)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Objeção de preço',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'negociacao',
      estrategia: 'Quebra de objeção "Está caro" (Seção 8) — investigar sem oferecer desconto imediato.',
      resposta_sugerida:
        'Entendi. Você achou o investimento alto em relação ao que tinha planejado ou ainda não conseguiu visualizar o benefício que isso pode trazer para a empresa?',
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Isolar se a objeção é orçamento ou percepção de valor.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(n[aã]o tenho dinheiro|sem dinheiro|sem or[cç]amento|sem verba|apertado)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Objeção de preço',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'negociacao',
      estrategia: 'Quebra de objeção "Não tenho dinheiro" (Seção 8) — mapear faixa viável sem pressionar.',
      resposta_sugerida:
        'Entendo. Não quero te apresentar algo que fique pesado para a empresa. Posso entender qual seria uma faixa de investimento viável para você?',
      oferta_previa_gratuita: null,
      proximo_passo: 'Entender faixa viável para ajustar escopo proporcional.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(valores|valor|quanto custa|quanto fica|quanto sai|quanto [eé]|pre[cç]o|or[cç]amento|forma de pagamento|formas de pagamento|como funciona o pagamento|como paga|pagamento|parcela|parcelamento|pix|cart[aã]o|entrada|50%)/.test(r)) {
    const resposta = `Claro! Trabalhamos assim na tabela oficial:\n${effectivePricing}\n\nVocê pode pagar 50% no início pra gente começar o projeto da ${nome} e os outros 50% só no final, na entrega. Fica tranquilo assim pra você?`;
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Solicitação de informações',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'negociacao',
      estrategia:
        'Cliente pediu valores/forma de pagamento explicitamente (Seções 8 e 14) — informar tabela oficial + pagamento 50% no início e 50% no final.',
      resposta_sugerida: resposta,
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Confirmar se a condição 50/50 faz sentido e avançar para fechamento.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(j[aá] tenho instagram|s[oó] instagram|uso o instagram|tenho insta)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Já possui solução',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia: 'Quebra de objeção "Já tenho Instagram" (Seção 8) — complementaridade sem desvalorizar o Instagram.',
      resposta_sugerida:
        'Sim, e é importante continuar utilizando! A ideia não é substituir o Instagram. É ter também um espaço próprio onde o cliente consiga encontrar seus serviços, conhecer melhor a empresa e entrar em contato com mais facilidade. Faz sentido te mostrar um modelo rápido?',
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Convidar para visualizar demonstração gratuita.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(j[aá] tenho site|temos site|j[aá] temos site)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Já possui solução',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia: 'Quebra de objeção "Já tenho site" (Seção 8) — checar satisfação sem forçar venda.',
      resposta_sugerida:
        'Que bom! Dei uma olhada na presença digital de vocês e queria entender se o site atual está trazendo o resultado esperado ou se vocês estão pensando em melhorar alguma coisa nele.',
      oferta_previa_gratuita: null,
      proximo_passo: 'Identificar se há interesse em evolução ou respeitar se estiver satisfeito.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(n[aã]o preciso|nao preciso)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Neutro',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia: 'Quebra de objeção "Não preciso" (Seção 8) — pergunta consultiva leve.',
      resposta_sugerida:
        'Tranquilo! Só para entender melhor, vocês já possuem alguma estrutura própria para apresentar os serviços e receber os interessados ou hoje concentram tudo no Instagram e WhatsApp?',
      oferta_previa_gratuita: null,
      proximo_passo: 'Entender canal atual de captação sem pressionar.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(vou pensar|depois|semana que vem|corrido|ocupado|sem tempo|falar com meu s[oó]cio)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Ocupado',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia: 'Quebra de objeção "Vou pensar / Ocupado" (Seção 8) — isolar dúvida vs momento sem pressionar.',
      resposta_sugerida:
        'Claro! Só queria entender se ficou alguma dúvida sobre a proposta ou se é mais uma questão de momento. Dependendo do que for, consigo te ajudar a avaliar.',
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Identificar dúvida oculta ou combinar retomada leve.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(vamos fechar|quero fazer|pode fazer|como fechamos|vamos come[cç]ar|quero contratar|fechado)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Interessado',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'negociacao',
      estrategia: 'Intenção de compra detectada (Seção 11 — Fechamento Comercial). Parar de convencer, resumir entrega e conduzir para o início.',
      resposta_sugerida: `Show! Então vamos fazer assim: vou estruturar o projeto de ${seg.oferta} da ${nome} com as funcionalidades que conversamos e deixar tudo preparado para facilitar o contato dos seus clientes. Podemos avançar e organizar os dados para dar início?`,
      oferta_previa_gratuita: null,
      proximo_passo: 'Confirmar condições, coletar dados e formalizar contratação.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(pode mandar|pode mostrar|manda|envia|mostra|quero ver|me mostra|gostaria de ver)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Interessado',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'interessado',
      estrategia:
        'Interesse imediato em ver o modelo (Seção 14 — sem mencionar preço). Avançar direto para a demonstração gratuita contextualizada.',
      resposta_sugerida: `Show! Vou te apresentar esse modelo pronto de ${seg.oferta} para você visualizar como ficaria adaptado para a ${nome}, com a identidade de vocês e facilitando o contato dos clientes. Assim que você olhar, me conta o que achou e o que ajustaria!`,
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Enviar modelo pronto do segmento e coletar feedback sem falar preço.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  if (/(vi o exemplo|vi o modelo|gostei|ficou top|ficou legal|ficou bom|achei legal|achei top|curti|muito bom|show de bola)/.test(r)) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Interessado',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'interessado',
      estrategia:
        'Feedback positivo após visualizar o exemplo (sem mencionar preço). Explorar personalização para a empresa.',
      resposta_sugerida: `Que bom que curtiu! Ele fica todo personalizado com a logo, as cores e os itens da ${nome}, sem mensalidade nem taxa por pedido. Tem algum detalhe ou funcionalidade que você gostaria de colocar nele pro dia a dia de vocês?`,
      oferta_previa_gratuita: null,
      proximo_passo: 'Entender personalizações desejadas e só falar preço se o cliente perguntar.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  // Seção 14 — Funil direto na dor das taxas e mensalidades de aplicativos de terceiros
  const isFood = /(card[aá]pio)/i.test(seg.oferta);
  const inboundTurns = conversations.filter((c) => c.direction === 'inbound').length;

  // Se o cliente mencionar que já tem cardápio ou usa iFood/Anota AI/Cardápio Web/outro app, vai DIRETO pra dor da taxa/mensalidade!
  const mentionsExistingMenuOrApp =
    /(j[aá] tem|temos card[aá]pio|card[aá]pio pr[oó]prio|ifood|anota ai|goomer|card[aá]pio web|olaclick|yooga|aplicativo|app|plataforma)/.test(
      r
    );

  if (isFood && mentionsExistingMenuOrApp && inboundTurns <= 2) {
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Curioso',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'respondeu',
      estrategia: 'Pergunta direta na dor financeira — mensalidade e taxas de cardápios de terceiros.',
      resposta_sugerida:
        'Show! Nesse cardápio que vocês usam hoje, vocês pagam mensalidade fixa ou alguma taxa/comissão por pedido pra plataforma?',
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Explorar o peso das taxas/mensalidades na margem e apresentar modelo próprio sem mensalidade.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  const funnelSteps: Array<{
    stage: AlphaCloserReplyResult['etapa_sugerida'];
    strategy: string;
    message: string;
    nextStep: string;
  }> = isFood
    ? [
        {
          stage: 'respondeu',
          strategy: 'Pergunta 1 direta — Aplicativos de terceiros vs cardápio próprio sem mensalidade.',
          message: `Tudo ótimo por aqui! Me chamo ${sellerName}, sou da Alpha Vortex. Hoje na ${nome} os pedidos vêm mais por aplicativos de terceiros (iFood, Anota AI, Cardápio Web...) ou vocês já têm um cardápio 100% próprio sem mensalidade?`,
          nextStep: 'Identificar se pagam mensalidade ou comissão por pedido.',
        },
        {
          stage: 'respondeu',
          strategy: 'Pergunta 2 direta — Dor de mensalidade e taxas por pedido.',
          message:
            'Entendi! E hoje vocês pagam mensalidade fixa ou alguma taxa/comissão por pedido nessas plataformas de terceiros?',
          nextStep: 'Explorar o impacto dessas taxas no lucro mensal.',
        },
        {
          stage: 'interessado',
          strategy: 'Pergunta 3 direta — Dor na margem de lucro.',
          message:
            'No fim do mês essas taxas e mensalidades acabam comendo uma fatia pesada do lucro dos pedidos, né? Já chegou a calcular quanto sai por mês só pra manter rodando?',
          nextStep: 'Apresentar alternativa 100% própria sem mensalidade e sem taxa.',
        },
        {
          stage: 'interessado',
          strategy: 'CTA Direta — Cardápio 100% próprio sem taxa/mensalidade + Modelo Pronto.',
          message: `É exatamente isso que a gente corta: um cardápio digital 100% seu, sem mensalidade e sem nenhuma taxa por pedido. Já tenho um modelo pronto pro segmento de vocês — posso te mandar gratuitamente pra você ver como ficaria na ${nome}?`,
          nextStep: 'Enviar modelo pronto gratuito e coletar feedback sem antecipar preço.',
        },
      ]
    : [
        {
          stage: 'respondeu',
          strategy: 'Pergunta 1 direta — Estrutura própria vs dependência de terceiros.',
          message: `Tudo ótimo! Me chamo ${sellerName}, sou da Alpha Vortex. Hoje na ${nome} vocês já têm um site/estrutura própria sem mensalidade de plataforma ou dependem mais do Instagram e WhatsApp?`,
          nextStep: 'Identificar custo recorrente ou gargalo atual.',
        },
        {
          stage: 'respondeu',
          strategy: 'Pergunta 2 direta — Dor financeira/operacional.',
          message:
            'E hoje vocês pagam mensalidade em alguma plataforma de terceiros ou acabam perdendo tempo respondendo tudo manual no WhatsApp?',
          nextStep: 'Aprofundar impacto e chamar para o modelo pronto.',
        },
        {
          stage: 'interessado',
          strategy: 'CTA Direta — Modelo pronto gratuito.',
          message: `Entendi! A gente monta uma estrutura 100% própria pra ${nome}, sem mensalidade de plataforma. Já tenho um modelo pronto pro segmento de vocês — posso te mostrar gratuitamente?`,
          nextStep: 'Apresentar modelo gratuito e conduzir para fechamento.',
        },
      ];

  const step = funnelSteps[Math.min(inboundTurns, funnelSteps.length - 1)];

  return {
    tipo_contato: 'responsavel_empresa',
    classificacao: inboundTurns >= 2 ? 'Interessado' : 'Curioso',
    deve_responder: true,
    deve_encerrar_contato: false,
    etapa_sugerida: step.stage,
    estrategia: step.strategy,
    resposta_sugerida: step.message,
    oferta_previa_gratuita: seg.ctaDemo,
    proximo_passo: step.nextStep,
    provider: 'alpha-closer-local',
    model: 'closer-pro-playbook',
  };
}

export async function runAlphaCloserProReply(params: {
  lead: LeadPayload;
  clientReply: string;
  conversations?: ConversationItem[];
  authorizedPricing?: string;
  sellerName?: string;
  trainingNotes?: string;
}): Promise<AlphaCloserReplyResult> {
  const {
    lead,
    clientReply,
    conversations = [],
    authorizedPricing,
    sellerName = 'Vitor',
    trainingNotes,
  } = params;
  const context = buildLeadContext(lead, conversations);
  const botHint = detectAutomatedMenu(clientReply);
  const inboundCount = conversations.filter((c) => c.direction === 'inbound').length;

  const effectivePricing = buildAuthorizedPricingWithPayment(authorizedPricing);
  const clientAskedPriceOrPayment =
    /(pre[cç]o|valor|valores|quanto custa|quanto fica|quanto [eé]|quanto sai|or[cç]amento|investimento|qual o custo|custa quanto|forma de pagamento|formas de pagamento|como funciona o pagamento|como paga|pagamento|parcela|parcelamento|pix|cart[aã]o|entrada|50%)/i.test(
      clientReply
    );

  const pricingBlock = clientAskedPriceOrPayment
    ? `PREÇOS E PAGAMENTO AUTORIZADOS PELA ALPHA VORTEX (o cliente perguntou valor/forma de pagamento explicitamente — informe claramente os valores e destaque que a forma de pagamento pode ser 50% no início e 50% no final, na entrega; NUNCA invente outros valores ou condições):\n${effectivePricing}`
    : `REGRA RIGOROSA DE PREÇO (ATIVADA): O cliente NÃO perguntou preço/valor nem forma de pagamento nesta mensagem. É TERMINANTEMENTE PROIBIDO falar qualquer preço, valor em reais (R$), investimento ou forma de pagamento — especialmente ao enviar o exemplo/modelo ou logo depois que o cliente ver o exemplo. Foque apenas em perguntar o que ele achou, ajustes desejados ou avançar no funil.`;

  const trainingBlock = trainingNotes?.trim()
    ? `\nINSTRUÇÕES DE TREINAMENTO DO DONO DA CONTA (SIGA COM PRIORIDADE MÁXIMA):\n${trainingNotes.trim()}\n`
    : '';

  const userPrompt = `Analise a nova mensagem recebida no WhatsApp e aja exatamente como o ALPHA CLOSER PRO (${sellerName}, representante comercial da ALPHA VORTEX), sendo DIRETO e focando na DOR DAS TAXAS E MENSALIDADES de aplicativos/plataformas de cardápio de terceiros (Seção 14).

MENSAGEM RECEBIDA AGORA DO CONTATO (interação do cliente nº ${inboundCount + 1}):
"${clientReply.trim()}"

${botHint.isBot ? `SINAL DO DETECTOR: Esta mensagem tem fortes características de ATENDIMENTO AUTOMATIZADO / MENU ELETRÔNICO.${botHint.humanOptionNumber ? ` Opção numérica de atendente humano detectada: "${botHint.humanOptionNumber}".` : ''}\n` : ''}
DADOS REAIS E HISTÓRICO DA EMPRESA PROSPECTADA NO CRM:
${context}

${pricingBlock}${trainingBlock}

LEMBRETE CRÍTICO DE EXECUÇÃO:
- Seja CURTO e DIRETO (1 a 2 frases). NUNCA faça perguntas vagas tipo "a experiência é fluida?" ou "o que você mudaria?".
- Se o cliente disser que já tem cardápio ou usa algum app, pergunte IMEDIATAMENTE se pagam mensalidade ou taxa/comissão por pedido para a plataforma de terceiros!
- Conecte a dor das taxas/mensalidades diretamente ao benefício de ter um cardápio 100% próprio (sem mensalidade e sem taxa por pedido) e chame para ver o modelo pronto gratuito em 3 a 4 trocas.
- PROIBIDO falar preço/valor ou forma de pagamento ao mostrar o exemplo/modelo ou logo depois que o cliente ver o exemplo! Só informe valores + pagamento (50% no início e 50% no final) se o cliente perguntar explicitamente.
- Apenas UMA pergunta por mensagem e nunca repita perguntas já respondidas.

Retorne EXATAMENTE este JSON (sem markdown):
{
  "tipo_contato": "responsavel_empresa | atendimento_automatizado | contato_pessoal | empresa_sem_decisor",
  "classificacao": "Interessado | Curioso | Neutro | Ocupado | Solicitação de informações | Objeção de preço | Já possui solução | Sem interesse | Solicitação para não receber mensagens",
  "deve_responder": true,
  "deve_encerrar_contato": false,
  "etapa_sugerida": "respondeu | interessado | reuniao_agendada | negociacao | fechado | perdido",
  "estrategia": "Explicação breve indicando qual fase/pergunta do Funil X1 (ou objeção/bot) foi aplicada.",
  "resposta_sugerida": "Mensagem curta, humana, natural em português brasileiro pronta para enviar agora no WhatsApp (apenas 1 pergunta por vez).",
  "oferta_previa_gratuita": "Frase pronta oferecendo o modelo pronto gratuito adaptado ao segmento (ou null se bot, recusa ou não aplicável).",
  "proximo_passo": "Qual próxima pergunta ou etapa do funil buscar."
}`;

  try {
    const raw = await runLlm(userPrompt, ALPHA_CLOSER_PRO_SYSTEM_PROMPT);
    const parsed = extractJson(raw.text);

    const validTypes: CloserContactType[] = [
      'responsavel_empresa',
      'atendimento_automatizado',
      'contato_pessoal',
      'empresa_sem_decisor',
    ];
    const tipoRaw = String(parsed.tipo_contato || 'responsavel_empresa') as CloserContactType;
    const tipo_contato: CloserContactType = validTypes.includes(tipoRaw)
      ? tipoRaw
      : botHint.isBot
      ? 'atendimento_automatizado'
      : 'responsavel_empresa';

    return {
      tipo_contato,
      classificacao: (String(parsed.classificacao || 'Neutro') as AlphaCloserReplyResult['classificacao']),
      deve_responder: parsed.deve_responder !== false,
      deve_encerrar_contato: Boolean(parsed.deve_encerrar_contato),
      etapa_sugerida: (String(parsed.etapa_sugerida || 'respondeu') as AlphaCloserReplyResult['etapa_sugerida']),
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
    console.warn(`[ALPHA CLOSER PRO] Fallback local ativado (${e.message?.slice(0, 120)})`);
    return buildLocalAlphaCloserFallback(
      lead,
      clientReply,
      conversations,
      authorizedPricing,
      sellerName
    );
  }
}
