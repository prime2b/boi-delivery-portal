// E2E da P7 no navegador: colaboradora envia sugestão privada com anexo; titular da mesma franquia não a vê;
// gestor tria (responsável, prioridade, nota interna, resposta, status com justificativa); autora acompanha.
// Uso: node tests/e2e/p7.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p7/capturas');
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
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia P7 ${run}`, city: 'Campinas', state: 'SP' }).select('id').single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const col = await mk('p7-equipe', 'Colaboradora P7');
  const tit = await mk('p7-titular', 'Titular P7');
  const ge = await mk('p7-gestor', `Gestor P7 ${run}`);
  await must(admin.from('memberships').insert([
    { user_id: col.id, franchise_id: fr, role_id: await roleId('equipe'), status: 'active' },
    { user_id: tit.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
    { user_id: ge.id, franchise_id: null, role_id: await roleId('gestor'), status: 'active' },
  ]));
  const pdfFile = path.join(require('node:os').tmpdir(), `ideia-${run}.pdf`);
  fs.writeFileSync(pdfFile, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const title = `Kit churrasco de fim de ano ${run}`;

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    await waitFor(BASE);
    const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const cp = await cctx.newPage();
    cp.on('pageerror', (e) => errors.push(e.message));
    const actx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const ap = await actx.newPage();
    ap.on('pageerror', (e) => errors.push(e.message));
    let url = '';

    await step('colaboradora vê o estado vazio e envia sugestão com anexo pelo menu', async () => {
      await login(cp, col.email);
      await cp.getByRole('button', { name: 'Minha franquia', exact: true }).click(); // o menu agrupa os itens
      await cp.getByRole('link', { name: 'Sugestões' }).click();
      await cp.getByText('Nenhuma sugestão enviada').waitFor();
      await snap(cp, 'sugestoes-vazio', 1440);
      await cp.getByRole('button', { name: 'Nova sugestão' }).click();
      await cp.getByLabel('Categoria').selectOption({ label: 'Produto e cardápio' });
      await cp.getByLabel('Título').fill(title);
      await cp.getByLabel('Descrição').fill('Montar um kit com cortes, carvão e sal grosso para dezembro.');
      await cp.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'ideia.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(pdfFile) });
      await snap(cp, 'sugestao-nova', 1440);
      await cp.getByRole('button', { name: 'Enviar sugestão' }).click();
      await cp.waitForURL(/\/portal\/sugestoes\/[0-9a-f-]{36}$/);
      url = cp.url();
      await cp.getByText('ideia.pdf').waitFor();
      await cp.getByText('Recebida').first().waitFor();
    });

    await step('titular da mesma franquia não vê a sugestão (lista e URL direta)', async () => {
      const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      const tp = await tctx.newPage();
      await login(tp, tit.email);
      await tp.goto(`${BASE}/portal/sugestoes`);
      await tp.getByText('Nenhuma sugestão enviada').waitFor();
      await tp.goto(url);
      await tp.getByText('Sugestão indisponível').waitFor();
      await tctx.close();
    });

    await step('gestor (MFA) recebe notificação e encontra a sugestão na fila', async () => {
      await login(ap, ge.email, '');
      await ap.goto(`${BASE}/admin/notificacoes`).catch(() => {});
      await ap.goto(`${BASE}/admin/sugestoes`);
      await ap.getByText('aguardando triagem').waitFor();
      await ap.getByRole('link', { name: title }).waitFor();
      await snap(ap, 'admin-sugestoes', 1440);
      const n = await must(admin.from('notifications').select('title').eq('user_id', ge.id).like('title', 'Nova sugestão #%'));
      if (!n.length) throw new Error('gestor não foi notificado');
    });

    await step('gestor atribui, prioriza, registra nota interna, responde e muda o status com justificativa', async () => {
      await ap.getByRole('link', { name: title }).click();
      await ap.locator(`#sg-a option[value="${ge.id}"]`).waitFor({ state: 'attached' });
      await ap.waitForFunction(() => !document.querySelector('#sg-a')?.disabled);
      await ap.getByLabel('Responsável').selectOption(ge.id);
      await ap.waitForFunction(() => document.querySelector('#sg-a')?.value && !document.querySelector('#sg-a')?.disabled);
      await ap.getByLabel('Prioridade').selectOption('alta');
      await ap.waitForFunction(() => document.querySelector('#sg-p')?.value === 'alta' && !document.querySelector('#sg-p')?.disabled);
      const assigned = await must(admin.from('suggestions').select('assignee_id').eq('title', title).single());
      if (assigned.assignee_id !== ge.id) throw new Error('atribuição não gravada');
      await ap.getByLabel('Responder ao autor').fill('NOTA INTERNA: validar fornecedor de carvão.');
      await ap.getByLabel('Nota interna (invisível ao autor)').check();
      await ap.getByRole('button', { name: 'Enviar' }).click();
      await ap.getByText('NOTA INTERNA: validar fornecedor de carvão.').waitFor();
      await ap.getByLabel('Responder ao autor').fill('Obrigado! Qual seria o preço-alvo do kit?');
      await ap.getByRole('button', { name: 'Enviar' }).click();
      await ap.getByText('Obrigado! Qual seria o preço-alvo do kit?').waitFor();
      await ap.getByRole('button', { name: 'Alterar status' }).click();
      await ap.getByLabel('Novo status').selectOption('em_analise');
      await ap.getByLabel('Justificativa').fill('Vamos avaliar com compras e marketing.');
      await ap.getByRole('button', { name: 'Salvar status' }).click();
      await ap.getByText('Justificativa:').waitFor();
      await snap(ap, 'admin-sugestao', 1440);
    });

    await step('autora vê status, justificativa e resposta, sem nota interna nem prioridade; complementa', async () => {
      await cp.goto(url);
      await cp.getByText('Vamos avaliar com compras e marketing.').waitFor();
      await cp.getByText('Obrigado! Qual seria o preço-alvo do kit?').waitFor();
      if (await cp.getByText('NOTA INTERNA').count()) throw new Error('nota interna visível à autora');
      if (await cp.getByText('Prioridade').count()) throw new Error('prioridade visível à autora');
      await cp.getByLabel('Complementar sugestão').fill('Algo entre R$ 150 e R$ 180.');
      await cp.getByRole('button', { name: 'Enviar' }).click();
      await cp.getByText('Algo entre R$ 150 e R$ 180.').waitFor();
      await snap(cp, 'sugestao-detalhe', 1440);
    });

    await step('autora foi notificada (status e resposta) com link autorizado', async () => {
      await cp.goto(`${BASE}/portal/notificacoes`);
      await cp.getByText(/Sugestão #\d+: em análise/).first().waitFor();
      await cp.getByText(/Resposta à sua sugestão #\d+/).first().waitFor();
    });

    await step('gestor encerra como não aprovada; autora não consegue mais complementar', async () => {
      await ap.reload();
      await ap.getByRole('button', { name: 'Alterar status' }).click();
      await ap.getByLabel('Novo status').selectOption('nao_aprovada');
      await ap.getByLabel('Justificativa').fill('Não cabe na logística deste ano.');
      await ap.getByRole('button', { name: 'Salvar status' }).click();
      await ap.getByText('Não cabe na logística deste ano.').waitFor();
      await cp.goto(url);
      await cp.getByText('Sugestão encerrada. Se tiver uma ideia nova, envie outra sugestão.').waitFor();
    });

    const mctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const mp = await mctx.newPage();
    await step('mobile 360: lista e detalhe da sugestão', async () => {
      await login(mp, col.email);
      await mp.goto(`${BASE}/portal/sugestoes`); await mp.getByRole('link', { name: title }).waitFor(); await snap(mp, 'sugestoes', 360);
      await mp.goto(url); await mp.getByText('Não cabe na logística deste ano.').waitFor(); await snap(mp, 'sugestao-detalhe', 360);
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-e2e.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nE2E P7: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
