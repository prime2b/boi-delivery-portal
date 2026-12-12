// E2E da P9 no navegador: Relatórios, Configurações (teste de conexão no provedor FALSO, só teste), histórico de
// notificações, busca global pelo teclado no cabeçalho, preferências de notificação no perfil e manifesto do PWA.
// Telas a 1440 e 360 com axe e checagem de rolagem horizontal.
// Uso: node tests/e2e/p9.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p9/capturas');
const BASE = 'http://127.0.0.1:5173';
const run = Math.random().toString(36).slice(2, 7);
const PASSWORD = 'E2eTeste2026Seguro';
const results = [];
const axeReport = [];

function localEnv() {
  const txt = execSync('npx supabase status -o env', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const env = Object.fromEntries(txt.split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')]; }));
  if (!/127\.0\.0\.1/.test(env.API_URL)) throw new Error('Somente stack local');
  return env;
}
const step = async (name, fn) => {
  try { await fn(); results.push({ name, ok: true }); console.log('✓', name); }
  catch (e) { results.push({ name, ok: false, error: String(e.message || e).slice(0, 400) }); console.log('✗', name, '\n ', String(e.message || e).slice(0, 400)); }
};
async function waitFor(url, ms = 60000) {
  const t = Date.now();
  while (Date.now() - t < ms) { try { if ((await fetch(url)).ok) return; } catch { /* aguarda */ } await new Promise((r) => setTimeout(r, 500)); }
  throw new Error(`Timeout aguardando ${url}`);
}
async function snap(page, name, width) {
  fs.mkdirSync(out, { recursive: true });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, `${name}-${width}.png`), fullPage: true });
  await page.addScriptTag({ path: path.join(root, 'node_modules/axe-core/axe.min.js') });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((x) => `${x.id}(${x.impact})x${x.nodes.length}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  axeReport.push({ tela: name, largura: width, violacoes: v, rolagemHorizontalPx: overflow });
}
async function login(page, email, mfaSecret) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar no portal' }).click();
  if (mfaSecret !== undefined) {
    await page.waitForURL(`${BASE}/mfa`);
    let secret = mfaSecret;
    if (!secret) { await page.getByRole('img', { name: /QR code/ }).waitFor(); secret = (await page.locator('code').innerText()).trim(); }
    await page.getByLabel('Código de 6 dígitos').fill(authenticator.generate(secret));
    await page.getByRole('button', { name: /Verificar e continuar/ }).click();
    await page.waitForURL(`${BASE}/admin`);
    return secret;
  }
  await page.waitForURL(`${BASE}/portal`);
  return null;
}

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia E2E P9 ${run}` }).select('id').single())).id;
  const sa = await mk('p9-super', 'Superadmin P9');
  const ti = await mk('p9-titular', 'Titular P9');
  await must(admin.from('memberships').insert([
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
    { user_id: ti.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
  ]));
  const doc = (await must(admin.from('documents').insert({ title: `Guia Capivara ${run}`, description: 'Procedimentos de abertura da loja' }).select('id').single())).id;
  const ver = (await must(admin.from('document_versions').insert({ document_id: doc, version: 1, storage_path: `${doc}/v1/g.pdf`, file_name: 'g.pdf', mime: 'application/pdf', size_bytes: 10 }).select('id').single())).id;
  await must(admin.from('content_audiences').insert({ content_type: 'document', content_id: doc, kind: 'franchise', target_id: fr }));
  await must(admin.from('documents').update({ status: 'published', published_at: new Date().toISOString(), current_version_id: ver }).eq('id', doc));

  const fake = spawn('node', ['tests/fixtures/fake-openai.mjs', '54399'], { cwd: root, stdio: 'ignore' });
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  let saSecret = '';
  try {
    await waitFor(BASE);
    const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const sp = await sctx.newPage();
    sp.on('pageerror', (e) => errors.push(e.message));
    const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const tp = await tctx.newPage();
    tp.on('pageerror', (e) => errors.push(e.message));

    await step('superadmin abre Relatórios com dados reais do período', async () => {
      saSecret = await login(sp, sa.email, '');
      await sp.getByRole('button', { name: 'Plataforma' }).click(); // o menu do painel agrupa os itens
      await sp.getByRole('link', { name: 'Relatórios', exact: true }).click();
      await sp.getByRole('heading', { name: 'Uso e ativação' }).waitFor();
      await sp.getByRole('heading', { name: /Custos e falhas/ }).waitFor();
      await snap(sp, 'relatorios', 1440);
    });

    await step('Configurações mostra integrações e testa a conexão sem expor chaves', async () => {
      await sp.getByRole('link', { name: 'Configurações', exact: true }).click();
      await sp.getByRole('heading', { name: 'Integrações' }).waitFor();
      await sp.getByRole('button', { name: 'Testar conexões' }).click();
      await sp.getByText(/espondeu em \d+ ms/).first().waitFor({ timeout: 15000 });
      const html = await sp.content();
      const envTxt = fs.readFileSync(path.join(root, 'supabase/functions/.env'), 'utf8');
      for (const v of envTxt.split('\n').map((l) => l.split('=').slice(1).join('=')).filter((v) => v.length >= 8)) if (html.includes(v)) throw new Error('valor de segredo na tela');
      await snap(sp, 'configuracoes', 1440);
    });

    await step('painel de notificações mostra canais e histórico', async () => {
      await sp.goto(`${BASE}/admin/notificacoes`);
      await sp.getByRole('heading', { name: 'Canais' }).waitFor();
      await sp.getByRole('heading', { name: 'Histórico de entrega' }).waitFor();
      await sp.getByText('Caixa de entrada do portal').waitFor();
      await snap(sp, 'admin-notificacoes', 1440);
    });

    await step('titular busca pelo cabeçalho e abre o documento só com o teclado', async () => {
      await login(tp, ti.email);
      const box = tp.getByRole('combobox', { name: /Buscar documentos/ });
      await box.focus();
      await tp.keyboard.type(`capivara ${run}`);
      await tp.getByRole('option', { name: new RegExp(`Guia Capivara ${run}`) }).waitFor();
      await snap(tp, 'busca', 1440);
      await tp.keyboard.press('ArrowDown');
      await tp.keyboard.press('Enter');
      await tp.waitForURL(`${BASE}/portal/documentos/${doc}`);
    });

    await step('busca sem resultado informa claramente', async () => {
      const box = tp.getByRole('combobox', { name: /Buscar documentos/ });
      await box.fill(`inexistente-${run}`);
      await tp.getByText('Nenhum resultado para esta busca.').first().waitFor();
      await box.press('Escape');
    });

    await step('titular desliga campanhas no perfil e a preferência é gravada', async () => {
      await tp.goto(`${BASE}/portal/perfil`);
      const cb = tp.getByRole('checkbox', { name: 'Campanhas e templates do Studio' });
      await cb.waitFor();
      if (!(await cb.isChecked())) throw new Error('deveria nascer ligado');
      await cb.uncheck();
      for (let i = 0; i < 20; i++) {
        const { data, error } = await admin.from('notification_preferences').select('inbox_enabled').eq('user_id', ti.id).eq('category', 'marketing').maybeSingle();
        if (error) throw error;
        if (data && data.inbox_enabled === false) break;
        if (i === 19) throw new Error('preferência não gravada');
        await new Promise((r) => setTimeout(r, 250));
      }
      await tp.reload();
      if (await tp.getByRole('checkbox', { name: 'Campanhas e templates do Studio' }).isChecked()) throw new Error('preferência não persistiu');
      await snap(tp, 'perfil-notificacoes', 1440);
    });

    await step('manifesto do PWA e ícones respondem', async () => {
      const m = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
      if (m.display !== 'standalone' || m.start_url !== '/portal') throw new Error('manifesto inesperado');
      for (const i of m.icons) if (!(await fetch(`${BASE}${i.src}`)).ok) throw new Error(`ícone ausente ${i.src}`);
      const link = await tp.locator('link[rel="manifest"]').getAttribute('href');
      if (link !== '/manifest.webmanifest') throw new Error('index sem link do manifesto');
    });

    await step('360 px: busca, perfil, relatórios e configurações', async () => {
      const xt = await (await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' })).newPage();
      xt.on('pageerror', (e) => errors.push(e.message));
      await login(xt, ti.email);
      await xt.getByRole('combobox', { name: /Buscar documentos/ }).fill(`capivara ${run}`);
      await xt.getByRole('option', { name: new RegExp(`Guia Capivara ${run}`) }).waitFor();
      await snap(xt, 'busca', 360);
      await xt.goto(`${BASE}/portal/perfil`);
      await xt.getByRole('heading', { name: /Notificações/ }).waitFor();
      await snap(xt, 'perfil-notificacoes', 360);
      const xs = await (await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' })).newPage();
      xs.on('pageerror', (e) => errors.push(e.message));
      await login(xs, sa.email, saSecret);
      await xs.goto(`${BASE}/admin/relatorios`);
      await xs.getByRole('heading', { name: 'Uso e ativação' }).waitFor();
      await snap(xs, 'relatorios', 360);
      await xs.goto(`${BASE}/admin/configuracoes`);
      await xs.getByRole('heading', { name: 'Integrações' }).waitFor();
      await snap(xs, 'configuracoes', 360);
      await xs.goto(`${BASE}/admin/notificacoes`);
      await xs.getByRole('heading', { name: 'Canais' }).waitFor();
      await snap(xs, 'admin-notificacoes', 360);
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
    fake.kill('SIGTERM');
    await admin.from('documents').delete().eq('id', doc);
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-e2e.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nE2E P9: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
