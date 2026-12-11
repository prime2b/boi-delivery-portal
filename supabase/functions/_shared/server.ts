// Contexto autenticado das Edge Functions: JWT do usuário (RLS vale) e service role (só para o que a função já autorizou).
import { env } from './http.ts';

export type Ctx = {
  url: string; userId: string;
  asUser: Record<string, string>; asService: Record<string, string>;
  rest: (h: Record<string, string>, path: string, init?: RequestInit) => Promise<Response>;
  rpc: (h: Record<string, string>, fn: string, args: Record<string, unknown>) => Promise<{ ok: boolean; status: number; data: unknown; code?: string; message?: string; hint?: string }>;
};

export async function context(req: Request): Promise<Ctx | null> {
  const url = env('SUPABASE_URL');
  const anonKey = env('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
  if (!who.ok) return null;
  const userId = ((await who.json()) as { id: string }).id;
  const asUser = { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const asService = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const rest = (h: Record<string, string>, path: string, init: RequestInit = {}) =>
    fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...h, ...(init.headers as Record<string, string> ?? {}) } });
  const rpc = async (h: Record<string, string>, fn: string, args: Record<string, unknown>) => {
    const r = await rest(h, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
    const data = await r.json().catch(() => null);
    if (r.ok) return { ok: true, status: r.status, data };
    const e = (data ?? {}) as { code?: string; message?: string; hint?: string };
    return { ok: false, status: r.status, data, code: e.code, message: e.message, hint: e.hint };
  };
  return { url, userId, asUser, asService, rest, rpc };
}

/** Código PostgreSQL → status HTTP. */
export function httpStatus(code?: string): number {
  return code === '42501' ? 403 : code === 'P0002' ? 404 : code === '55000' ? 409 : code === '22023' || code === '23514' ? 422 : 500;
}

