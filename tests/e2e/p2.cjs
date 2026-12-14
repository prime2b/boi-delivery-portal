// E2E da P2 no navegador: franqueadora publica documento, comunicado e campanha pelo painel;
// franqueado lê, confirma leitura, baixa e abre chamado; atendimento responde com nota interna.
// Uso: node tests/e2e/p2.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p2/capturas');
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
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia P2 ${run}`, city: 'Campinas', state: 'SP' }).select('id').single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const tit = await mk('p2-titular', 'Titular P2');
  const sa = await mk('p2-admin', 'Admin P2');
  await must(admin.from('memberships').insert([
    { user_id: tit.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
  ]));
  const pdfFile = path.join(require('node:os').tmpdir(), `manual-${run}.pdf`);
  fs.writeFileSync(pdfFile, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const pngFile = path.join(root, 'public/brand/icon-192.png');

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    await waitFor(BASE);
    const actx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const ap = await actx.newPage();
    ap.on('pageerror', (e) => errors.push(e.message));
    const docTitle = `Manual de operação ${run}`;
    const postTitle = `Comunicado oficial ${run}`;

    await step('admin entra com MFA', async () => { await login(ap, sa.email, ''); });

    await step('admin cria documento, envia versão com leitura obrigatória e publica para a franquia', async () => {
      await ap.goto(`${BASE}/admin/documentos`);
      await ap.getByRole('button', { name: 'Novo documento' }).click();
      await ap.getByLabel('Título').fill(docTitle);
      await ap.getByRole('button', { name: 'Criar' }).click();
      await ap.waitForURL(/\/admin\/documentos\/[0-9a-f-]{36}$/);
      await ap.getByRole('radio', { name: 'Franquias' }).check();
      await ap.getByRole('checkbox', { name: `Franquia P2 ${run}` }).check();
      await ap.getByRole('button', { name: 'Salvar', exact: true }).click();
      await ap.getByText('Dados e audiência salvos.').waitFor();
      await ap.getByLabel(/^Arquivo/).setInputFiles(pdfFile);
      await ap.getByLabel('Exigir confirmação de leitura').check();
      await ap.getByRole('button', { name: 'Enviar versão' }).click();
      await ap.getByText('Nova versão registrada').waitFor();
      await ap.getByRole('button', { name: 'Publicar' }).click();
      await ap.getByText('Versão publicada como vigente').waitFor();
      await snap(ap, 'admin-documento', 1440);
    });

    const ataTitle = `Ata de reunião – 10/12/2026 – Franquia P2 ${run}`;
    await step('admin cadastra ata de reunião da franquia (data, franquia e título sugerido), envia o arquivo e publica', async () => {
      await ap.goto(`${BASE}/admin/documentos`);
      await ap.getByRole('button', { name: 'Novo documento' }).click();
      await ap.getByLabel('Categoria').selectOption({ label: 'Ata de reunião' });
      await ap.getByLabel('Data da reunião').fill('2026-12-10');
      await ap.getByLabel('Reunião com').selectOption({ label: `Franquia P2 ${run}` });
      await ap.getByRole('button', { name: 'Criar' }).click();
      await ap.waitForURL(/\/admin\/documentos\/[0-9a-f-]{36}$/);
      await ap.getByRole('heading', { name: ataTitle, level: 1 }).waitFor();
      await ap.getByLabel(/^Arquivo/).setInputFiles(pdfFile);
      await ap.getByRole('button', { name: 'Enviar versão' }).click();
      await ap.getByText('Nova versão registrada').waitFor();
      await ap.getByRole('button', { name: 'Publicar' }).click();
      await ap.getByText('Versão publicada como vigente').waitFor();
      if ((await ap.getByLabel('Data da reunião').inputValue()) !== '2026-12-10') throw new Error('data da reunião não gravada');
    });

    await step('admin cria comunicado, envia, aprova e publica para toda a rede', async () => {
      await ap.goto(`${BASE}/admin/conecta/novo`);
      await ap.getByLabel('Título').fill(postTitle);
      await ap.getByLabel('Texto', { exact: true }).fill('Novo processo de credenciamento disponível a partir de hoje. Leia o manual atualizado.');
      await ap.getByLabel('Leitura obrigatória').check();
      await ap.getByRole('button', { name: /Salvar rascunho/ }).click();
      await ap.waitForURL(/\/admin\/conecta\/[0-9a-f-]{36}$/);
      await ap.getByRole('button', { name: 'Enviar para revisão' }).click();
      await ap.getByText('Enviado para revisão.').waitFor();
      await ap.getByRole('button', { name: 'Aprovar' }).click();
      await ap.getByText('Decisão registrada.').waitFor();
      await snap(ap, 'admin-conecta-aprovado', 1440);
      await ap.getByRole('button', { name: 'Publicar agora' }).click();
      await ap.getByText(/Publicação efetivada/).waitFor();
    });

    await step('admin cria campanha com peça e publica', async () => {
      await ap.goto(`${BASE}/admin/marketing`);
      await ap.getByRole('button', { name: 'Nova campanha' }).click();
      await ap.getByLabel('Título').fill(`Campanha P2 ${run}`);
      await ap.getByRole('button', { name: 'Criar' }).click();
      await ap.waitForURL(/\/admin\/marketing\/[0-9a-f-]{36}$/);
      await ap.getByLabel('Legendas sugeridas').fill('Carne fresca direto na sua porta. Peça pelo app!');
      await ap.getByRole('button', { name: 'Salvar', exact: true }).click();
      await ap.getByText('Campanha salva.').waitFor();
      await ap.getByLabel(/^Arquivo/).setInputFiles(pngFile);
      await ap.getByLabel('Nome da peça').fill('Post feed');
      await ap.getByRole('button', { name: 'Enviar peça' }).click();
      await ap.getByText('Peça adicionada.').waitFor();
      await ap.getByRole('button', { name: 'Publicar', exact: true }).click();
      await ap.getByText('Campanha publicada.').waitFor();
      await snap(ap, 'admin-campanha', 1440);
    });

    // ---------------------------------------------- franqueado
    const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
    const tp = await tctx.newPage();
    tp.on('pageerror', (e) => errors.push(e.message));
    await step('franqueado vê o comunicado na home e confirma leitura', async () => {
      await login(tp, tit.email);
      await tp.getByRole('link', { name: postTitle }).first().waitFor();
      await snap(tp, 'home-feed', 1440);
      await tp.getByRole('button', { name: 'Confirmar leitura' }).first().click();
      await tp.getByText('Leitura confirmada').first().waitFor();
    });
    await step('franqueado vê documento obrigatório, abre, baixa e confirma leitura', async () => {
      await tp.goto(`${BASE}/portal/documentos`);
      await tp.getByText('leitura(s) obrigatória(s) pendente(s)').waitFor();
      await snap(tp, 'documentos', 1440);
      await tp.getByRole('link', { name: docTitle }).click();
      const [popup] = await Promise.all([tctx.waitForEvent('page'), tp.getByRole('button', { name: 'Baixar arquivo' }).click()]);
      await popup.close();
      await tp.getByRole('button', { name: 'Confirmo que li esta versão' }).click();
      await tp.getByText('Leitura confirmada').waitFor();
      await snap(tp, 'documento-detalhe', 1440);
    });
    await step('franqueado vê a ata da sua franquia com a data da reunião e o filtro Ata de reunião', async () => {
      await tp.goto(`${BASE}/portal/documentos`);
      await tp.getByRole('button', { name: 'Ata de reunião', exact: true }).click();
      await tp.getByRole('link', { name: ataTitle }).waitFor();
      await tp.getByText('Reunião de 10/12/2026').waitFor();
      if (await tp.getByRole('link', { name: docTitle }).count()) throw new Error('filtro de categoria mostrou documento de outra categoria');
      await tp.getByRole('link', { name: ataTitle }).click();
      await tp.getByText('Data da reunião').waitFor();
    });
    await step('franqueado vê a campanha e a peça', async () => {
      await tp.goto(`${BASE}/portal/marketing`);
      await tp.getByRole('link', { name: `Campanha P2 ${run}` }).first().click();
      await tp.getByText('Post feed').waitFor();
      await tp.getByText('Carne fresca direto na sua porta').waitFor();
      await snap(tp, 'campanha-detalhe', 1440);
    });
    let ticketUrl = '';
    await step('franqueado abre chamado', async () => {
      await tp.goto(`${BASE}/portal/atendimento`);
      await tp.getByRole('button', { name: 'Abrir chamado' }).click();
      await tp.getByLabel('Categoria').selectOption({ label: 'Dúvida operacional (Suporte à rede)' });
      await tp.getByLabel('Prioridade').selectOption('alta');
      await tp.getByLabel('Assunto').fill(`Dúvida sobre credenciamento ${run}`);
      await tp.getByLabel('Descrição').fill('Qual documento devo pedir ao açougue?');
      await tp.getByRole('dialog').getByRole('button', { name: 'Abrir chamado' }).click();
      await tp.waitForURL(/\/portal\/atendimento\/[0-9a-f-]{36}$/);
      ticketUrl = tp.url();
      await tp.getByText('Qual documento devo pedir ao açougue?').waitFor();
    });

    await step('quem não é de uma franquia vê o botão desativado com o motivo (em vez de sumir)', async () => {
      await ap.goto(`${BASE}/portal/atendimento`);
      const b = ap.getByRole('button', { name: 'Abrir chamado' }); await b.waitFor();
      if (!(await b.isDisabled())) throw new Error('botão deveria estar desativado sem vínculo com franquia');
      await ap.getByText('Seu acesso não está vinculado a uma franquia.').waitFor();
    });

    await step('atendimento responde com nota interna e resposta pública', async () => {
      await ap.goto(`${BASE}/admin/atendimento`);
      await ap.getByRole('link', { name: `Dúvida sobre credenciamento ${run}` }).click();
      await ap.getByLabel('Responder').fill('NOTA INTERNA: conferir contrato do parceiro.');
      await ap.getByLabel('Nota interna (invisível ao franqueado)').check();
      await ap.getByRole('button', { name: 'Enviar' }).click();
      await ap.getByText('NOTA INTERNA: conferir contrato do parceiro.').waitFor();
      await ap.getByLabel('Responder').fill('Peça o CNPJ e o alvará sanitário.');
      await ap.getByRole('button', { name: 'Enviar' }).click();
      await ap.getByText('Peça o CNPJ e o alvará sanitário.').waitFor();
      await ap.getByLabel('Status').selectOption('resolvido');
      await ap.getByText('Resolvido').first().waitFor();
      await snap(ap, 'admin-chamado', 1440);
    });
    await step('franqueado vê a resposta, não vê a nota interna e avalia', async () => {
      await tp.goto(ticketUrl);
      await tp.getByText('Peça o CNPJ e o alvará sanitário.').waitFor();
      if (await tp.getByText('NOTA INTERNA').count()) throw new Error('nota interna visível ao franqueado');
      await tp.getByRole('radio', { name: '5 de 5' }).check({ force: true });
      await tp.getByRole('button', { name: 'Enviar avaliação' }).click();
      await tp.getByText('Sua nota:').waitFor();
      await snap(tp, 'chamado-detalhe', 1440);
    });
    await step('franqueado foi notificado (comunicado, documento, campanha e resposta)', async () => {
      await tp.goto(`${BASE}/portal/notificacoes`);
      for (const t of [`Leitura obrigatória: ${postTitle}`, `Leitura obrigatória: ${docTitle}`, `Nova campanha: Campanha P2 ${run}`, 'Resposta no chamado #']) await tp.getByText(t).first().waitFor();
    });

    const mctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const mp = await mctx.newPage();
    await step('mobile 360: home com feed, documentos e chamado', async () => {
      await login(mp, tit.email);
      await snap(mp, 'home-feed', 360);
      await mp.goto(`${BASE}/portal/documentos`); await mp.getByRole('heading', { name: 'Documentos' }).waitFor(); await snap(mp, 'documentos', 360);
      await mp.goto(ticketUrl); await mp.getByText('Peça o CNPJ').waitFor(); await snap(mp, 'chamado-detalhe', 360);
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
  console.log(`\nE2E P2: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
