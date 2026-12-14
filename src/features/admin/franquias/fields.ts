import { z } from 'zod';

export const UFS = [
  ['AC', 'Acre'], ['AL', 'Alagoas'], ['AP', 'Amapá'], ['AM', 'Amazonas'], ['BA', 'Bahia'], ['CE', 'Ceará'], ['DF', 'Distrito Federal'],
  ['ES', 'Espírito Santo'], ['GO', 'Goiás'], ['MA', 'Maranhão'], ['MT', 'Mato Grosso'], ['MS', 'Mato Grosso do Sul'], ['MG', 'Minas Gerais'],
  ['PA', 'Pará'], ['PB', 'Paraíba'], ['PR', 'Paraná'], ['PE', 'Pernambuco'], ['PI', 'Piauí'], ['RJ', 'Rio de Janeiro'], ['RN', 'Rio Grande do Norte'],
  ['RS', 'Rio Grande do Sul'], ['RO', 'Rondônia'], ['RR', 'Roraima'], ['SC', 'Santa Catarina'], ['SP', 'São Paulo'], ['SE', 'Sergipe'], ['TO', 'Tocantins'],
] as const;
const UF_CODES = UFS.map(([c]) => c) as [string, ...string[]];

export const onlyDigits = (v: string) => v.replace(/\D/g, '');

export const maskCnpj = (v: string) => {
  const d = onlyDigits(v).slice(0, 14);
  return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
};
export const maskCpf = (v: string) => {
  const d = onlyDigits(v).slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
};
export const maskPhone = (v: string) => {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};
export const maskCep = (v: string) => { const d = onlyDigits(v).slice(0, 8); return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d; };

/** CNPJ válido: 14 dígitos, não todos iguais, dois dígitos verificadores (mesma regra do banco). */
export function isValidCnpj(value: string): boolean {
  const c = onlyDigits(value);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = w.reduce((a, x, i) => a + x * Number(c[i]), 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

/** CPF válido: 11 dígitos, não todos iguais, dois dígitos verificadores (mesma regra do banco). */
export function isValidCpf(value: string): boolean {
  const c = onlyDigits(value);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n: number) => { const s = (c.slice(0, n).split('').reduce((a, x, i) => a + Number(x) * (n + 1 - i), 0) * 10) % 11; return s === 10 ? 0 : s; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}

const optionalText = (max: number, msg = `Use até ${max} caracteres.`) => z.string().trim().max(max, msg);

export const franchiseSchema = z.object({
  // 1 · Identificação
  name: z.string().trim().min(2, 'Informe o nome da franquia.').max(120, 'Use até 120 caracteres.'),
  legal_name: optionalText(160),
  cnpj: z.string().refine((v) => onlyDigits(v) === '' || isValidCnpj(v), 'CNPJ inválido. Confira os 14 dígitos.'),
  cpf: z.string().refine((v) => onlyDigits(v) === '' || isValidCpf(v), 'CPF inválido. Confira os 11 dígitos.'),
  contact_email: z.string().trim().refine((v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Informe um e-mail válido.'),
  contact_phone: z.string().refine((v) => onlyDigits(v) === '' || [10, 11].includes(onlyDigits(v).length), 'Telefone com DDD (10 ou 11 dígitos).'),
  contract_signed_on: z.string(),
  // 2 · Localização
  city: z.string().trim().min(2, 'Informe a cidade.').max(80, 'Use até 80 caracteres.'),
  state: z.string().refine((v) => UF_CODES.includes(v), 'Escolha o estado.'),
  region_id: z.string(),
  postal_code: z.string().refine((v) => onlyDigits(v) === '' || onlyDigits(v).length === 8, 'CEP com 8 dígitos.'),
  address: optionalText(200),
  // 3 · Ativação e titular
  status: z.enum(['active', 'suspended', 'closed']),
  activated_on: z.string(),
  invite_titular: z.boolean(),
  titular_name: optionalText(120),
  titular_email: z.string().trim(),
  assign_onboarding: z.boolean(),
  onboarding_version: z.string(),
}).superRefine((v, ctx) => {
  if (v.invite_titular && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.titular_email)) ctx.addIssue({ code: 'custom', path: ['titular_email'], message: 'Informe o e-mail do titular para enviar o convite.' });
  if (v.assign_onboarding && !v.onboarding_version) ctx.addIssue({ code: 'custom', path: ['onboarding_version'], message: 'Escolha o modelo da jornada.' });
  if (v.assign_onboarding && v.status !== 'active') ctx.addIssue({ code: 'custom', path: ['assign_onboarding'], message: 'A jornada só pode ser atribuída a uma franquia ativa.' });
});
export type FranchiseForm = z.infer<typeof franchiseSchema>;

export const STEPS = [
  { id: 'identificacao', title: 'Identificação', hint: 'Nome, CNPJ e contato', fields: ['name', 'legal_name', 'cnpj', 'cpf', 'contact_email', 'contact_phone', 'contract_signed_on'] },
  { id: 'localizacao', title: 'Localização', hint: 'Cidade, região e território', fields: ['city', 'state', 'region_id', 'postal_code', 'address'] },
  { id: 'ativacao', title: 'Ativação e titular', hint: 'Status, convite e jornada', fields: ['status', 'activated_on', 'invite_titular', 'titular_name', 'titular_email', 'assign_onboarding', 'onboarding_version'] },
  { id: 'revisao', title: 'Revisão', hint: 'Confira e crie', fields: [] },
] as const satisfies readonly { id: string; title: string; hint: string; fields: readonly (keyof FranchiseForm)[] }[];

export const EMPTY: FranchiseForm = {
  name: '', legal_name: '', cnpj: '', cpf: '', contact_email: '', contact_phone: '', contract_signed_on: '',
  city: '', state: '', region_id: '', postal_code: '', address: '',
  status: 'active', activated_on: '', invite_titular: false, titular_name: '', titular_email: '', assign_onboarding: false, onboarding_version: '',
};

/** Itens opcionais que deixam a ficha mais completa (mostrado na pré-visualização). Não bloqueia o cadastro. */
export function completeness(v: FranchiseForm, territories: number): { pct: number; missing: string[] } {
  const checks: [string, boolean][] = [
    ['Nome da franquia', v.name.trim().length >= 2], ['Razão social', v.legal_name.trim().length >= 2], ['CNPJ ou CPF', isValidCnpj(v.cnpj) || isValidCpf(v.cpf)],
    ['E-mail de contato', /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.contact_email)], ['Telefone', [10, 11].includes(onlyDigits(v.contact_phone).length)],
    ['Contrato assinado em', !!v.contract_signed_on], ['Cidade e estado', v.city.trim().length >= 2 && !!v.state], ['Região', !!v.region_id],
    ['Endereço', v.address.trim().length >= 3 && onlyDigits(v.postal_code).length === 8], ['Território', territories > 0],
    ['Titular convidado', v.invite_titular && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.titular_email)], ['Data de ativação', !!v.activated_on],
  ];
  const done = checks.filter(([, ok]) => ok).length;
  return { pct: Math.round((done / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([n]) => n) };
}

/** Linha enviada ao banco (só dígitos nos campos numéricos; vazio vira nulo no servidor). */
export function toPayload(v: FranchiseForm) {
  return {
    name: v.name.trim(), legal_name: v.legal_name.trim(), cnpj: onlyDigits(v.cnpj), cpf: onlyDigits(v.cpf), contact_email: v.contact_email.trim(), contact_phone: onlyDigits(v.contact_phone),
    postal_code: onlyDigits(v.postal_code), address: v.address.trim(), contract_signed_on: v.contract_signed_on, city: v.city.trim(), state: v.state,
    region_id: v.region_id, status: v.status, activated_on: v.activated_on,
  };
}

/** Monograma da franquia: iniciais das duas primeiras palavras que identificam (ignora "Boi Delivery", "de", "da"...). */
export const monogram = (name: string) => {
  const w = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const skip = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'boi', 'delivery']);
  const pick = w.filter((x) => !skip.has(x.toLowerCase()));
  const src = pick.length ? pick : w;
  const base = src.length >= 2 ? src.slice(0, 2).map((x) => x[0]).join('') : (src[0] ?? '').slice(0, 2);
  return (base || '?').toUpperCase();
};
