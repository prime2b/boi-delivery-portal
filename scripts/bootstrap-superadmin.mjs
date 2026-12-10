// Bootstrap do PRIMEIRO superadmin de um projeto em nuvem (uso único por ambiente).
// - Lê a secret key via Management API apenas em memória (nunca imprime nem grava).
// - Envia o convite pelo Auth (SMTP configurado no projeto) e cria vínculo + convite pendentes.
// - O vínculo só fica ativo quando a pessoa aceita o convite; o MFA é exigido no primeiro acesso ao painel.
// Uso: NODE_USE_ENV_PROXY=1 node scripts/bootstrap-superadmin.mjs <project-ref> <email> <site-url>
const [ref, rawEmail, site] = process.argv.slice(2);
const email = (rawEmail ?? '').trim().toLowerCase();
if (!/^[a-z0-9]{20}$/.test(ref ?? '') || !/^\S+@\S+\.\S+$/.test(email) || !/^https:\/\//.test(site ?? '')) {
  throw new Error('Uso: <project-ref> <email> <site-url https>');
}
const mgmt = { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN ?? 'proxy-injected'}` };
const sql = async (query) => {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: mgmt, body: JSON.stringify({ query }) });
  if (!r.ok) throw new Error(`SQL HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
};
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

const existing = await sql(`select count(*)::int n from public.memberships m join public.roles r on r.id = m.role_id where r.key = 'superadmin' and m.status in ('active','pending')`);
if (existing[0].n > 0) throw new Error('Já existe superadmin ativo ou pendente neste projeto; use o painel para novos convites.');

const keys = await (await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`, { headers: mgmt })).json();
const secret = (keys.find((k) => k.type === 'secret') ?? keys.find((k) => k.name === 'service_role'))?.api_key;
if (!secret) throw new Error('Chave de servidor não encontrada');
const url = `https://${ref}.supabase.co`;

let userId = (await sql(`select id from auth.users where email = ${lit(email)}`))[0]?.id;
if (!userId) {
  const r = await fetch(`${url}/auth/v1/invite?redirect_to=${encodeURIComponent(`${site}/convite`)}`, {
    method: 'POST', headers: { apikey: secret, Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
  });
  if (!r.ok) throw new Error(`Convite Auth HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  userId = (await r.json()).id;
  console.log('E-mail de convite enviado pelo Auth (SMTP do projeto).');
}
await sql(`with role as (select id from public.roles where key = 'superadmin'),
m as (insert into public.memberships(user_id, franchise_id, role_id, status) select ${lit(userId)}::uuid, null, id, 'pending' from role returning id, role_id)
insert into public.invitations(email, franchise_id, role_id, membership_id, user_id, status, expires_at)
select ${lit(email)}, null, role_id, id, ${lit(userId)}::uuid, 'pending', now() + interval '7 days' from m`);
console.log('Vínculo de superadmin pendente criado; será ativado no aceite do convite.');
