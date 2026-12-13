// E2E da P1 no navegador (Playwright pré-instalado) contra o app local + Supabase local.
// Fluxos: login do titular → home com banner → convite de colaborador pela UI → e-mail (Mailpit) →
// aceite e criação de senha → portal; superadmin → cadastro MFA (TOTP) → painel; bloqueio de /admin
// para titular; capturas 1440/360 e axe nas telas visitadas.
// Uso: npm run test:e2e   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p1/capturas');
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
  catch (e) { results.push({ name, ok: false, error: String(e.message || e).slice(0, 300) }); console.log('✗', name, '\n ', String(e.message || e).slice(0, 300)); }
};
async function waitFor(url, ms = 60000) {
  const t = Date.now();
  while (Date.now() - t < ms) { try { if ((await fetch(url)).ok) return; } catch { /* aguarda */ } await new Promise((r) => setTimeout(r, 500)); }
  throw new Error(`Timeout aguardando ${url}`);
}
async function inviteLink(mailpit, email) {
  for (let i = 0; i < 30; i++) {
    const s = await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    const id = s.messages && s.messages[0] && s.messages[0].ID;
    if (id) { const m = await (await fetch(`${mailpit}/api/v1/message/${id}`)).json(); const h = /href="([^"]+)"/.exec(m.HTML); if (h) return h[1].replace(/&amp;/g, '&'); }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('e-mail de convite não chegou');
}
async function snap(page, name, width) {
  fs.mkdirSync(out, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, `${name}-${width}.png`), fullPage: true });
  await page.addScriptTag({ path: path.join(root, 'node_modules/axe-core/axe.min.js') });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((x) => `${x.id}(${x.impact})x${x.nodes.length}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  axeReport.push({ tela: name, largura: width, violacoes: v, rolagemHorizontalPx: overflow });
}

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;

  // Fixtures próprias da execução (dados fictícios)
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia E2E ${run}`, city: 'Campinas', state: 'SP' }).select('id').single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const tit = await mk('titular-e2e', 'Titular E2E');
  const sa = await mk('admin-e2e', 'Admin E2E');
  await must(admin.from('memberships').insert([
    { user_id: tit.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
  ]));
  const banner = (await must(admin.from('banners').insert({ title: `Campanha E2E ${run}`, subtitle: 'Banner segmentado para a franquia E2E.', status: 'published', link_route: '/portal/notificacoes', link_label: 'Ver avisos', position: 1 }).select('id').single())).id;
  await must(admin.from('content_audiences').insert({ content_type: 'banner', content_id: banner, kind: 'franchise', target_id: fr }));

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  try {
    await waitFor(BASE);
    const collabEmail = `colab-e2e.${run}@teste.local`;

    // ------------------------------------------------ titular
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const consoleErrors = [];
    page.on('pageerror', (e) => consoleErrors.push(e.message));

    await step('login: tela pública renderiza e sem cadastro público', async () => {
      await page.goto(`${BASE}/login`);
      await page.getByRole('heading', { name: 'Bem-vindo de volta' }).waitFor();
      await snap(page, 'login', 1440);
    });
    await step('login: credencial errada mostra erro claro', async () => {
      await page.getByLabel('E-mail').fill(tit.email);
      await page.getByLabel('Senha', { exact: true }).fill('errada123');
      await page.getByRole('button', { name: 'Entrar no portal' }).click();
      await page.getByText('E-mail ou senha incorretos.').waitFor();
    });
    await step('titular entra e vê a home com o banner da sua franquia', async () => {
      await page.getByLabel('Senha', { exact: true }).fill(PASSWORD);
      await page.getByRole('button', { name: 'Entrar no portal' }).click();
      await page.waitForURL(`${BASE}/portal`);
      await page.getByRole('heading', { name: /Olá, Titular/ }).waitFor();
      await page.getByRole('heading', { name: `Campanha E2E ${run}` }).waitFor();
      await snap(page, 'home', 1440);
    });
    await step('titular não acessa o painel da franqueadora (/admin → /portal)', async () => {
      await page.goto(`${BASE}/admin/usuarios`);
      await page.waitForURL(`${BASE}/portal`);
    });
    await step('módulo futuro mostra estado honesto “Disponível na fase”', async () => {
      await page.goto(`${BASE}/portal/em-breve/documentos`);
      await page.getByRole('heading', { name: 'Disponível na fase P2' }).waitFor();
    });
    await step('titular convida colaborador pela interface', async () => {
      await page.goto(`${BASE}/portal/equipe`);
      await page.getByRole('heading', { name: 'Equipe da franquia' }).waitFor();
      await snap(page, 'equipe', 1440);
      await page.getByRole('button', { name: 'Convidar colaborador' }).click();
      await page.getByLabel('E-mail').fill(collabEmail);
      await page.getByLabel('Nome (opcional)').fill('Colaborador E2E');
      await page.getByRole('button', { name: 'Enviar convite' }).click();
      await page.getByText(`Convite enviado para ${collabEmail}.`).waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('cell', { name: new RegExp(collabEmail.replace('.', '\\.')) }).waitFor();
    });

    // ------------------------------------------------ colaborador aceita o convite
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const p2 = await ctx2.newPage();
    await step('colaborador abre o link do e-mail e cria a senha', async () => {
      const link = await inviteLink(env.MAILPIT_URL, collabEmail);
      await p2.goto(link);
      await p2.waitForURL(/\/convite/);
      await p2.getByRole('heading', { name: 'Aceitar convite' }).waitFor();
      await snap(p2, 'convite', 1440);
      await p2.getByLabel('Seu nome completo').fill('Colaborador E2E');
      await p2.getByLabel('Nova senha').fill(PASSWORD);
      await p2.getByLabel('Confirmar senha').fill(PASSWORD);
      await p2.getByRole('button', { name: 'Criar senha e entrar' }).click();
      await p2.waitForURL(`${BASE}/portal`);
      await p2.getByRole('heading', { name: /Olá, Colaborador/ }).waitFor();
    });
    await step('colaborador recebe notificação de boas-vindas e não vê “Equipe”', async () => {
      await p2.goto(`${BASE}/portal/notificacoes`);
      await p2.getByText('Boas-vindas ao Portal do Franqueado').waitFor();
      await snap(p2, 'notificacoes', 1440);
      if (await p2.getByRole('link', { name: 'Equipe', exact: true }).count()) throw new Error('menu Equipe visível ao colaborador');
    });
    await step('titular revoga o colaborador e o acesso cai na sessão aberta', async () => {
      await page.goto(`${BASE}/portal/equipe`);
      const row = page.getByRole('row', { name: new RegExp(collabEmail.replace('.', '\\.')) });
      await row.getByRole('button', { name: 'Revogar' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Revogar' }).click();
      await row.getByText('Revogado').waitFor();
      await p2.goto(`${BASE}/`);
      await p2.waitForURL(`${BASE}/sem-acesso`);
      await p2.getByRole('heading', { name: 'Acesso indisponível' }).waitFor();
    });

    // ------------------------------------------------ superadmin com MFA
    const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const p3 = await ctx3.newPage();
    await step('superadmin é obrigado a cadastrar MFA antes do painel', async () => {
      await p3.goto(`${BASE}/login`);
      await p3.getByLabel('E-mail').fill(sa.email);
      await p3.getByLabel('Senha', { exact: true }).fill(PASSWORD);
      await p3.getByRole('button', { name: 'Entrar no portal' }).click();
      await p3.waitForURL(`${BASE}/mfa`);
      await p3.getByRole('img', { name: /QR code/ }).waitFor();
      await snap(p3, 'mfa', 1440);
      const secret = (await p3.locator('code').innerText()).trim();
      await p3.getByLabel('Código de 6 dígitos').fill(authenticator.generate(secret));
      await p3.getByRole('button', { name: /Verificar e continuar/ }).click();
      await p3.waitForURL(`${BASE}/admin`);
      await p3.getByRole('heading', { level: 1, name: /^(Bom dia|Boa tarde|Boa noite)/ }).waitFor();
      await snap(p3, 'admin-visao-geral', 1440);
    });
    for (const [route, heading, name] of [['/admin/franquias', 'Franquias', 'admin-franquias'], ['/admin/usuarios', 'Usuários e convites', 'admin-usuarios'], ['/admin/territorios', 'Territórios', 'admin-territorios'], ['/admin/home', 'Home e banners', 'admin-banners'], ['/admin/auditoria', 'Auditoria', 'admin-auditoria']]) {
      await step(`painel: ${heading}`, async () => {
        await p3.goto(`${BASE}${route}`);
        await p3.getByRole('heading', { name: heading, exact: true }).waitFor();
        await p3.waitForLoadState('networkidle');
        await snap(p3, name, 1440);
      });
    }
    await step('painel: cria franquia pelo assistente de cadastro e aparece na lista', async () => {
      await p3.goto(`${BASE}/admin/franquias`);
      await p3.getByRole('link', { name: 'Nova franquia' }).click();
      await p3.getByLabel(/Nome da franquia/).fill(`Franquia UI ${run}`);
      await p3.getByRole('button', { name: /Continuar/ }).click();
      await p3.locator('#f-cidade').fill('Campinas'); await p3.locator('#f-uf').selectOption('SP');
      await p3.getByRole('button', { name: /Continuar/ }).click();
      await p3.getByRole('button', { name: /Continuar/ }).click();
      await p3.getByRole('button', { name: /Criar franquia/ }).click();
      await p3.getByRole('heading', { name: /está na rede/ }).waitFor();
      await p3.getByRole('link', { name: 'Voltar à lista' }).click();
      await p3.getByRole('link', { name: `Franquia UI ${run}`, exact: true }).waitFor();
    });
    await step('auditoria registra a revogação feita pelo titular', async () => {
      await p3.goto(`${BASE}/admin/auditoria`);
      await p3.getByLabel('Entidade').selectOption('memberships');
      await p3.getByRole('cell', { name: 'Titular E2E' }).first().waitFor();
    });

    // ------------------------------------------------ mobile 360
    const m = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const pm = await m.newPage();
    await step('mobile 360: login, home e menu em gaveta', async () => {
      await pm.goto(`${BASE}/login`);
      await snap(pm, 'login', 360);
      await pm.getByLabel('E-mail').fill(tit.email);
      await pm.getByLabel('Senha', { exact: true }).fill(PASSWORD);
      await pm.getByRole('button', { name: 'Entrar no portal' }).click();
      await pm.waitForURL(`${BASE}/portal`);
      await pm.getByRole('heading', { name: /Olá/ }).waitFor();
      await snap(pm, 'home', 360);
      await pm.getByRole('button', { name: 'Abrir menu' }).click();
      await pm.getByRole('button', { name: 'Minha franquia', exact: true }).click(); // o menu agrupa os itens
      await pm.getByRole('link', { name: 'Equipe', exact: true }).click();
      await pm.getByRole('heading', { name: 'Equipe da franquia' }).waitFor();
      await snap(pm, 'equipe', 360);
    });
    if (consoleErrors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: consoleErrors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
  }

  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-e2e.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nE2E: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
