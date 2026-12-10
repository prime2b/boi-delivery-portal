const dt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const d = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });
export const fmtDateTime = (v?: string | null) => (v ? dt.format(new Date(v)) : '—');
export const fmtDate = (v?: string | null) => (v ? d.format(new Date(v)) : '—');
export const initials = (name?: string | null, fallback = '?') =>
  (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || fallback;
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
