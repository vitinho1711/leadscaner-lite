import type { LeadSource, LeadStatus, OutreachMessageType } from '../types';

export interface PipelineStageMeta {
  key: LeadStatus;
  label: string;
  shortLabel: string;
  dotColor: string;
  badgeClass: string;
}

export const PIPELINE_STAGES: PipelineStageMeta[] = [
  {
    key: 'novo_lead',
    label: 'Novo lead',
    shortLabel: 'Novo',
    dotColor: '#9299A3',
    badgeClass: 'bg-[#1F232A] text-[#D0D5DD] border-[#2E343E]',
  },
  {
    key: 'qualificado',
    label: 'Qualificado',
    shortLabel: 'Qualificado',
    dotColor: '#C5A46D',
    badgeClass: 'bg-[#C5A46D]/12 text-[#D9BC89] border-[#C5A46D]/30',
  },
  {
    key: 'abordagem_enviada',
    label: 'Abordagem enviada',
    shortLabel: 'Abordado',
    dotColor: '#6B93C4',
    badgeClass: 'bg-[#6B93C4]/12 text-[#9BBCE3] border-[#6B93C4]/30',
  },
  {
    key: 'respondeu',
    label: 'Respondeu',
    shortLabel: 'Respondeu',
    dotColor: '#5BA8A0',
    badgeClass: 'bg-[#5BA8A0]/12 text-[#8BD0C9] border-[#5BA8A0]/30',
  },
  {
    key: 'interessado',
    label: 'Interessado',
    shortLabel: 'Interessado',
    dotColor: '#C5A46D',
    badgeClass: 'bg-[#C5A46D]/15 text-[#E5C996] border-[#C5A46D]/35',
  },
  {
    key: 'reuniao_agendada',
    label: 'Reunião agendada',
    shortLabel: 'Reunião',
    dotColor: '#72B07A',
    badgeClass: 'bg-[#72B07A]/12 text-[#9DD3A4] border-[#72B07A]/30',
  },
  {
    key: 'negociacao',
    label: 'Negociação',
    shortLabel: 'Negociação',
    dotColor: '#D49A5A',
    badgeClass: 'bg-[#D49A5A]/12 text-[#E8BC8A] border-[#D49A5A]/30',
  },
  {
    key: 'fechado',
    label: 'Fechado',
    shortLabel: 'Fechado',
    dotColor: '#4BA36E',
    badgeClass: 'bg-[#4BA36E]/15 text-[#7FD4A0] border-[#4BA36E]/35',
  },
  {
    key: 'perdido',
    label: 'Perdido',
    shortLabel: 'Perdido',
    dotColor: '#B55D5D',
    badgeClass: 'bg-[#B55D5D]/12 text-[#DF9494] border-[#B55D5D]/30',
  },
];

export const STAGE_MAP: Record<LeadStatus, PipelineStageMeta> = Object.fromEntries(
  PIPELINE_STAGES.map((s) => [s.key, s])
) as Record<LeadStatus, PipelineStageMeta>;

export const SOURCE_LABELS: Record<LeadSource, string> = {
  google_maps: 'Google Maps',
  instagram: 'Instagram',
  manual: 'Cadastro manual',
  csv: 'Importação CSV',
};

export const OUTREACH_TYPE_META: Record<
  OutreachMessageType,
  { title: string; subtitle: string; order: number }
> = {
  curiosidade: {
    title: '1. Abordagem por curiosidade',
    subtitle: 'Curta, humana e sem links — desperta interesse com oferta de prévia gratuita.',
    order: 1,
  },
  problema_oportunidade: {
    title: '2. Abordagem por problema ou oportunidade',
    subtitle: 'Baseada nos dados reais da empresa, destacando oportunidade prática sem inventar problemas.',
    order: 2,
  },
  consultiva: {
    title: '3. Abordagem comercial consultiva',
    subtitle: 'Tom parceiro e objetivo, oferecendo mostrar uma prévia gratuita do site sem compromisso.',
    order: 3,
  },
  follow_up_1: {
    title: '4. Primeiro follow-up',
    subtitle: 'Retomada leve 2 a 3 dias após o primeiro contato, sem pressão.',
    order: 4,
  },
  follow_up_2: {
    title: '5. Segundo follow-up',
    subtitle: 'Último toque educado deixando a porta aberta para enviar a prévia gratuita.',
    order: 5,
  },
  follow_up_contextual: {
    title: 'Follow-up contextual (histórico)',
    subtitle: 'Mensagem de acompanhamento gerada considerando o histórico real de conversas do lead.',
    order: 6,
  },
};

export const BRAZILIAN_STATES = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'TO', name: 'Tocantins' },
];
