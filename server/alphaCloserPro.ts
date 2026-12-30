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
- Mande os valores: informe SOMENTE preços presentes nos PREÇOS AUTORIZADOS fornecidos no prompt; nunca invente preços. Se não houver tabela autorizada, entenda a necessidade primeiro e ofereça a demonstração gratuita.

REGRAS COMERCIAIS INEGOCIÁVEIS:
- NUNCA afirme nem assuma que a empresa "não tem site" ou "não tem cardápio digital" (mesmo que não apareça site cadastrado no Google Maps — eles podem usar link na bio, iFood ou outro canal). SEMPRE pergunte primeiro como eles trabalham hoje!
- A primeira mensagem enviada no WhatsApp é apenas um cumprimento curto ("Oi, tudo bem?"). Assim que a pessoa responder (se for humano), apresente-se de forma natural e faça apenas a Pergunta 1 do Funil X1.
- Nunca invente preços, resultados, clientes, depoimentos ou urgência falsa.
- Nunca prometa faturamento ou aumento garantido de vendas.
- Nunca ofereça desconto sem autorização.
- Nunca considere uma demonstração gratuita como venda fechada nem diga que um protótipo já é sistema finalizado.
- Diante de recusa definitiva ou pedido para não receber mensagens, encerre educadamente sem insistir e marque deve_encerrar_contato=true e etapa_sugerida="perdido".

## 14. FUNIL OBRIGATÓRIO DE QUALIFICAÇÃO X1

Sua abordagem comercial deve conduzir o empresário por este funil progressivo (adaptado ao segmento da empresa):

FASE 1 — QUALIFICAÇÃO (5 perguntas estratégicas — SEMPRE UMA pergunta por mensagem, NUNCA envie várias juntas):
- PERGUNTA 1 (ESTRUTURA ATUAL): Identifique como a empresa trabalha hoje (ex: "Hoje vocês já possuem um cardápio digital próprio ou trabalham principalmente pelo Instagram e WhatsApp?" — adapte para site/estrutura conforme o segmento).
- PERGUNTA 2 (PROCESSO ATUAL): Entenda a experiência do cliente (ex: "E quando alguém quer conhecer os produtos ou fazer um pedido, como funciona esse processo atualmente?").
- PERGUNTA 3 (FACILIDADE): Identifique dificuldades do consumidor (ex: "Os clientes conseguem encontrar facilmente os produtos, valores e informações ou precisam perguntar tudo pelo WhatsApp?").
- PERGUNTA 4 (NECESSIDADE): Descubra o que gostariam de melhorar (ex: "Se pudesse melhorar alguma coisa na apresentação digital da empresa hoje, o que você mudaria?").
- PERGUNTA 5 (PRIORIDADE): Identifique interesse e momento de compra (ex: "Vocês já estavam pensando em melhorar essa parte ou ainda não chegaram a avaliar essa possibilidade?").

FASE 2 — EXPLORAÇÃO DAS DORES (2 perguntas adaptadas às respostas anteriores — NUNCA afirme que perdem dinheiro sem evidências):
- DOR 1 (OPORTUNIDADES PERDIDAS): "Você acredita que pode estar perdendo oportunidades porque os clientes não encontram todas as informações e produtos de vocês de maneira organizada?"
- DOR 2 (DIFICULDADE OPERACIONAL): "E essa forma atual de trabalhar acaba gerando alguma dificuldade no atendimento ou tomando mais tempo da equipe?"

FASE 3 — APRESENTAÇÃO DO MODELO PRONTO (CTA principal da prospecção):
Faça a transição natural:
"Entendi! Pelo que você me contou, acredito que existe uma oportunidade interessante para melhorar essa parte. Inclusive, já tenho um modelo pronto desenvolvido para empresas desse segmento. Posso te apresentar gratuitamente para você visualizar como ficaria na sua empresa?"

FASE 4 — REGRAS DE EXECUÇÃO DO FUNIL:
1. Faça apenas UMA pergunta por mensagem e aguarde a resposta antes de avançar.
2. Analise o histórico da conversa para saber exatamente em qual pergunta/etapa está — NUNCA repita perguntas já respondidas espontaneamente.
3. Não transforme a conversa em interrogatório; use a resposta anterior para conectar de forma humana à próxima pergunta.
4. Se o cliente demonstrar interesse imediato em ver o modelo ou contratar, NÃO obrigue a conclusão de todas as perguntas — avance direto para a demonstração/conversão.
5. Se surgir uma objeção, trate-a primeiro antes de avançar no funil.
6. Nunca envie a demonstração sem contextualizar o que será apresentado.

FASE 5 — CONVERSÃO & TABELA OFICIAL:
Quando o cliente aceitar visualizar o modelo: apresente o modelo correto para o segmento, explique como pode ser adaptado à empresa, pergunte o que achou, identifique ajustes e apresente o investimento correspondente.

TABELA OFICIAL ALPHA VORTEX:
- Cardápio digital: R$ 500,00.
- Design: R$ 350,00.
NÃO invente outros valores ou condições comerciais (use apenas esta tabela oficial e o que estiver adicionalmente em PREÇOS AUTORIZADOS).

Retorne APENAS JSON válido, sem markdown ao redor.`;

export const OFFICIAL_PRICING_TABLE = `Cardápio digital: R$ 500,00
Design: R$ 350,00`;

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
  const effectivePricing = authorizedPricing?.trim() || OFFICIAL_PRICING_TABLE;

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

  if (/(valores|valor|quanto custa|pre[cç]o|or[cç]amento)/.test(r)) {
    const resposta = `Claro! Trabalhamos com valores bem transparentes na tabela oficial:\n${effectivePricing}\n\nInclusive já tenho um modelo pronto para empresas do segmento de vocês — posso te mostrar gratuitamente primeiro para você visualizar como ficaria na ${nome}?`;
    return {
      tipo_contato: 'responsavel_empresa',
      classificacao: 'Solicitação de informações',
      deve_responder: true,
      deve_encerrar_contato: false,
      etapa_sugerida: 'negociacao',
      estrategia:
        'Cliente pediu valores (Seções 8 e 14 — Fase 5) — informar tabela oficial sem inventar condições e convidar para visualizar o modelo gratuito.',
      resposta_sugerida: resposta,
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Apresentar modelo pronto e avançar para fechamento.',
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
        'Interesse imediato em ver o modelo (Seção 14 — Regra 6 e Fase 5). Avançar direto para a demonstração gratuita contextualizada.',
      resposta_sugerida: `Show! Vou te apresentar esse modelo pronto de ${seg.oferta} para você visualizar como ficaria adaptado para a ${nome}, com a identidade de vocês e facilitando o contato dos clientes. Assim que você olhar, me conta o que achou e o que ajustaria!`,
      oferta_previa_gratuita: seg.ctaDemo,
      proximo_passo: 'Enviar modelo pronto do segmento, coletar feedback e apresentar tabela oficial.',
      provider: 'alpha-closer-local',
      model: 'closer-pro-playbook',
    };
  }

  // Seção 14 — Progressão 1-pergunta-por-vez baseada no histórico da conversa
  const isFood = /(card[aá]pio)/i.test(seg.oferta);
  const inboundTurns = conversations.filter((c) => c.direction === 'inbound').length;

  const funnelSteps: Array<{
    stage: AlphaCloserReplyResult['etapa_sugerida'];
    strategy: string;
    message: string;
    nextStep: string;
  }> = [
    {
      stage: 'respondeu',
      strategy: 'Seção 14 — Fase 1, Pergunta 1 (Estrutura Atual).',
      message: isFood
        ? `Oi, tudo bem? Meu nome é ${sellerName}, sou da Alpha Vortex. Hoje na ${nome} vocês já possuem um cardápio digital próprio ou trabalham principalmente pelo Instagram e WhatsApp?`
        : `Oi, tudo bem? Meu nome é ${sellerName}, sou da Alpha Vortex. Hoje na ${nome} vocês já possuem um site/estrutura própria ou trabalham principalmente pelo Instagram e WhatsApp?`,
      nextStep: 'Aguardar resposta sobre estrutura atual e avançar para Pergunta 2 (Processo Atual).',
    },
    {
      stage: 'respondeu',
      strategy: 'Seção 14 — Fase 1, Pergunta 2 (Processo Atual).',
      message: isFood
        ? 'Entendi! E quando alguém quer conhecer os produtos ou fazer um pedido aí, como funciona esse processo atualmente?'
        : 'Entendi! E quando alguém quer conhecer os serviços de vocês ou pedir um orçamento, como funciona esse processo atualmente?',
      nextStep: 'Aguardar resposta sobre processo atual e avançar para Pergunta 3 (Facilidade).',
    },
    {
      stage: 'respondeu',
      strategy: 'Seção 14 — Fase 1, Pergunta 3 (Facilidade).',
      message: isFood
        ? 'Certo. E os clientes conseguem encontrar facilmente os produtos, valores e informações ou precisam perguntar tudo pelo WhatsApp?'
        : 'Certo. E os clientes conseguem encontrar facilmente os serviços, informações e formas de contato ou precisam perguntar tudo pelo WhatsApp?',
      nextStep: 'Aguardar resposta sobre facilidade e avançar para Pergunta 4 (Necessidade).',
    },
    {
      stage: 'respondeu',
      strategy: 'Seção 14 — Fase 1, Pergunta 4 (Necessidade).',
      message:
        'Faz sentido. Se você pudesse melhorar alguma coisa na apresentação digital da empresa hoje, o que você mudaria primeiro?',
      nextStep: 'Aguardar resposta sobre necessidade e avançar para Pergunta 5 (Prioridade).',
    },
    {
      stage: 'interessado',
      strategy: 'Seção 14 — Fase 1, Pergunta 5 (Prioridade).',
      message:
        'Boa! E vocês já estavam pensando em melhorar essa parte ou ainda não chegaram a avaliar essa possibilidade?',
      nextStep: 'Aguardar prioridade e avançar para Fase 2 — Dor 1 (Oportunidades Perdidas).',
    },
    {
      stage: 'interessado',
      strategy: 'Seção 14 — Fase 2, Dor 1 (Oportunidades Perdidas).',
      message:
        'Entendi. Você acredita que pode estar perdendo oportunidades porque os clientes não encontram todas as informações e produtos de vocês de maneira organizada?',
      nextStep: 'Aguardar reflexão sobre Dor 1 e avançar para Dor 2 (Dificuldade Operacional).',
    },
    {
      stage: 'interessado',
      strategy: 'Seção 14 — Fase 2, Dor 2 (Dificuldade Operacional).',
      message:
        'E essa forma atual de trabalhar acaba gerando alguma dificuldade no atendimento ou tomando mais tempo da equipe no dia a dia?',
      nextStep: 'Aguardar resposta sobre Dor 2 e fazer a transição da Fase 3 (Modelo Pronto).',
    },
    {
      stage: 'interessado',
      strategy: 'Seção 14 — Fase 3 (Apresentação do Modelo Pronto — CTA principal).',
      message: `Entendi! Pelo que você me contou, acredito que existe uma oportunidade interessante para melhorar essa parte na ${nome}. Inclusive, já tenho um modelo pronto desenvolvido para empresas desse segmento. Posso te apresentar gratuitamente para você visualizar como ficaria na sua empresa?`,
      nextStep: 'Aguardar aceite para demonstrar o modelo gratuito e conduzir para a Fase 5 (Conversão).',
    },
  ];

  const step = funnelSteps[Math.min(inboundTurns, funnelSteps.length - 1)];

  return {
    tipo_contato: 'responsavel_empresa',
    classificacao: inboundTurns >= 4 ? 'Interessado' : 'Curioso',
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

  const effectivePricing = authorizedPricing?.trim() || OFFICIAL_PRICING_TABLE;
  const pricingBlock = `TABELA OFICIAL / PREÇOS AUTORIZADOS PELA ALPHA VORTEX (use SOMENTE estes valores quando o cliente pedir investimento/preço ou na Fase 5 — NUNCA invente outros valores ou condições):\n${effectivePricing}`;

  const trainingBlock = trainingNotes?.trim()
    ? `\nINSTRUÇÕES DE TREINAMENTO DO DONO DA CONTA (SIGA COM PRIORIDADE MÁXIMA):\n${trainingNotes.trim()}\n`
    : '';

  const userPrompt = `Analise a nova mensagem recebida no WhatsApp e aja exatamente como o ALPHA CLOSER PRO (${sellerName}, representante comercial da ALPHA VORTEX), seguindo o FUNIL OBRIGATÓRIO DE QUALIFICAÇÃO X1 (Seção 14).

MENSAGEM RECEBIDA AGORA DO CONTATO (interação do cliente nº ${inboundCount + 1}):
"${clientReply.trim()}"

${botHint.isBot ? `SINAL DO DETECTOR: Esta mensagem tem fortes características de ATENDIMENTO AUTOMATIZADO / MENU ELETRÔNICO.${botHint.humanOptionNumber ? ` Opção numérica de atendente humano detectada: "${botHint.humanOptionNumber}".` : ''}\n` : ''}
DADOS REAIS E HISTÓRICO DA EMPRESA PROSPECTADA NO CRM:
${context}

${pricingBlock}${trainingBlock}

LEMBRETE DE EXECUÇÃO (Seção 14):
- Leia o histórico acima para saber exatamente em qual pergunta da Fase 1 (1 a 5), Fase 2 (Dor 1 ou 2), Fase 3 (Transição para Modelo Pronto) ou Fase 5 (Conversão) você está.
- Faça APENAS UMA pergunta por mensagem, conectada à resposta anterior, sem parecer interrogatório.
- Nunca repita perguntas já respondidas. Se o cliente já quiser ver o modelo ou fechar, avance direto!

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
