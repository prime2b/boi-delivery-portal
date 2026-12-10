import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { authenticator } from 'otplib';
// @ts-expect-error módulo JS de scripts sem tipos
import { localEnv } from '../../scripts/local-env.mjs';

export const env = localEnv() as { url: string; anon: string; publishable: string; service: string; mailpit: string };
export const run = Math.random().toString(36).slice(2, 8);
export const PASSWORD = 'TesteApi2026Seguro';

export const admin = createClient(env.url, env.service, { auth: { persistSession: false, autoRefreshToken: false } });
export function anonClient(): SupabaseClient {
  return createClient(env.url, env.anon, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Desembrulha respostas do supabase-js: lança o erro ou devolve os dados (não nulos).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function must<T = any>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const r = await p;
  if (r.error) throw r.error;
  return r.data as T;
}

export async function createUser(label: string) {
  const email = `${label}.${run}@teste.local`;
  const { user } = await must(admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `Teste ${label}` } }));
  return { id: user!.id, email };
}

export async function signIn(email: string) {
  const c = anonClient();
  await must(c.auth.signInWithPassword({ email, password: PASSWORD }));
  return c;
}

// Cadastra TOTP e eleva a sessão para aal2 (fluxo real do Auth).
export async function elevateToAal2(c: SupabaseClient) {
  const en = await must(c.auth.mfa.enroll({ factorType: 'totp', friendlyName: `t-${run}-${Math.random()}` }));
  await must(c.auth.mfa.challengeAndVerify({ factorId: en.id, code: authenticator.generate(en.totp.secret) }));
  const aal = await must(c.auth.mfa.getAuthenticatorAssuranceLevel());
  if (aal.currentLevel !== 'aal2') throw new Error('Falha ao elevar para aal2');
}

export async function roleId(key: string) {
  return (await must(admin.from('roles').select('id').eq('key', key).single())).id as string;
}

export async function addMembership(user_id: string, franchise_id: string | null, key: string) {
  return (await must(admin.from('memberships').insert({ user_id, franchise_id, role_id: await roleId(key), status: 'active' }).select('id').single())).id as string;
}

export async function invoke(c: SupabaseClient | null, fn: string, body: unknown) {
  const token = c ? (await c.auth.getSession()).data.session?.access_token : undefined;
  const res = await fetch(`${env.url}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env.anon, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

// Busca o link do e-mail de convite no Mailpit local.
export async function inviteLink(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const s = await (await fetch(`${env.mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json() as { messages?: { ID: string }[] };
    const id = s.messages?.[0]?.ID;
    if (id) {
      const msg = await (await fetch(`${env.mailpit}/api/v1/message/${id}`)).json() as { HTML: string; Subject: string };
      const href = /href="([^"]+)"/.exec(msg.HTML)?.[1];
      if (href) return href.replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`E-mail de convite não encontrado para ${email}`);
}

// Segue o link de verificação do Auth e extrai a sessão do fragmento da URL de retorno.
export async function sessionFromLink(link: string) {
  const res = await fetch(link, { redirect: 'manual' });
  const loc = res.headers.get('location') ?? '';
  const frag = new URLSearchParams(loc.split('#')[1] ?? '');
  const access_token = frag.get('access_token');
  const refresh_token = frag.get('refresh_token');
  if (!access_token || !refresh_token) throw new Error(`Link sem sessão: ${loc.slice(0, 120)}`);
  const c = anonClient();
  await must(c.auth.setSession({ access_token, refresh_token }));
  return { client: c, redirect: loc.split('#')[0] };
}
