// P9 · Acessibilidade: axe em todas as telas de lista do portal (titular) e do painel (superadmin) a 768 e 1024 px,
// sem rolagem horizontal, e fluxo só com teclado (pular para o conteúdo, menu, busca, abrir documento, perfil).
// Uso: node tests/e2e/p9-a11y.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p9/a11y');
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
const PORTAL = ['/portal', '/portal/notificacoes', '/portal/perfil', '/portal/equipe', '/portal/documentos', '/portal/marketing', '/portal/conecta',
  '/portal/atendimento', '/portal/oportunidades', '/portal/sugestoes', '/portal/ensina', '/portal/jornada', '/portal/ia', '/portal/studio', '/portal/brand-kit', '/portal/galeria', '/portal/solicitacoes', '/portal/solicitacoes/nova'];
const ADMIN = ['/admin', '/admin/franquias', '/admin/franquias/nova', '/admin/territorios', '/admin/mapa', '/admin/usuarios', '/admin/home', '/admin/auditoria', '/admin/notificacoes',
  '/admin/relatorios', '/admin/configuracoes', '/admin/documentos', '/admin/marketing', '/admin/conecta', '/admin/atendimento', '/admin/sugestoes',
  '/admin/ensina', '/admin/onboarding', '/admin/ia', '/admin/studio', '/admin/brand-kit', '/admin/galeria', '/admin/solicitacoes'];

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia A11y ${run}` }).select('id').single())).id;
  const sa = await mk('a11y-super', 'Superadmin A11y');
  const ti = await mk('a11y-titular', 'Titular A11y');
  await must(admin.from('memberships').insert([
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
    { user_id: ti.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
  ]));
  const doc = (await must(admin.from('documents').insert({ title: `Manual Teclado ${run}` }).select('id').single())).id;
  const ver = (await must(admin.from('document_versions').insert({ document_id: doc, version: 1, storage_path: `${doc}/v1/m.pdf`, file_name: 'm.pdf', mime: 'application/pdf', size_bytes: 10 }).select('id').single())).id;
  await must(admin.from('content_audiences').insert({ content_type: 'document', content_id: doc, kind: 'franchise', target_id: fr }));
  await must(admin.from('documents').update({ status: 'published', published_at: new Date().toISOString(), current_version_id: ver }).eq('id', doc));

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  let saSecret = '';
  const sweep = async (email, secret, list, width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    const s = await login(p, email, secret);
    for (const route of list) {
      await p.goto(`${BASE}${route}`);
      await p.locator('main h1').first().waitFor({ timeout: 15000 });
      await snap(p, route.replace(/\//g, '_').slice(1), width);
    }
    await ctx.close();
    return s;
  };
  try {
    await waitFor(BASE);
    await step('portal (titular) a 768 e 1024 px', async () => { for (const w of [768, 1024]) await sweep(ti.email, undefined, PORTAL, w); });
    await step('painel (superadmin) a 768 e 1024 px', async () => {
      saSecret = await sweep(sa.email, '', ADMIN, 768);
      await sweep(sa.email, saSecret, ADMIN, 1024);
    });

    await step('teclado: login, pular para o conteúdo, busca, documento e perfil sem mouse', async () => {
      const p = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(`${BASE}/login`);
      await p.getByLabel('E-mail').focus();
      await p.keyboard.type(ti.email); await p.keyboard.press('Tab');
      await p.keyboard.type(PASSWORD); await p.keyboard.press('Enter');
      await p.waitForURL(`${BASE}/portal`);
      await p.locator('main h1').first().waitFor();
      await p.keyboard.press('Tab');
      const first = await p.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.outerHTML.slice(0, 160));
      if (first !== 'Pular para o conteúdo') throw new Error(`primeiro foco: ${first}`);
      await p.keyboard.press('Enter');
      if (!(await p.evaluate(() => document.activeElement?.id === 'conteudo'))) throw new Error('pular para o conteúdo não moveu o foco');
      // Até a busca só com Shift+Tab, conferindo que cada parada tem foco visível.
      let reached = false;
      for (let i = 0; i < 60 && !reached; i++) {
        await p.keyboard.press('Shift+Tab'); // do conteúdo volta pelo cabeçalho
        const info = await p.evaluate(() => { const el = document.activeElement; const cs = el ? getComputedStyle(el) : null;
          return { html: el?.outerHTML.slice(0, 200), role: el?.getAttribute("role"), visible: !!cs && (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 || cs.boxShadow !== 'none') }; });
        if (!info.visible) throw new Error(`parada ${i} sem foco visível: ${info.html}`);
        reached = info.role === 'combobox';
      }
      if (!reached) throw new Error('busca não alcançada pelo teclado');
      await p.keyboard.type(`teclado ${run}`);
      await p.getByRole('option').first().waitFor();
      await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
      await p.waitForURL(`${BASE}/portal/documentos/${doc}`);
      await p.keyboard.press('Escape');
      await p.goto(`${BASE}/portal/perfil`);
      const cb = p.getByRole('checkbox', { name: 'Cursos novos e certificados' });
      await cb.focus(); await p.keyboard.press('Space');
      if (await cb.isChecked()) throw new Error('espaço não alternou a preferência');
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
    await admin.from('documents').delete().eq('id', doc);
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-a11y.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  for (const f of fs.readdirSync(out)) if (f.endsWith('.png')) fs.unlinkSync(path.join(out, f)); // só o relatório fica no repositório
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nA11y P9: ${results.length - fails.length}/${results.length} passos ok · telas com problema: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
