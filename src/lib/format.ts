const dt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const d = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });
export const fmtDateTime = (v?: string | null) => (v ? dt.format(new Date(v)) : '—');
const dUtc = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' });
// Datas sem hora (colunas `date`, ex. "2026-12-10") são dias de calendário: não podem passar por fuso,
// senão viram o dia anterior em São Paulo (UTC-3).
export const fmtDate = (v?: string | null) => (!v ? '—' : /^\d{4}-\d{2}-\d{2}$/.test(v) ? dUtc.format(new Date(`${v}T00:00:00Z`)) : d.format(new Date(v)));
// Data de hoje (AAAA-MM-DD) no fuso de São Paulo, para comparar com colunas `date` e preencher <input type="date">.
export const todaySP = (now: Date = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(now);
export const initials = (name?: string | null, fallback = '?') =>
  (name ?? '').split(/\s+/).map((p) => p.match(/[\p{L}\p{N}]/u)?.[0]).filter(Boolean).slice(0, 2).map((c) => c!.toUpperCase()).join('') || fallback;
// Para <input type="datetime-local"> no fuso de São Paulo.
export function toLocalInput(v?: string | null) {
  if (!v) return '';
  const date = new Date(v);
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
  return parts.replace(' ', 'T');
}
export function fromLocalInput(v: string) {
  if (!v) return null;
  // America/Sao_Paulo é UTC-3 (sem horário de verão desde 2019).
  return new Date(`${v}:00-03:00`).toISOString();
}
