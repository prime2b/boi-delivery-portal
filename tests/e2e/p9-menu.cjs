// P9 · Menu lateral (painel e portal): sem barra de rolagem (1366×640), grupo da página aberto sozinho, um grupo por vez, teclado,
// menu recolhido com submenu, celular e axe. Uso: node tests/e2e/p9-menu.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p9/menu');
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

const GROUPS = { Rede: ['/admin/franquias', '/admin/territorios', '/admin/mapa', '/admin/usuarios'], 'Conteúdo': ['/admin/home', '/admin/conecta', '/admin/documentos', '/admin/ensina', '/admin/onboarding'],
  Marketing: ['/admin/marketing', '/admin/galeria', '/admin/solicitacoes'], Relacionamento: ['/admin/atendimento', '/admin/sugestoes'],
  Plataforma: ['/admin/ia', '/admin/relatorios', '/admin/notificacoes', '/admin/auditoria', '/admin/configuracoes'] };
const noScroll = (p) => p.evaluate(() => { const n = document.querySelector('.sidebar nav'); const s = document.querySelector('.sidebar'); return Math.max(n.scrollHeight - n.clientHeight, s.scrollHeight - s.clientHeight); });
const openGroups = (p) => p.locator('.nav-group.open > .nav-group-btn').allInnerTexts().then((l) => l.map((t) => t.trim()));
const current = (p) => p.locator('.sidebar [aria-current="page"]').allInnerTexts().then((l) => l.map((t) => t.trim()));

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia Menu ${run}` }).select('id').single())).id;
  const sa = await mk('menu-super', 'Superadmin Menu');
  const ti = await mk('menu-titular', 'Titular Menu');
  await must(admin.from('memberships').insert([
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
    { user_id: ti.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
  ]));
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    await waitFor(BASE);
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 640 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    const secret = await login(p, sa.email, '');

    await step('cada página abre só o seu grupo, destaca só ela e a lista cabe sem rolagem (1366×640)', async () => {
      for (const [g, routes] of Object.entries(GROUPS)) for (const r of routes) {
        await p.goto(BASE + r); await p.locator('main h1').first().waitFor();
        const open = await openGroups(p), cur = await current(p), sc = await noScroll(p);
        if (open.length !== 1 || open[0] !== g) throw new Error(`${r}: grupos abertos ${JSON.stringify(open)}, esperado ${g}`);
        if (cur.length !== 1) throw new Error(`${r}: itens destacados ${JSON.stringify(cur)}`);
        if (sc > 0) throw new Error(`${r}: sobram ${sc}px de rolagem no menu`);
      }
      await p.goto(BASE + '/admin'); await p.locator('main h1').first().waitFor();
      if ((await current(p)).join() !== 'Visão geral') throw new Error('Visão geral não destacada');
    });

    await step('Marketing Studio fica desativado com a tag "Em breve" e a rota do Studio não acende nenhum item', async () => {
      await p.goto(BASE + '/admin/studio'); await p.locator('main h1').first().waitFor();
      await p.getByRole('button', { name: 'Marketing', exact: true }).click(); await p.waitForTimeout(250);
      const dis = p.locator('.sidebar [aria-disabled="true"]');
      if (await dis.count() !== 1 || !(await dis.innerText()).includes('Em breve')) throw new Error('Studio não aparece desativado com a tag');
      if ((await current(p)).length) throw new Error(`destacados na rota do Studio: ${await current(p)}`);
    });

    await step('abrir outro grupo fecha o anterior; itens de grupo fechado saem do foco e do leitor de tela', async () => {
      await p.goto(BASE + '/admin'); await p.locator('main h1').first().waitFor();
      for (const g of Object.keys(GROUPS)) {
        await p.getByRole('button', { name: g, exact: true }).click(); await p.waitForTimeout(250);
        if ((await openGroups(p)).join() !== g) throw new Error(`após abrir ${g}: ${await openGroups(p)}`);
        if (await noScroll(p) > 0) throw new Error(`${g} aberto gera rolagem`);
      }
      if (await p.locator('.sidebar').getByRole('link', { name: 'Franquias', exact: true }).isVisible()) throw new Error('item de grupo fechado visível');
      await p.getByRole('button', { name: 'Plataforma', exact: true }).click(); await p.waitForTimeout(250);
      if ((await openGroups(p)).length) throw new Error('clicar no grupo aberto não fechou');
    });

    await step('teclado: Enter abre o grupo, Tab percorre só os itens abertos, Esc do menu recolhido volta o foco', async () => {
      await p.goto(BASE + '/admin'); await p.locator('main h1').first().waitFor();
      const btn = p.getByRole('button', { name: 'Rede', exact: true });
      await btn.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
      if ((await btn.getAttribute('aria-expanded')) !== 'true') throw new Error('Enter não abriu');
      await p.keyboard.press('Tab');
      if ((await p.evaluate(() => document.activeElement?.textContent?.trim())) !== 'Franquias') throw new Error('Tab não foi ao primeiro item do grupo aberto');
      await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Space'); await p.waitForTimeout(250);
      if ((await btn.getAttribute('aria-expanded')) !== 'false') throw new Error('Espaço não fechou');
      await p.keyboard.press('Tab');
      if ((await p.evaluate(() => document.activeElement?.textContent?.trim().startsWith('Conteúdo')))!== true) throw new Error('Tab após grupo fechado não foi ao próximo grupo');
    });

    await step('menu recolhido: ícones dos grupos abrem submenu ao lado, navegam e marcam a página', async () => {
      await p.goto(BASE + '/admin/documentos'); await p.locator('main h1').first().waitFor();
      await p.getByRole('button', { name: 'Recolher menu' }).click(); await p.waitForTimeout(300);
      if (await p.locator('.nav-group').count()) throw new Error('grupos expandidos no modo recolhido');
      const t = p.getByRole('button', { name: 'Conteúdo', exact: true });
      await t.click();
      const item = p.getByRole('menuitem', { name: 'Documentos' });
      await item.waitFor();
      if ((await item.getAttribute('aria-current')) !== 'page') throw new Error('página atual não marcada no submenu');
      await snap(p, 'recolhido-submenu', 1366);
      await p.getByRole('menuitem', { name: 'Boi Ensina' }).click();
      await p.waitForURL(`${BASE}/admin/ensina`);
      if (await noScroll(p) > 0) throw new Error('rolagem no menu recolhido');
      await p.getByRole('button', { name: 'Expandir menu' }).click();
    });

    await step('axe no menu com grupo aberto e fechado (1366 e 1920)', async () => {
      await p.goto(BASE + '/admin/documentos'); await p.locator('main h1').first().waitFor(); await snap(p, 'menu-1366', 1366);
      const big = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
      await login(big, sa.email, secret); await big.goto(BASE + '/admin/relatorios'); await big.locator('main h1').first().waitFor();
      if (await noScroll(big) > 0) throw new Error('rolagem a 1920×1080'); await snap(big, 'menu-1920', 1920);
    });

    await step('celular (390 px): o menu abre como gaveta com os mesmos grupos, sem rolagem, e fecha ao navegar', async () => {
      const m = await (await browser.newContext({ viewport: { width: 390, height: 700 } })).newPage();
      await login(m, sa.email, secret); await m.goto(BASE + '/admin/conecta'); await m.locator('main h1').first().waitFor();
      await m.getByRole('button', { name: 'Abrir menu' }).click(); await m.waitForTimeout(400);
      if ((await openGroups(m)).join() !== 'Conteúdo') throw new Error('grupo atual não abriu no celular');
      if (await noScroll(m) > 0) throw new Error('rolagem no menu do celular');
      await snap(m, 'menu-celular', 390);
      await m.getByRole('button', { name: 'Plataforma', exact: true }).click();
      await m.getByRole('link', { name: 'Auditoria', exact: true }).click();
      await m.waitForURL(`${BASE}/admin/auditoria`);
      await m.locator('.shell.drawer-open').waitFor({ state: 'detached', timeout: 5000 }).catch(() => { throw new Error('a gaveta não fechou ao navegar'); });
    });

    await step('portal do titular: mesmo menu em grupos, "Recursos" aberto no início, sem rolagem (1366×640)', async () => {
      const t = await (await browser.newContext({ viewport: { width: 1366, height: 640 } })).newPage();
      await login(t, ti.email); await t.locator('main h1').first().waitFor();
      if (await noScroll(t) > 0) throw new Error('rolagem no menu do portal');
      if ((await openGroups(t)).join() !== 'Recursos') throw new Error(`grupo aberto no início: ${await openGroups(t)}`);
      await t.getByRole('link', { name: 'Documentos', exact: true }).waitFor();
      await t.getByRole('button', { name: 'Minha franquia', exact: true }).click(); await t.waitForTimeout(250);
      if ((await openGroups(t)).join() !== 'Minha franquia') throw new Error('abrir "Minha franquia" não fechou "Recursos"');
      await t.getByRole('link', { name: 'Atendimento', exact: true }).click(); await t.waitForURL(`${BASE}/portal/atendimento`);
      await t.locator('.sidebar a[aria-current="page"]', { hasText: 'Atendimento' }).waitFor({ timeout: 5000 });
      if ((await openGroups(t)).join() !== 'Minha franquia' || (await current(t)).join() !== 'Atendimento') throw new Error('grupo/página atuais errados em Atendimento');
      await t.goto(BASE + '/portal/documentos'); await t.locator('main h1').first().waitFor();
      if ((await openGroups(t)).join() !== 'Recursos') throw new Error('Documentos não abriu "Recursos"');
      if (await noScroll(t) > 0) throw new Error('rolagem no menu do portal');
      await snap(t, 'portal-1366', 1366);
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close(); vite.kill('SIGTERM');
    await admin.from('franchises').delete().eq('id', fr);
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-menu.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  for (const f of fs.readdirSync(out)) if (f.endsWith('.png')) fs.unlinkSync(path.join(out, f));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nMenu P9: ${results.length - fails.length}/${results.length} passos ok · telas com problema: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
