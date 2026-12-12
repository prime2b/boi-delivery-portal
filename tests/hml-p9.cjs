// Validação da P9 na HOMOLOGAÇÃO: relatórios, configurações (platform-health), busca global, registro de downloads,
// preferências e histórico de notificações, e telas publicadas. Acesso cruzado entre duas franquias pela API.
// "Testar conexões" faz só as listagens gratuitas de modelos (OpenAI e Gemini); nenhuma geração paga.
// Dados rotulados [TESTE P9], removidos ao final. A chave service role vem da Management API e fica só em memória.
// Uso: NODE_USE_ENV_PROXY=1 NODE_PATH=<repo>/node_modules node hml-p9.cjs
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const REF = 'ceaztzknfzncwtgmtisi';
const URL_ = `https://${REF}.supabase.co`;
const BASE = 'https://boi-delivery-portal-hml.netlify.app';
const OUT = path.join(__dirname, 'hml-p9');
fs.mkdirSync(OUT, { recursive: true });
const run = crypto.randomBytes(3).toString('hex');
const PASSWORD = crypto.randomBytes(18).toString('base64url') + 'aA1!';
const T = '[TESTE P9]';
const results = [];
const state = { run, franchises: [], users: [], documents: [] };
const saveState = () => fs.writeFileSync(path.join(__dirname, `state-p9-${run}.json`), JSON.stringify(state, null, 2));
const step = async (name, fn) => {
  try { const info = await fn(); results.push({ name, ok: true, info }); console.log('✓', name, info ? JSON.stringify(info).slice(0, 400) : ''); }
  catch (e) { results.push({ name, ok: false, error: String(e.message || e).slice(0, 500) }); console.log('✗', name, '\n ', String(e.message || e).slice(0, 500)); }
};
const assert = (c, m) => { if (!c) throw new Error(m); };

async function keys() {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/api-keys?reveal=true`, { headers: { Authorization: 'Bearer proxy-injected' } });
  if (!r.ok) throw new Error(`api-keys ${r.status}`);
  const k = await r.json();
  return { service: (k.find((x) => x.name === 'service_role') ?? k.find((x) => x.type === 'secret')).api_key, anon: (k.find((x) => x.name === 'anon') ?? k.find((x) => x.type === 'publishable')).api_key };
}

(async () => {
  const k = await keys();
  const admin = createClient(URL_, k.service, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (key) => (await must(admin.from('roles').select('id').eq('key', key).single())).id;
  const client = () => createClient(URL_, k.anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = async (email) => { const c = client(); await must(c.auth.signInWithPassword({ email, password: PASSWORD })); return c; };
  const aal2 = async (c) => { const en = await must(c.auth.mfa.enroll({ factorType: 'totp', friendlyName: `hml-${run}` })); await must(c.auth.mfa.challengeAndVerify({ factorId: en.id, code: authenticator.generate(en.totp.secret) })); return en.totp.secret; };
  const invoke = async (c, fn, body) => {
    const token = (await c.auth.getSession()).data.session.access_token;
    const r = await fetch(`${URL_}/functions/v1/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: k.anon, Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };

  const browser = await chromium.launch();
  const errors = [];
  try {
    // ------------------------------------------------------------ dados de teste
    const mkFr = async (n) => { const id = (await must(admin.from('franchises').insert({ name: `${T} Franquia ${n} ${run}` }).select('id').single())).id; state.franchises.push(id); saveState(); return id; };
    const fa = await mkFr('A'), fb = await mkFr('B');
    const mkUser = async (label, fr, role) => {
      const email = `p9-${label}-${run}@teste.invalid`;
      const u = (await must(admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `${T} ${label}` } }))).user;
      state.users.push(u.id); saveState();
      await must(admin.from('memberships').insert({ user_id: u.id, franchise_id: fr, role_id: await roleId(role), status: 'active' }));
      return { id: u.id, email };
    };
    const sup = await mkUser('super', null, 'superadmin'), ges = await mkUser('gestor', null, 'gestor');
    const ta = await mkUser('titular-a', fa, 'titular'), tb = await mkUser('titular-b', fb, 'titular');
    const [cs, cg, ca, cb] = await Promise.all([signIn(sup.email), signIn(ges.email), signIn(ta.email), signIn(tb.email)]);
    const supSecret = await aal2(cs); await aal2(cg);
    const mkDoc = async (n, fr) => {
      const d = (await must(admin.from('documents').insert({ title: `${T} Guia Tamanduá ${run} ${n}`, description: 'Documento de teste' }).select('id').single())).id;
      state.documents.push(d); saveState();
      const v = (await must(admin.from('document_versions').insert({ document_id: d, version: 1, storage_path: `${d}/v1/t.pdf`, file_name: 't.pdf', mime: 'application/pdf', size_bytes: 1 }).select('id').single())).id;
      await must(admin.from('content_audiences').insert({ content_type: 'document', content_id: d, kind: 'franchise', target_id: fr }));
      await must(admin.from('documents').update({ status: 'published', published_at: new Date().toISOString(), current_version_id: v }).eq('id', d));
      return { d, v };
    };
    const da = await mkDoc('A', fa), db = await mkDoc('B', fb);
    const today = new Date().toISOString().slice(0, 10);

    // ------------------------------------------------------------ API
    await step('busca global: cada franquia acha só o próprio documento', async () => {
      const a = await must(ca.rpc('global_search', { p_q: `tamandua ${run}`, p_area: 'portal' }));
      const b = await must(cb.rpc('global_search', { p_q: `tamandua ${run}`, p_area: 'admin' }));
      assert(a.length === 1 && a[0].id === da.d, `A viu ${a.length}`);
      assert(b.length === 1 && b[0].id === db.d, `B viu ${b.length}`);
      const anon = await client().rpc('global_search', { p_q: 'tamandua', p_area: 'portal' });
      assert(anon.error, 'anônimo buscou');
    });
    await step('downloads: registra só conteúdo visível e em nome próprio; franqueado não lê o registro', async () => {
      assert(!(await ca.from('download_events').insert({ content_type: 'document_version', content_id: da.v })).error, 'próprio recusado');
      assert((await cb.from('download_events').insert({ content_type: 'document_version', content_id: da.v })).error, 'B registrou doc de A');
      assert((await ca.from('download_events').insert({ user_id: tb.id, content_type: 'document_version', content_id: da.v })).error, 'registrou em nome de outro');
      assert((await ca.from('download_events').select('id')).error, 'franqueado leu o registro');
    });
    await step('relatórios: franqueado recusado; gestor sem custos; superadmin com custos', async () => {
      assert((await ca.rpc('admin_usage_report', { p_from: today, p_to: today })).error?.code === '42501', 'franqueado abriu');
      const g = await must(cg.rpc('admin_usage_report', { p_from: today, p_to: today }));
      assert(g.costs === null && g.downloads, 'gestor viu custos ou faltou downloads');
      const s = await must(cs.rpc('admin_usage_report', { p_from: today, p_to: today }));
      assert(s.costs && typeof s.costs === 'object', 'superadmin sem custos');
      return { downloads: g.downloads };
    });
    let health;
    await step('platform-health: 401 sem sessão, 403 para franqueado e gestor, 200 para superadmin sem valores de segredos', async () => {
      const r0 = await fetch(`${URL_}/functions/v1/platform-health`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: k.anon }, body: '{}' });
      assert(r0.status === 401, `sem sessão ${r0.status}`);
      for (const c of [ca, cg]) { const r = await invoke(c, 'platform-health', {}); assert(r.status === 403, `esperado 403, veio ${r.status}`); }
      const r = await invoke(cs, 'platform-health', { action: 'check' });
      assert(r.status === 200, `superadmin ${r.status}`);
      const txt = JSON.stringify(r.body);
      assert(!txt.includes(k.service) && !txt.includes(k.anon), 'chave na resposta');
      assert(!/sk-[A-Za-z0-9_-]{20}|AIza[0-9A-Za-z_-]{30}/.test(txt), 'padrão de chave na resposta');
      health = r.body.providers;
      const pr = Object.fromEntries(Object.entries(health).map(([n, p]) => [n, { configured: p.configured, test_provider: p.test_provider, probe: p.probe ? `${p.probe.ok ? 'ok' : 'falha'} ${p.probe.status}` : undefined }]));
      return pr;
    });
    await step('notificações: preferência pula campanha; leitura obrigatória e chamado chegam; histórico agregado só para gestão', async () => {
      assert(!(await ca.from('notification_preferences').insert([{ category: 'marketing', inbox_enabled: false }, { category: 'documentos', inbox_enabled: false }])).error, 'pref');
      assert((await ca.from('notification_preferences').insert({ category: 'atendimento', inbox_enabled: false })).error, 'desligou obrigatória');
      assert((await cb.from('notification_preferences').select('user_id')).data.length === 0, 'B leu prefs de A');
      await must(admin.from('document_versions').update({ requires_read: true }).eq('id', db.v));
      const keys = [`campaign:${crypto.randomUUID()}`, `document:${da.v}`, `document:${db.v}`, `ticket:${crypto.randomUUID()}:reply:1`];
      for (const ek of keys) await admin.from('notifications').insert({ user_id: ta.id, event_key: ek, title: `${T} aviso` });
      const inbox = (await must(admin.from('notifications').select('event_key').eq('user_id', ta.id))).map((n) => n.event_key.split(':')[0] + ':' + (n.event_key === `document:${db.v}` ? 'obrigatoria' : ''));
      assert(inbox.length === 2 && inbox.includes('ticket:') && inbox.includes('document:obrigatoria'), `caixa: ${inbox}`);
      const del = await must(ca.from('notification_deliveries').select('status'));
      assert(del.filter((d) => d.status === 'skipped_preference').length === 2, 'pulos não registrados');
      assert((await ca.rpc('admin_notification_history', { p_days: 1 })).error?.code === '42501', 'franqueado abriu histórico');
      const h = await must(cg.rpc('admin_notification_history', { p_days: 1 }));
      assert(h.some((r) => r.skipped === 1), 'gestor não vê pulos');
    });

    // ------------------------------------------------------------ telas publicadas
    const shot = async (p, name) => { await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }); };
    const page = async (w = 1440) => { const ctx = await browser.newContext({ viewport: { width: w, height: 900 } }); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return p; };
    const login = async (p, email, secret) => {
      await p.goto(`${BASE}/login`);
      await p.getByLabel('E-mail').fill(email);
      await p.getByLabel('Senha', { exact: true }).fill(PASSWORD);
      await p.getByRole('button', { name: 'Entrar no portal' }).click();
      if (secret !== undefined) {
        await p.waitForURL(`${BASE}/mfa`);
        await p.getByLabel('Código de 6 dígitos').fill(authenticator.generate(secret));
        await p.getByRole('button', { name: /Verificar e continuar/ }).click();
        // O proxy troca o IP de saída; o Supabase recusa desafio e verificação de IPs diferentes. Tenta de novo.
        for (let i = 0; i < 4 && !(await p.waitForURL(`${BASE}/admin`, { timeout: 8000 }).then(() => true).catch(() => false)); i++) {
          await p.waitForTimeout(31000);
          await p.getByLabel('Código de 6 dígitos').fill(authenticator.generate(secret));
          await p.getByRole('button', { name: /Verificar e continuar/ }).click();
        }
        await p.waitForURL(`${BASE}/admin`);
      } else await p.waitForURL(`${BASE}/portal`);
    };
    await step('tela · titular busca no cabeçalho e abre o documento pelo teclado', async () => {
      const p = await page(); await login(p, ta.email);
      await p.getByRole('combobox', { name: /Buscar documentos/ }).fill(`tamandua ${run}`);
      await p.getByRole('option', { name: new RegExp(`Guia Tamanduá ${run} A`) }).waitFor();
      await shot(p, 'busca');
      await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
      await p.waitForURL(`${BASE}/portal/documentos/${da.d}`);
      await p.goto(`${BASE}/portal/perfil`);
      await p.getByRole('checkbox', { name: 'Campanhas e templates do Studio' }).waitFor();
      assert(!(await p.getByRole('checkbox', { name: 'Campanhas e templates do Studio' }).isChecked()), 'preferência não refletida');
      await shot(p, 'perfil');
    });
    await step('tela · superadmin: relatórios, configurações (testar conexões) e notificações', async () => {
      const p = await page(); await login(p, sup.email, supSecret);
      await p.goto(`${BASE}/admin/relatorios`); await p.getByRole('heading', { name: 'Uso e ativação' }).waitFor(); await shot(p, 'relatorios');
      await p.goto(`${BASE}/admin/configuracoes`); await p.getByRole('heading', { name: 'Integrações' }).waitFor();
      await p.getByRole('button', { name: 'Testar conexões' }).click();
      await p.getByText(/Teste feito em/).waitFor({ timeout: 20000 });
      await shot(p, 'configuracoes');
      await p.goto(`${BASE}/admin/notificacoes`); await p.getByRole('heading', { name: 'Histórico de entrega' }).waitFor(); await shot(p, 'notificacoes');
    });
    await step('site: manifesto, ícones e cabeçalhos de segurança', async () => {
      const r = await fetch(`${BASE}/manifest.webmanifest`);
      assert(r.headers.get('content-type')?.includes('manifest+json'), 'content-type do manifesto');
      const h = await fetch(`${BASE}/portal`);
      const need = ['content-security-policy', 'x-frame-options', 'strict-transport-security', 'x-content-type-options', 'referrer-policy', 'permissions-policy'];
      const miss = need.filter((n) => !h.headers.get(n));
      assert(!miss.length, `faltam ${miss}`);
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript nas telas', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    const log = [];
    const go = async (label, p) => { const { error, data } = await p; log.push(`${error ? '✗' : '✓'} ${label}${error ? ' ' + error.message : ''}${Array.isArray(data) ? ` (${data.length})` : ''}`); };
    if (state.users.length) {
      await go('downloads', admin.from('download_events').delete().in('user_id', state.users).select('id'));
      await go('notificações', admin.from('notifications').delete().in('user_id', state.users).select('id'));
      await go('registro de entrega', admin.from('notification_deliveries').delete().in('user_id', state.users).select('id'));
      await go('preferências', admin.from('notification_preferences').delete().in('user_id', state.users).select('user_id'));
    }
    if (state.documents.length) {
      await go('audiências', admin.from('content_audiences').delete().in('content_id', state.documents).select('id'));
      await go('documentos', admin.from('documents').delete().in('id', state.documents).select('id'));
    }
    if (state.users.length) await go('memberships', admin.from('memberships').delete().in('user_id', state.users).select('id'));
    for (const u of state.users) { const { error } = await admin.auth.admin.deleteUser(u); log.push(`${error ? '✗' : '✓'} usuário ${u.slice(0, 8)} ${error?.message ?? ''}`); }
    if (state.franchises.length) await go('franquias', admin.from('franchises').delete().in('id', state.franchises).select('id'));
    const left = {
      franquias: (await admin.from('franchises').select('id').like('name', `${T}%`)).data?.length,
      documentos: (await admin.from('documents').select('id').like('title', `${T}%`)).data?.length,
      perfis: (await admin.from('profiles').select('id').like('full_name', `${T}%`)).data?.length,
    };
    console.log('\nLimpeza:\n ' + log.join('\n ') + '\nRestante:', JSON.stringify(left));
    fs.writeFileSync(path.join(OUT, 'relatorio.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, limpeza: log, restante: left }, null, 1));
    const fails = results.filter((r) => !r.ok);
    console.log(`\nHomologação P9: ${results.length - fails.length}/${results.length} passos ok`);
    process.exit(fails.length ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
