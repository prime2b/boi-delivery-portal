// Leitura do contrato de franquia no navegador: texto do PDF/Word → campos do cadastro.
// Regras simples e conferíveis (sem serviço externo, sem IA): só preenche o que acha com segurança e o responsável revisa tudo.
import { isValidCnpj, maskCep, maskCnpj, maskPhone, onlyDigits, UFS, type FranchiseForm } from './fields';

/** CNPJ e CEP da franqueadora (Boi Delivery Franchising LTDA): aparecem em todo contrato e não são da franquia. */
const FRANQUEADORA_CNPJ = '67590817000138';
const FRANQUEADORA_CEP = '15014400';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export type ContractFields = Partial<Pick<FranchiseForm, 'name' | 'legal_name' | 'cnpj' | 'contact_email' | 'contact_phone' | 'contract_signed_on' | 'postal_code' | 'address' | 'city' | 'state' | 'titular_name'>>;
export const FIELD_LABEL: Record<keyof ContractFields, string> = {
  name: 'Nome da franquia', legal_name: 'Razão social', cnpj: 'CNPJ', contact_email: 'E-mail', contact_phone: 'Telefone', contract_signed_on: 'Data do contrato',
  postal_code: 'CEP', address: 'Endereço', city: 'Cidade', state: 'Estado', titular_name: 'Nome do titular',
};

const clean = (t: string) => t.replace(/\s+/g, ' ').trim();
const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()).replace(/\b(Da|De|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase());
const iso = (d: number, m: number, y: number) => (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);

export function parseContract(raw: string): ContractFields {
  const text = clean(raw);
  const out: ContractFields = {};

  // CNPJ da franqueada (o primeiro válido que não é da franqueadora) e razão social logo antes dele.
  const cnpjRe = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
  let anchor = -1;
  for (const m of text.matchAll(cnpjRe)) {
    const d = onlyDigits(m[0]);
    if (d === FRANQUEADORA_CNPJ || !isValidCnpj(d)) continue;
    out.cnpj = maskCnpj(d); anchor = m.index ?? -1; break;
  }
  if (anchor >= 0) {
    const before = text.slice(Math.max(0, anchor - 320), anchor);
    const labelled = /(?:FRANQUEAD[AO]|CONTRATANTE)\s*[:\-–]?\s*([^,;:]{4,110}?)\s*,/i.exec(before.slice(before.search(/FRANQUEAD[AO]|CONTRATANTE/i) >= 0 ? before.search(/FRANQUEAD[AO]|CONTRATANTE/i) : 0));
    const suffixed = /([\p{Lu}0-9][\p{L}0-9 .&'-]{3,100}?\b(?:LTDA|EIRELI|S\.?\/?A\.?|EPP|ME|SLU))\b\.?[^\p{L}]*(?:,|\(|inscrit|pessoa)/iu.exec(before);
    const name = (labelled?.[1] ?? suffixed?.[1] ?? '').replace(/^(?:a|o)\s+/i, '').trim();
    if (name.length >= 4) out.legal_name = /[a-zà-ú]/.test(name) ? name : titleCase(name).replace(/\b(Ltda|Me|Epp|Eireli|Slu)\b/g, (s) => s.toUpperCase());
  }
  const ctx = anchor >= 0 ? text.slice(anchor, anchor + 900) : text;

  // E-mail e telefone de contato (ignora o e-mail da própria Boi Delivery).
  const email = [...text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0].toLowerCase()).find((e) => !/boidelivery/.test(e));
  if (email) out.contact_email = email;
  const phone = /(?:\(\s*(\d{2})\s*\)|\b(\d{2})\b)\s*(9?\d{4})[-\s.]?(\d{4})\b/.exec(ctx) ?? /\(\s*(\d{2})\s*\)\s*(9?\d{4})[-\s.]?(\d{4})/.exec(text);
  if (phone) { const d = onlyDigits(phone[0]); if (d.length === 10 || d.length === 11) out.contact_phone = maskPhone(d); }

  // CEP, endereço, cidade e UF (da franqueada, não da franqueadora).
  const cep = [...ctx.matchAll(/\b(\d{5})-?(\d{3})\b/g)].find((m) => `${m[1]}${m[2]}` !== FRANQUEADORA_CEP);
  if (cep) out.postal_code = maskCep(`${cep[1]}${cep[2]}`);
  const addr = /\b((?:Rua|Avenida|Av\.|Alameda|Pra[çc]a|Rodovia|Travessa|Estrada)\s[^;]{4,140}?)(?=,?\s*(?:CEP|\d{5}-?\d{3}|,\s*(?:na )?cidade|neste ato|doravante)|;|$)/i.exec(ctx);
  if (addr) out.address = clean(addr[1]!).replace(/[,\s]+$/, '');
  const cityUf = /(?:cidade|munic[ií]pio)\s+de\s+(\p{Lu}[\p{L} ]{1,40}?)\s*(?:[,/\-–(]|\s)\s*(?:Estado\s+de\s+)?([A-Z]{2})\b/u.exec(ctx) ?? /(\p{Lu}[\p{L} ]{1,40}?)\s*[/\-–]\s*([A-Z]{2})\b[\s,]*(?:CEP|\d{5})/u.exec(ctx);
  if (cityUf && UFS.some(([c]) => c === cityUf[2])) { out.city = clean(cityUf[1]!); out.state = cityUf[2]!; }

  // Data do contrato: a última data do documento costuma ser a da assinatura.
  let when: string | null = null;
  for (const m of text.matchAll(/\b(\d{1,2})\s+de\s+(janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+de\s+(\d{4})\b/gi)) {
    const mi = MESES.indexOf(m[2]!.toLowerCase().replace('marco', 'março')) + 1; const v = iso(Number(m[1]), mi, Number(m[3])); if (v) when = v;
  }
  if (!when) for (const m of text.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)) { const v = iso(Number(m[1]), Number(m[2]), Number(m[3])); if (v) when = v; }
  if (when) out.contract_signed_on = when;

  // Representante: "representada por Fulano de Tal, brasileiro…"
  const rep = /representad[ao]s?\s+(?:neste\s+ato\s+)?por\s+(\p{Lu}[\p{L} ]{4,80}?)\s*(?:,|\s+brasileir|\s+portador|\s+inscrit|\s+CPF)/u.exec(ctx);
  if (rep) out.titular_name = titleCase(clean(rep[1]!));

  if (out.city) out.name = `Boi Delivery | ${out.city}`;
  return out;
}
