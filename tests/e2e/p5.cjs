// E2E da P5 (Marketing Studio) no navegador: franqueadora publica Brand Kit (logotipo oficial), monta template com
// foto oficial e campo editável, define audiência e liga a IA visual; titular A personaliza o template e exporta PNG
// (renderizado no servidor) sem aprovação; cria peça livre com imagem gerada por IA, envia para aprovação; revisor
// aprova pela prévia RASCUNHO; titular exporta JPG; titular B não vê template nem projeto de A; IA desligada.
// O provedor de imagem é o FALSO de tests/fixtures/fake-gemini.mjs (SOMENTE TESTE; nenhuma chamada paga).
// Uso: node tests/e2e/p5.cjs   (requer `npm run db:start` com supabase/functions/.env apontando para o provedor falso)
// ATENÇÃO (P9): a interface do Marketing Studio está DESLIGADA ("Em breve") por decisão do responsável. Este roteiro valida a
// interface do Studio e só roda quando ela for religada: defina STUDIO_UI=1. A regressão do estado "Em breve" está em p9-galeria.cjs.
if (!process.env.STUDIO_UI) { console.log('P5 ignorado: interface do Studio desligada (Em breve). Use STUDIO_UI=1 para rodar após religar.'); process.exit(0); }
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p5/capturas');
const BASE = 'http://127.0.0.1:5173';
const run = Math.random().toString(36).slice(2, 7);
const PASSWORD = 'E2eTeste2026Seguro';
const LOGO = path.join(root, 'references/logotipos/logo-branco-amarelo.png');
const PHOTO = path.join(root, 'src/assets/login-hero.webp'); // WebP: exercita a conversão para JPG no navegador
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
  while (Date.now() - t < ms) { try { if ((await fetch(url)).status < 500) return; } catch { /* aguarda */ } await new Promise((r) => setTimeout(r, 500)); }
  throw new Error(`Timeout aguardando ${url}`);
}
async function snap(page, name, width) {
  fs.mkdirSync(out, { recursive: true });
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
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
const magic = (file) => { const b = fs.readFileSync(file); return b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : 'desconhecido'; };

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const original = await must(admin.from('studio_settings').select('*').single());
  // Rascunho de Brand Kit esquecido por execução anterior impediria criar outro (um rascunho por vez).
  await admin.from('brand_kit_versions').delete().eq('status', 'draft');
  const frA = `Franquia P5 A ${run}`;
  const fa = (await must(admin.from('franchises').insert({ name: frA, city: 'Campinas', state: 'SP' }).select('id').single())).id;
  const fb = (await must(admin.from('franchises').insert({ name: `Franquia P5 B ${run}`, city: 'Santos', state: 'SP' }).select('id').single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const ta = await mk('p5-titular-a', 'Titular P5 A');
  const tb = await mk('p5-titular-b', 'Titular P5 B');
  const sa = await mk('p5-admin', 'Admin P5');
  await must(admin.from('memberships').insert([
    { user_id: ta.id, franchise_id: fa, role_id: await roleId('titular'), status: 'active' },
    { user_id: tb.id, franchise_id: fb, role_id: await roleId('titular'), status: 'active' },
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
  ]));
  await must(admin.from('studio_settings').update({ enabled: false, price_per_image_usd: 0, user_daily_generations: 20 }).eq('id', true));

  const fake = spawn('node', [path.join(root, 'tests/fixtures/fake-gemini.mjs'), '54398'], { stdio: 'ignore' });
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  const tplTitle = `Dezembro chegou ${run}`;
  const freeTitle = `Promoção de sábado ${run}`;
  let projectA = '';
  let tplUrl = '';
  try {
    await waitFor(BASE);
    await waitFor('http://127.0.0.1:54398/');

    const actx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const ap = await actx.newPage();
    ap.on('pageerror', (e) => errors.push(e.message));
    await step('admin entra com MFA', async () => { await login(ap, sa.email, ''); });

    await step('admin publica Brand Kit com logotipo oficial', async () => {
      await ap.goto(`${BASE}/admin/studio/brand-kit`);
      await ap.getByRole('button', { name: 'Criar rascunho' }).click();
      await ap.getByRole('heading', { name: 'Rascunho do Brand Kit' }).waitFor();
      // O rascunho parte da versão vigente: troca os logotipos herdados pelo oficial deste teste.
      while (await ap.getByRole('button', { name: 'Remover', exact: true }).count()) await ap.getByRole('button', { name: 'Remover', exact: true }).first().click();
      await ap.locator('input[type=file]').setInputFiles(LOGO);
      await ap.getByLabel('Chave').waitFor();
      await ap.getByLabel('Nome', { exact: true }).fill('Logo branco e amarelo');
      if ((await ap.getByLabel('Chave').inputValue()) !== 'principal') throw new Error('Chave padrão do primeiro logotipo deveria ser "principal"');
      await snap(ap, 'admin-studio-brand-kit', 1440);
      await ap.getByRole('button', { name: 'Publicar versão' }).click();
      await ap.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
      await ap.getByText(/Brand Kit v\d+ publicado\./).waitFor();
    });

    await step('admin monta template com foto oficial, campo editável e logotipo', async () => {
      await ap.goto(`${BASE}/admin/studio/templates`);
      await ap.getByRole('button', { name: 'Novo template' }).click();
      await ap.getByRole('dialog').getByLabel('Título').fill(tplTitle);
      await ap.getByRole('button', { name: 'Criar e editar' }).click();
      await ap.waitForURL(/\/admin\/studio\/templates\/[0-9a-f-]{36}$/);
      tplUrl = ap.url();
      await ap.getByRole('button', { name: 'Foto oficial' }).click();
      await ap.getByRole('dialog').locator('input[type=file]').setInputFiles(PHOTO);
      await ap.getByRole('dialog').waitFor({ state: 'detached', timeout: 20000 });
      await ap.getByRole('button', { name: 'Texto', exact: true }).click();
      await ap.getByLabel('Franqueado pode editar este texto').check();
      await ap.getByLabel('Rótulo do campo').fill('Título');
      await ap.getByLabel('Máx. caracteres').fill('40');
      await ap.getByLabel('Texto', { exact: true }).fill('Dezembro chegou');
      await ap.getByRole('button', { name: 'Logotipo' }).click();
      await ap.getByRole('button', { name: 'Fechar camada (Esc)' }).click();
      await ap.getByRole('radio', { name: 'Franquias' }).check();
      await ap.getByRole('checkbox', { name: frA }).check();
      await ap.getByRole('button', { name: 'Salvar audiência' }).click();
      await ap.getByText('Audiência salva.').waitFor();
      await ap.getByText('Rascunho salvo').waitFor({ timeout: 10000 });
      await snap(ap, 'admin-studio-template', 1440);
      await ap.getByRole('button', { name: 'Publicar nova versão' }).click();
      await ap.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
      await ap.getByText(/Versão 1 publicada/).waitFor();
    });

    await step('admin não liga a IA visual sem preço; informa preço e liga', async () => {
      await ap.goto(`${BASE}/admin/studio/ia`);
      await ap.getByLabel('IA visual ligada para a rede').check();
      await ap.getByText('Informe o preço por imagem antes de ligar.').waitFor();
      if (await ap.getByRole('button', { name: 'Salvar configuração' }).isEnabled()) throw new Error('Salvar deveria estar bloqueado');
      await ap.getByLabel('Preço por imagem (US$)').fill('0.0336');
      await ap.getByLabel('Imagens por usuário por dia').fill('5');
      await ap.getByRole('button', { name: 'Salvar configuração' }).click();
      await ap.getByText('Configuração salva.').waitFor();
      await snap(ap, 'admin-studio-ia', 1440);
    });

    await step('admin separa a foto do template em camadas com IA e desfaz', async () => {
      await ap.goto(tplUrl);
      await ap.getByRole('button', { name: /^Imagem/ }).click();
      await ap.getByRole('button', { name: 'Separar em camadas com IA' }).click();
      const dlg = ap.getByRole('dialog');
      await dlg.getByLabel('Quantidade de camadas').selectOption('4');
      await dlg.getByLabel('Elementos a separar (opcional)').fill('boi, moto, logotipo');
      await snap(ap, 'admin-studio-separar', 1440);
      await dlg.getByRole('button', { name: 'Separar imagem' }).click();
      await dlg.waitFor({ state: 'detached', timeout: 60000 });
      for (const n of ['Fundo (IA)', 'boi (IA)', 'moto (IA)', 'logotipo (IA)']) await ap.getByRole('button', { name: new RegExp(`^${n.replace(/[()]/g, '\\$&')}`) }).waitFor();
      if (await ap.getByRole('button', { name: /^Imagem/ }).count()) throw new Error('A imagem original deveria ter sido trocada pelas camadas');
      await snap(ap, 'admin-studio-camadas', 1440);
      await ap.getByRole('button', { name: 'Desfazer (Ctrl+Z)' }).click();
      await ap.getByRole('button', { name: /^Imagem/ }).waitFor();
      await ap.getByText('Rascunho salvo').waitFor({ timeout: 10000 });
    });

    const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
    const tp = await tctx.newPage();
    tp.on('pageerror', (e) => errors.push(e.message));
    await step('titular A personaliza o template no campo liberado e exporta PNG sem aprovação', async () => {
      await login(tp, ta.email);
      await tp.goto(`${BASE}/portal/studio`);
      await tp.getByText('Nenhuma peça ainda').waitFor();
      await tp.getByRole('button', { name: 'Nova peça' }).click();
      await tp.getByRole('dialog').getByRole('button', { name: new RegExp(tplTitle) }).click();
      await tp.waitForURL(/\/portal\/studio\/[0-9a-f-]{36}$/);
      projectA = tp.url().split('/').pop();
      await tp.getByLabel('Título').fill('Dezembro chegou em Campinas');
      await tp.getByText('Salvo automaticamente').waitFor({ timeout: 10000 });
      await tp.getByText('Exportação liberada.').waitFor();
      await snap(tp, 'portal-studio-template', 1440);
      const [dl] = await Promise.all([tp.waitForEvent('download', { timeout: 30000 }), tp.getByRole('button', { name: 'Exportar PNG' }).click()]);
      const f = path.join(out, `export-template-${run}.png`);
      await dl.saveAs(f);
      if (magic(f) !== 'png') throw new Error('Arquivo exportado não é PNG');
      fs.copyFileSync(f, path.join(out, 'export-template.png'));
      fs.unlinkSync(f);
      const kind = (await must(admin.from('studio_projects').select('kind').eq('id', projectA).single())).kind;
      if (kind !== 'template') throw new Error(`Projeto deveria continuar template, está ${kind}`);
    });

    await step('titular A cria peça livre com imagem gerada por IA e envia para aprovação', async () => {
      await tp.goto(`${BASE}/portal/studio`);
      await tp.getByRole('button', { name: 'Nova peça' }).click();
      await tp.getByRole('tab', { name: /Criação livre/ }).click();
      await tp.getByLabel('Nome da peça').fill(freeTitle);
      await tp.getByRole('button', { name: 'Criar e abrir o editor' }).click();
      await tp.waitForURL(/\/portal\/studio\/[0-9a-f-]{36}$/);
      await tp.getByLabel('Descreva a imagem').fill('Picanha fatiada na tábua de madeira, luz quente, fundo escuro');
      await tp.getByRole('button', { name: 'Gerar imagem' }).click();
      await tp.getByRole('button', { name: /^Imagem/ }).waitFor({ timeout: 30000 });
      await tp.getByText(/4 de 5 gerações restantes hoje/).first().waitFor();
      await tp.getByRole('button', { name: 'Texto', exact: true }).click();
      await tp.getByLabel('Texto', { exact: true }).fill('Sábado tem picanha');
      await tp.getByRole('button', { name: 'Fechar camada (Esc)' }).click();
      await tp.getByText('Salvo automaticamente').waitFor({ timeout: 10000 });
      if (await tp.getByRole('button', { name: 'Exportar PNG' }).count()) throw new Error('Criação livre não aprovada não pode exportar');
      await snap(tp, 'portal-studio-livre', 1440);
      // Limite do render no servidor: 3 cópias da foto de tela cheia passam do limite → aviso e envio bloqueado.
      await tp.locator('button.layer-row', { hasText: /^Imagem$/ }).click();
      await tp.getByRole('button', { name: 'Duplicar' }).click();
      await tp.getByRole('button', { name: 'Duplicar' }).click();
      await tp.getByText(/Peça pesada demais \(\d+% do limite\)/).waitFor({ timeout: 10000 });
      await tp.getByText(/A camada mais pesada é "Imagem/).waitFor();
      if (!(await tp.getByRole('button', { name: 'Enviar para aprovação' }).isDisabled())) throw new Error('Envio deveria estar bloqueado acima do limite');
      await snap(tp, 'portal-studio-limite', 1440);
      await tp.getByRole('button', { name: 'Desfazer (Ctrl+Z)' }).click();
      await tp.getByRole('button', { name: 'Desfazer (Ctrl+Z)' }).click();
      await tp.getByText(/Peça pesada demais/).waitFor({ state: 'detached', timeout: 10000 });
      await tp.getByRole('button', { name: 'Fechar camada (Esc)' }).click().catch(() => {});
      await tp.getByText('Salvo automaticamente').waitFor({ timeout: 10000 });
      await tp.getByRole('button', { name: 'Enviar para aprovação' }).click();
      await tp.getByText('Enviado para aprovação. Você será notificado da decisão.').waitFor({ timeout: 30000 });
    });

    await step('revisor vê a prévia RASCUNHO renderizada no servidor e aprova', async () => {
      await ap.goto(`${BASE}/admin/studio/aprovacoes`);
      await ap.getByRole('row', { name: new RegExp(freeTitle) }).getByRole('button', { name: 'Revisar' }).click();
      const img = ap.getByRole('img', { name: /Prévia da versão 1/ });
      await img.waitFor();
      await ap.waitForFunction(() => { const i = document.querySelector('img.studio-review-img'); return i && i.complete && i.naturalWidth > 0; });
      await snap(ap, 'admin-studio-aprovacao', 1440);
      await ap.getByRole('button', { name: 'Aprovar' }).click();
      await ap.getByRole('dialog').waitFor({ state: 'detached' });
    });

    await step('titular A recebe a aprovação e exporta JPG', async () => {
      await tp.reload();
      await tp.getByText('Versão aprovada pela franqueadora.').waitFor();
      const [dl] = await Promise.all([tp.waitForEvent('download', { timeout: 30000 }), tp.getByRole('button', { name: 'Exportar JPG' }).click()]);
      const f = path.join(out, `export-livre-${run}.jpg`);
      await dl.saveAs(f);
      if (magic(f) !== 'jpg') throw new Error('Arquivo exportado não é JPG');
      fs.unlinkSync(f);
      const n = await must(admin.from('notifications').select('id').eq('user_id', ta.id).ilike('title', '%aprovad%'));
      if (!n.length) throw new Error('Titular não recebeu notificação da aprovação');
    });

    await step('titular A desfaz, refaz, reabre e duplica o projeto do template', async () => {
      await tp.goto(`${BASE}/portal/studio/${projectA}`);
      const campo = tp.getByLabel('Título');
      await campo.waitFor();
      if ((await campo.inputValue()) !== 'Dezembro chegou em Campinas') throw new Error('Projeto não reabriu com o texto salvo');
      await campo.fill('Dezembro chegou em Sorocaba');
      await tp.getByRole('button', { name: 'Desfazer (Ctrl+Z)' }).click();
      if ((await campo.inputValue()) !== 'Dezembro chegou em Campinas') throw new Error('Desfazer não restaurou o texto');
      await tp.getByRole('button', { name: 'Refazer (Ctrl+Shift+Z)' }).click();
      if ((await campo.inputValue()) !== 'Dezembro chegou em Sorocaba') throw new Error('Refazer não reaplicou o texto');
      await tp.getByText('Salvo automaticamente').waitFor({ timeout: 10000 });
      await tp.waitForTimeout(1200);
      await tp.reload();
      await tp.getByLabel('Título').waitFor();
      if ((await tp.getByLabel('Título').inputValue()) !== 'Dezembro chegou em Sorocaba') throw new Error('Edição não persistiu após recarregar');
      await tp.getByRole('button', { name: 'Duplicar projeto' }).click();
      await tp.waitForURL((u) => /\/portal\/studio\/[0-9a-f-]{36}$/.test(u.pathname) && !u.pathname.endsWith(projectA), { timeout: 15000 });
      const copia = tp.url().split('/').pop();
      await tp.getByLabel('Título').waitFor();
      if ((await tp.getByLabel('Título').inputValue()) !== 'Dezembro chegou em Sorocaba') throw new Error('Cópia não preservou a composição');
      const k = (await must(admin.from('studio_projects').select('kind').eq('id', copia).single())).kind;
      if (k !== 'template') throw new Error(`Cópia deveria ser template, está ${k}`);
    });

    const bctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const bp = await bctx.newPage();
    bp.on('pageerror', (e) => errors.push(e.message));
    await step('titular B não vê o template de A nem abre o projeto de A', async () => {
      await login(bp, tb.email);
      await bp.goto(`${BASE}/portal/studio`);
      await bp.getByRole('button', { name: 'Nova peça' }).click();
      await bp.getByRole('dialog').waitFor();
      await bp.waitForLoadState('networkidle');
      if (await bp.getByRole('dialog').getByText(tplTitle).count()) throw new Error('Template de A visível para B');
      await bp.keyboard.press('Escape');
      await bp.goto(`${BASE}/portal/studio/${projectA}`);
      await bp.getByText('Projeto não encontrado').waitFor();
    });

    const mctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const mp = await mctx.newPage();
    mp.on('pageerror', (e) => errors.push(e.message));
    await step('mobile 360: lista e editor do template', async () => {
      await login(mp, ta.email);
      await mp.goto(`${BASE}/portal/studio`);
      await mp.getByRole('link', { name: /Dezembro chegou/ }).first().waitFor();
      await snap(mp, 'portal-studio', 360);
      await mp.goto(`${BASE}/portal/studio/${projectA}`);
      await mp.getByLabel('Título').waitFor();
      await snap(mp, 'portal-studio-template', 360);
    });

    await step('IA visual desligada: painel de geração mostra indisponível', async () => {
      await must(admin.from('studio_settings').update({ enabled: false }).eq('id', true));
      await tp.goto(`${BASE}/portal/studio`);
      await tp.getByRole('button', { name: 'Nova peça' }).click();
      await tp.getByRole('tab', { name: /Criação livre/ }).click();
      await tp.getByLabel('Nome da peça').fill(`IA desligada ${run}`);
      await tp.getByRole('button', { name: 'Criar e abrir o editor' }).click();
      await tp.getByText('IA visual indisponível').waitFor();
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
    fake.kill('SIGTERM');
    const { id: _id, updated_at: _u, updated_by: _b, ...restore } = original;
    await admin.from('studio_settings').update(restore).eq('id', true);
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-e2e.json'), JSON.stringify({ data: new Date().toISOString(), provedor: 'falso (tests/fixtures/fake-gemini.mjs)', resultados: results, acessibilidade: axeReport }, null, 1));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nE2E P5: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
