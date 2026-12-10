// Lê URL e chaves do stack Supabase LOCAL (CLI). Nunca usar contra a nuvem.
import { execSync } from 'node:child_process';

export function localEnv() {
  const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const env = Object.fromEntries(out.split('\n').filter((l) => l.includes('=')).map((l) => {
    const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')];
  }));
  if (!/127\.0\.0\.1|localhost/.test(env.API_URL ?? '')) throw new Error('Recusado: este script só roda contra o Supabase local.');
  return { url: env.API_URL, anon: env.ANON_KEY, publishable: env.PUBLISHABLE_KEY, service: env.SERVICE_ROLE_KEY, mailpit: env.MAILPIT_URL ?? 'http://127.0.0.1:54324' };
}
