const STORAGE_KEY = 'lead_scanner_message_style_template_v1';

export const MESSAGE_TEMPLATE_VARIABLES = [
  { token: '{empresa}', label: 'Empresa' },
  { token: '{cidade}', label: 'Cidade' },
  { token: '{nicho}', label: 'Nicho' },
  { token: '{contato}', label: 'Contato' },
  { token: '{nota}', label: 'Nota Google' },
] as const;

export const EXAMPLE_MESSAGE_TEMPLATES = [
  {
    label: 'Direta + Prévia Grátis',
    text: 'Opa, tudo bem? Vi a {empresa} em {cidade} no Google e notei que vocês ainda não têm um site próprio. Trabalho criando sites e páginas que trazem clientes direto pro WhatsApp — posso montar uma prévia gratuita pra vocês verem sem compromisso?',
  },
  {
    label: 'Curiosidade Curta',
    text: 'Olá! Encontrei a {empresa} pesquisando por {nicho} em {cidade}. Hoje quem procura vocês no Google já encontra um site com os serviços ou vai direto pelo telefone? Queria te mostrar uma ideia rápida que dá pra aplicar aí.',
  },
] as const;

export function getSavedMessageTemplate(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveMessageTemplate(value: string): void {
  try {
    if (!value.trim()) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, value);
    }
  } catch {
    // ignore storage errors
  }
}
