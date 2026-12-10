// DADOS FICTÍCIOS DE DESENVOLVIMENTO LOCAL. Não executar em homologação/produção (o script recusa URLs não locais).
import { createClient } from '@supabase/supabase-js';
import { localEnv } from './local-env.mjs';

const { url, service } = localEnv();
const admin = createClient(url, service, { auth: { persistSession: false } });
const PASSWORD = 'DevBoiLocal2026';

async function must(p) { const { data, error } = await p; if (error) throw error; return data; }
async function user(email, full_name) {
  const found = await must(admin.rpc('find_user_id_by_email', { p_email: email }));
  if (found) return found;
  const { user: u } = await must(admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name } }));
  return u.id;
}
async function role(key) { return (await must(admin.from('roles').select('id').eq('key', key).single())).id; }
async function membership(user_id, franchise_id, roleKey) {
  const role_id = await role(roleKey);
  const q = admin.from('memberships').select('id').eq('user_id', user_id).eq('role_id', role_id).neq('status', 'revoked');
  const existing = await must(franchise_id ? q.eq('franchise_id', franchise_id) : q.is('franchise_id', null));
  if (existing.length) return;
  await must(admin.from('memberships').insert({ user_id, franchise_id, role_id, status: 'active', activated_at: new Date().toISOString() }));
}
async function upsertOne(table, match, row) {
  const ex = await must(admin.from(table).select('id').match(match).maybeSingle());
  if (ex) return ex.id;
  return (await must(admin.from(table).insert(row).select('id').single())).id;
}

const r1 = await upsertOne('regions', { name: 'Interior SP (dev)' }, { name: 'Interior SP (dev)' });
const r2 = await upsertOne('regions', { name: 'Sul de MG (dev)' }, { name: 'Sul de MG (dev)' });
const fa = await upsertOne('franchises', { name: 'Franquia Dev Campinas' }, { name: 'Franquia Dev Campinas', city: 'Campinas', state: 'SP', region_id: r1, activated_on: '2026-11-01' });
const fb = await upsertOne('franchises', { name: 'Franquia Dev Pouso Alegre' }, { name: 'Franquia Dev Pouso Alegre', city: 'Pouso Alegre', state: 'MG', region_id: r2, activated_on: '2026-11-15' });

const sa = await user('admin@dev.boi.local', 'Admin Dev');
const ta = await user('titular.a@dev.boi.local', 'Titular Dev Campinas');
const tb = await user('titular.b@dev.boi.local', 'Titular Dev Pouso Alegre');
await membership(sa, null, 'superadmin');
await membership(ta, fa, 'titular');
await membership(tb, fb, 'titular');

const banner = await upsertOne('banners', { title: 'Bem-vindo ao novo Portal do Franqueado' }, {
  title: 'Bem-vindo ao novo Portal do Franqueado', subtitle: 'Banner de desenvolvimento local (dados fictícios).', status: 'published', position: 10, created_by: sa,
});
const aud = await must(admin.from('content_audiences').select('id').eq('content_id', banner));
if (!aud.length) await must(admin.from('content_audiences').insert({ content_type: 'banner', content_id: banner, kind: 'all' }));

console.log('Seed local concluído (dados fictícios). Senha de todos os usuários dev:', PASSWORD);
console.log('- admin@dev.boi.local (superadmin; exigirá MFA no primeiro login)\n- titular.a@dev.boi.local (Franquia Dev Campinas)\n- titular.b@dev.boi.local (Franquia Dev Pouso Alegre)');
