// E2E da P3 no navegador: franqueadora monta curso (vídeo + legendas + avaliação) e modelo de onboarding pelo painel,
// atribui a jornada; franqueado assiste, conclui, faz a avaliação, recebe certificado e envia evidência; admin valida.
// Uso: node tests/e2e/p3.cjs   (requer `npm run db:start` e ffmpeg para gerar o vídeo sintético de teste)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p3/capturas');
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
  const frName = `Franquia P3 ${run}`;
  const fr = (await must(admin.from('franchises').insert({ name: frName, city: 'Sorocaba', state: 'SP' }).select('id').single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const tit = await mk('p3-titular', 'Titular P3');
  const sa = await mk('p3-admin', 'Admin P3');
  await must(admin.from('memberships').insert([
    { user_id: tit.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
  ]));
  // Mídia sintética de teste (rotulada): 3 s de padrão de cores + legenda WebVTT.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-e2e-'));
  const video = path.join(tmp, 'aula-teste.mp4');
  execSync(`ffmpeg -loglevel error -y -f lavfi -i testsrc=duration=3:size=640x360:rate=24 -pix_fmt yuv420p -c:v libx264 -movflags +faststart ${video}`);
  const vtt = path.join(tmp, 'legendas.vtt');
  fs.writeFileSync(vtt, 'WEBVTT\n\n00:00:00.000 --> 00:00:03.000\nVídeo sintético de teste do E2E.\n');
  const pdfFile = path.join(tmp, 'alvara.pdf');
  fs.writeFileSync(pdfFile, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const courseTitle = `Padrão de atendimento ${run}`;
  const tplName = `Jornada padrão ${run}`;

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    await waitFor(BASE);
    const actx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const ap = await actx.newPage();
    ap.on('pageerror', (e) => errors.push(e.message));
    ap.on('dialog', (d) => d.accept());

    await step('admin entra com MFA', async () => { await login(ap, sa.email, ''); });

    await step('admin cria curso, define audiência da franquia e salva', async () => {
      await ap.goto(`${BASE}/admin/ensina`);
      await ap.getByRole('button', { name: 'Novo curso' }).click();
      await ap.getByLabel('Título').fill(courseTitle);
      await ap.getByRole('button', { name: 'Criar' }).click();
      await ap.waitForURL(/\/admin\/ensina\/[0-9a-f-]{36}$/);
      await ap.getByLabel('Trilha (opcional)').fill('Operação');
      await ap.getByLabel('Descrição').fill('Como atender o cliente final com o padrão Boi Delivery.');
      await ap.getByLabel('Curso obrigatório').check();
      await ap.getByRole('radio', { name: 'Franquias' }).check();
      await ap.getByRole('checkbox', { name: frName }).check();
      await ap.getByRole('button', { name: 'Salvar', exact: true }).click();
      await ap.getByText('Dados, audiência e pré-requisitos salvos.').waitFor();
      await snap(ap, 'admin-curso-dados', 1440);
    });

    await step('admin cria módulo e aula, envia vídeo e legendas', async () => {
      await ap.getByRole('tab', { name: /Conteúdo/ }).click();
      await ap.getByLabel('Título do novo módulo').fill('Fundamentos');
      await ap.getByRole('button', { name: 'Módulo', exact: true }).click();
      await ap.getByText('Módulo criado.').waitFor();
      await ap.getByLabel('Título da nova aula').fill('Boas-vindas ao cliente');
      await ap.getByRole('button', { name: 'Aula', exact: true }).click();
      await ap.getByText('Aula criada.').waitFor();
      await ap.locator('summary', { hasText: 'Boas-vindas ao cliente' }).click();
      await ap.getByLabel('Conteúdo da aula (texto)').fill('Cumprimente, confirme o pedido e ofereça o corte do dia.');
      await ap.getByRole('button', { name: 'Salvar aula' }).click();
      await ap.getByText('Aula salva.').waitFor();
      await ap.locator('input[type=file][accept="video/mp4,video/webm"]').setInputFiles(video);
      await ap.locator('summary', { hasText: '· vídeo' }).waitFor();
      await ap.locator('input[type=file][accept=".vtt,text/vtt"]').setInputFiles(vtt);
      await ap.locator('summary', { hasText: '· legendas' }).waitFor();
      await snap(ap, 'admin-curso-conteudo', 1440);
    });

    await step('admin publica avaliação (2 questões) e o curso', async () => {
      await ap.getByRole('tab', { name: 'Avaliação' }).click();
      await ap.getByLabel('Nota mínima (%)').fill('100');
      for (const [i, prompt, opts, correct] of [[1, 'Qual a primeira ação ao atender?', ['Cumprimentar o cliente', 'Encerrar a ligação'], 0], [2, 'O que oferecer?', ['Nada', 'O corte do dia'], 1]]) {
        await ap.getByRole('button', { name: 'Questão', exact: true }).click();
        await ap.getByLabel('Enunciado').nth(i - 1).fill(prompt);
        const fs_ = ap.getByRole('group', { name: `Questão ${i}` });
        await fs_.getByLabel('Alternativa 1', { exact: true }).fill(opts[0]);
        await fs_.getByLabel('Alternativa 2', { exact: true }).fill(opts[1]);
        await fs_.getByLabel(`Marcar alternativa ${correct + 1} como correta`).check();
      }
      await ap.getByRole('button', { name: 'Publicar avaliação' }).click();
      await ap.getByText('Nova versão da avaliação publicada').waitFor();
      await snap(ap, 'admin-curso-avaliacao', 1440);
      await ap.getByRole('button', { name: 'Publicar', exact: true }).click();
      await ap.getByText('Status do curso atualizado.').waitFor();
    });

    await step('admin cria modelo de onboarding com etapas manual, com evidência e vinculada ao curso', async () => {
      await ap.goto(`${BASE}/admin/onboarding`);
      await ap.getByRole('button', { name: 'Novo modelo' }).click();
      await ap.getByLabel('Nome').fill(tplName);
      await ap.getByRole('button', { name: 'Criar' }).click();
      await ap.waitForURL(/\/admin\/onboarding\/modelos\/[0-9a-f-]{36}$/);
      await ap.locator('#s-t-0').fill('Reunião de kickoff');
      await ap.getByRole('button', { name: 'Etapa', exact: true }).click();
      await ap.locator('#s-t-1').fill('Enviar alvará de funcionamento');
      await ap.locator('#s-dd-1').fill('15');
      await ap.getByRole('group', { name: 'Etapa 2' }).getByLabel('Exige evidência validada').check();
      await ap.getByRole('button', { name: 'Etapa', exact: true }).click();
      await ap.locator('#s-p-2').fill('Treinamento');
      await ap.locator('#s-t-2').fill('Concluir o curso de atendimento');
      await ap.locator('#s-l-2').selectOption('course');
      await ap.locator('#s-li-2').selectOption({ label: courseTitle });
      await ap.getByRole('button', { name: 'Publicar nova versão' }).click();
      await ap.getByText('Nova versão publicada.').waitFor();
      await snap(ap, 'admin-onboarding-modelo', 1440);
    });

    await step('admin atribui a jornada à franquia', async () => {
      await ap.goto(`${BASE}/admin/onboarding`);
      await ap.getByRole('button', { name: 'Atribuir jornada' }).click();
      await ap.locator('#as-f').selectOption({ label: frName });
      await ap.locator('#as-v').selectOption({ label: `${tplName} (v1)` });
      await ap.getByRole('dialog').getByRole('button', { name: 'Atribuir' }).click();
      await ap.waitForURL(/\/admin\/onboarding\/jornadas\/[0-9a-f-]{36}$/);
      await ap.getByText('Reunião de kickoff').waitFor();
    });

    // ---------------------------------------------- franqueado
    const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const tp = await tctx.newPage();
    tp.on('pageerror', (e) => errors.push(e.message));
    let certUrl = '';
    await step('franqueado vê jornada e curso na home', async () => {
      await login(tp, tit.email);
      await tp.getByRole('heading', { name: /jornada/i }).first().waitFor();
      await tp.getByText(courseTitle).first().waitFor();
      await snap(tp, 'home-aprendizado', 1440);
    });
    await step('franqueado abre o catálogo e o curso', async () => {
      await tp.goto(`${BASE}/portal/ensina`);
      await tp.getByRole('link', { name: courseTitle }).first().waitFor();
      await snap(tp, 'ensina-catalogo', 1440);
      await tp.getByRole('link', { name: courseTitle }).first().click();
      await tp.getByRole('heading', { name: 'Aulas' }).waitFor();
      await snap(tp, 'curso-detalhe', 1440);
    });
    await step('franqueado assiste a aula (vídeo com legendas) e conclui', async () => {
      await tp.getByRole('link', { name: 'Começar' }).click();
      await tp.waitForURL(/\/aula\//);
      const v = tp.locator('video');
      await v.waitFor();
      await tp.waitForFunction(() => { const el = document.querySelector('video'); return el && el.readyState >= 1 && el.querySelector('track'); });
      await snap(tp, 'aula', 1440);
      await tp.getByRole('button', { name: 'Marcar como concluída' }).click();
      await tp.getByText('Aula concluída').waitFor();
    });
    await step('franqueado erra a avaliação, tenta de novo e é aprovado com certificado', async () => {
      await tp.getByRole('link', { name: 'Voltar ao curso' }).click();
      await tp.getByRole('link', { name: 'Fazer avaliação' }).click();
      await tp.getByLabel('Encerrar a ligação').check();
      await tp.getByLabel('O corte do dia').check();
      await tp.getByRole('button', { name: 'Enviar respostas' }).click();
      await tp.getByText('abaixo do mínimo').waitFor();
      // A tela limpa as respostas após uma tentativa: responde tudo de novo.
      await tp.getByLabel('Cumprimentar o cliente').check();
      await tp.getByLabel('O corte do dia').check();
      await tp.getByRole('button', { name: 'Enviar respostas' }).click();
      await tp.getByText('Aprovado com nota 100!').waitFor();
      await snap(tp, 'avaliacao-aprovado', 1440);
      await tp.getByRole('link', { name: 'Ver certificado' }).click();
      await tp.waitForURL(/\/portal\/certificados\/BD-[A-Z0-9]{10}$/);
      certUrl = tp.url();
      await tp.getByText(courseTitle).first().waitFor();
      await snap(tp, 'certificado', 1440);
    });
    await step('jornada: etapa do curso concluída automaticamente; kickoff concluído; evidência enviada', async () => {
      await tp.goto(`${BASE}/portal/jornada`);
      const courseStep = tp.locator('li', { hasText: 'Concluir o curso de atendimento' });
      await courseStep.getByText('Concluída').waitFor();
      await tp.locator('li', { hasText: 'Reunião de kickoff' }).getByRole('button', { name: 'Marcar como concluída' }).click();
      await tp.locator('li', { hasText: 'Reunião de kickoff' }).getByText('Concluída').waitFor();
      const ev = tp.locator('li', { hasText: 'Enviar alvará de funcionamento' });
      await ev.locator('input[type=file]').setInputFiles(pdfFile);
      await ev.getByRole('button', { name: 'Enviar para validação' }).click();
      await ev.getByText('Aguardando validação').waitFor();
      await snap(tp, 'jornada', 1440);
    });

    await step('admin baixa a evidência, valida e a jornada fica concluída', async () => {
      await ap.goto(`${BASE}/admin/onboarding`);
      await ap.getByRole('link', { name: frName }).click();
      const ev = ap.locator('li', { hasText: 'Enviar alvará de funcionamento' });
      const [popup] = await Promise.all([actx.waitForEvent('page'), ev.getByRole('button', { name: 'alvara.pdf' }).click()]);
      await popup.close();
      await snap(ap, 'admin-onboarding-jornada', 1440);
      await ev.getByRole('button', { name: 'Validar' }).click();
      await ap.getByText('Evidência validada.').waitFor();
      await ap.getByText('Concluída', { exact: true }).first().waitFor();
      await ap.goto(`${BASE}/admin/onboarding`);
      await ap.locator('tr', { hasText: frName }).getByText('Concluída').waitFor();
      await snap(ap, 'admin-onboarding', 1440);
    });
    await step('admin vê o relatório do curso com o certificado', async () => {
      await ap.goto(`${BASE}/admin/ensina`);
      await ap.getByRole('link', { name: courseTitle }).click();
      await ap.getByRole('tab', { name: 'Relatório' }).click();
      await ap.locator('tr', { hasText: 'Titular P3' }).getByText(/^BD-/).waitFor();
      await snap(ap, 'admin-curso-relatorio', 1440);
    });
    await step('franqueado foi notificado (jornada atribuída e certificado)', async () => {
      await tp.goto(`${BASE}/portal/notificacoes`);
      await tp.getByText('Sua jornada de onboarding começou').first().waitFor();
      await tp.getByText(/certificado/i).first().waitFor();
    });

    const mctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const mp = await mctx.newPage();
    await step('mobile 360: catálogo, jornada e certificado', async () => {
      await login(mp, tit.email);
      await mp.goto(`${BASE}/portal/ensina`); await mp.getByRole('link', { name: courseTitle }).first().waitFor(); await snap(mp, 'ensina-catalogo', 360);
      await mp.goto(`${BASE}/portal/jornada`); await mp.getByText('Reunião de kickoff').waitFor(); await snap(mp, 'jornada', 360);
      await mp.goto(certUrl); await mp.getByText(courseTitle).first().waitFor(); await snap(mp, 'certificado', 360);
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-e2e.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nE2E P3: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
