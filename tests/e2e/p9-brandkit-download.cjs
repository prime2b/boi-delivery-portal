// P9 · Brand Kit (download): botões de download na vitrine e no painel. (cabeçalho original abaixo)
// P9 · Brand Kit: importação REAL dos ZIPs + catálogo pelo navegador (validação por SHA-256, duplicatas, relatório, idempotência), liberação pela
// franqueadora, vitrine do franqueado (abas, filtros, visualizador, download, seleção em ZIP, estados "em desenvolvimento") e axe/rolagem.
// Os arquivos oficiais ficam fora do repositório: informe BRANDKIT_DIR (pasta com o catálogo .json e os .zip) ou o teste é ignorado.
// Uso: BRANDKIT_DIR=/caminho node tests/e2e/p9-brandkit.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = '/tmp/p9-dl';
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
const livePages = [];
const step = async (name, fn) => {
  try { await fn(); results.push({ name, ok: true }); console.log('✓', name); }
  catch (e) { results.push({ name, ok: false, error: String(e.message || e).slice(0, 400) }); console.log('✗', name, '\n ', String(e.message || e).slice(0, 400)); fs.mkdirSync(out, { recursive: true }); for (const [i, p] of livePages.entries()) await p.screenshot({ path: path.join(out, `falha-${i}.png`) }).catch(() => undefined); }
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





const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia DL ${run}` }).select('id').single())).id;
  const sa = await mk('dl-super', 'Superadmin DL'); const ti = await mk('dl-tit', 'Titular DL');
  await must(admin.from('memberships').insert([{ user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' }, { user_id: ti.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' }]));
  await must(admin.from('brand_kit_assets').delete().not('id', 'is', null)); // base limpa: contagens previsíveis
  const cat = (await must(admin.from('brand_kit_categories').select('id').eq('slug', 'logotipos').single())).id;
  for (const n of ['a', 'b', 'c']) {
    const path = `files/${run}${n}/logo-${n}.png`;
    await must(admin.storage.from('brand-kit').upload(path, PNG, { contentType: 'image/png' }).then((r) => ({ data: r.data, error: r.error })));
    await must(admin.from('brand_kit_assets').insert({ category_id: cat, title: `Logo teste ${n}`, asset_type: 'image', storage_path: path, mime_type: 'image/png', file_size: PNG.length, width: 1, height: 1, status: 'approved', visibility: 'franchisees', sha256: (run + n).padEnd(64, '0').replace(/[^0-9a-f]/g, '0'), metadata: { path: `02_logotipos/logo-dark/logo-${n}.png` } }));
  }
  // Um post do acervo (vira a pasta "Posts" por mês) e um arquivo com pasta definida pelo painel
  const extra = [['post', 'Post teste fev', { path: '04_campanhas_referencia/acervo_original/02-fevereiro/post-01.png', month: '02-fevereiro' }], ['manual', 'Arte manual', { folder: 'Posts/Dezembro' }]];
  for (const [n, title, md] of extra) {
    const path = `files/${run}${n}/${n}.png`;
    await must(admin.storage.from('brand-kit').upload(path, PNG, { contentType: 'image/png' }).then((r) => ({ data: r.data, error: r.error })));
    await must(admin.from('brand_kit_assets').insert({ category_id: (await must(admin.from('brand_kit_categories').select('id').eq('slug', 'campanhas').single())).id, title, asset_type: 'image', storage_path: path, mime_type: 'image/png', file_size: PNG.length, width: 1, height: 1, status: 'historical_reference', visibility: 'franchisees', sha256: (run + n).padEnd(64, '1').replace(/[^0-9a-f]/g, '1'), metadata: md }));
  }
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch(); const errors = [];
  try {
    await waitFor(BASE);
    const pt = await (await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' })).newPage(); pt.on('pageerror', (e) => errors.push(e.message));
    await login(pt, ti.email);
    await step('vitrine: botão "Baixar" com texto em cada cartão baixa o arquivo original', async () => {
      await pt.goto(`${BASE}/portal/brand-kit?aba=logotipos`); await pt.getByRole('heading', { name: 'Logo Dark' }).waitFor();
      const btn = pt.getByRole('button', { name: 'Baixar Logo teste a' }); await btn.waitFor();
      if (!(await btn.innerText()).includes('Baixar')) throw new Error('botão sem texto visível');
      const [dl] = await Promise.all([pt.waitForEvent('download'), btn.click()]);
      if (!/logo-a\.png$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
    });
    await step('vitrine: "Baixar todos (3)" gera um ZIP com os arquivos da seção', async () => {
      const [dl] = await Promise.all([pt.waitForEvent('download', { timeout: 60000 }), pt.getByRole('button', { name: /Baixar todos \(3\)/ }).click()]);
      if (!/\.zip$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
      const f = await dl.path(); const sz = fs.statSync(f).size; if (sz < 3 * 60) throw new Error(`ZIP pequeno demais: ${sz}`);
    });
    await step('vitrine: "Selecionar todos" marca tudo, "Baixar selecionados" gera o ZIP e "Limpar seleção" desfaz', async () => {
      await pt.goto(`${BASE}/portal/brand-kit?aba=logotipos`); await pt.getByRole('heading', { name: 'Logo Dark' }).waitFor();
      await pt.getByRole('button', { name: /^Selecionar todos \(3\)/ }).click();
      await pt.getByText('3 selecionado(s)').waitFor(); await pt.getByText('Todos selecionados').waitFor();
      const [dl] = await Promise.all([pt.waitForEvent('download', { timeout: 60000 }), pt.getByRole('button', { name: 'Baixar selecionados' }).click()]);
      if (!/\.zip$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
      await pt.getByRole('button', { name: 'Limpar seleção' }).click(); await pt.getByRole('button', { name: /^Selecionar todos \(3\)/ }).waitFor();
    });
    await step('pastas: Logotipos > Logo Dark, Posts > Fevereiro / Dezembro, trilha, busca global, ações em lote', async () => {
      await pt.goto(`${BASE}/portal/brand-kit?aba=pastas`);
      await pt.getByRole('button', { name: /^Abrir a pasta Logotipos/ }).waitFor(); await pt.getByRole('button', { name: /^Abrir a pasta Posts/ }).waitFor();
      await pt.getByRole('button', { name: /^Abrir a pasta Logotipos/ }).click();
      await pt.getByRole('button', { name: /^Abrir a pasta Logo Dark, 3 itens/ }).click();
      await pt.getByRole('button', { name: 'Baixar Logo teste a' }).waitFor(); await pt.getByRole('button', { name: /^Selecionar todos \(3\)/ }).click(); await pt.getByText('3 selecionado(s)').waitFor();
      await pt.getByRole('navigation', { name: 'Pasta atual' }).getByRole('button', { name: 'Logotipos' }).click(); await pt.getByRole('button', { name: /^Abrir a pasta Logo Dark/ }).waitFor();
      await pt.getByRole('navigation', { name: 'Pasta atual' }).getByRole('button', { name: 'Pastas' }).click();
      await pt.getByRole('button', { name: /^Abrir a pasta Posts/ }).click();
      await pt.getByRole('button', { name: /^Abrir a pasta Fevereiro/ }).waitFor(); await pt.getByRole('button', { name: /^Abrir a pasta Dezembro/ }).click();
      await pt.getByRole('button', { name: 'Baixar Arte manual' }).waitFor();
      await pt.getByLabel('Buscar em todas as pastas').fill('logo teste b'); await pt.getByRole('button', { name: 'Baixar Logo teste b' }).waitFor();
      await snap(pt, 'pastas', 1366);
    });
    await step('visualizador: botão Baixar', async () => {
      await pt.getByRole('button', { name: 'Visualizar Logo teste b' }).click();
      const [dl] = await Promise.all([pt.waitForEvent('download'), pt.getByRole('dialog').getByRole('button', { name: 'Baixar' }).click()]);
      if (!/logo-b\.png$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename()); await pt.keyboard.press('Escape');
    });
    await step('acessibilidade e rolagem da vitrine com os botões novos', async () => { await snap(pt, 'download-vitrine', 1366); const bad = axeReport.filter((x) => x.violacoes.length || x.rolagemHorizontalPx > 0); if (bad.length) throw new Error(JSON.stringify(bad).slice(0, 300)); });
    const ps = await (await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' })).newPage(); ps.on('pageerror', (e) => errors.push(e.message));
    await login(ps, sa.email, '');
    await step('painel: selecionar todos (página e filtrados) para ações em lote', async () => {
      await ps.goto(`${BASE}/admin/brand-kit`); await ps.getByRole('tab', { name: 'Ativos' }).click();
      await ps.getByRole('button', { name: /^Selecionar todos \(5\)/ }).click(); await ps.getByText('5 selecionado(s) para ações em lote').waitFor();
      await ps.getByRole('button', { name: 'Aprovar / liberar…' }).waitFor(); await ps.getByRole('button', { name: 'Limpar seleção' }).click();
      await ps.getByLabel('Selecionar todos desta página').check(); await ps.getByText('5 selecionado(s)').first().waitFor(); await ps.getByLabel('Selecionar todos desta página').uncheck();
    });
    await step('painel: download do arquivo original na lista de ativos', async () => {
      await ps.goto(`${BASE}/admin/brand-kit`); await ps.getByRole('tab', { name: 'Ativos' }).click();
      const [dl] = await Promise.all([ps.waitForEvent('download'), ps.getByRole('button', { name: 'Baixar Logo teste c' }).click()]);
      if (!/logo-c\.png$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
      const n = (await admin.from('download_events').select('id', { count: 'exact', head: true }).eq('content_type', 'brand_kit_asset')).count; if (n < 4) throw new Error(`downloads registrados: ${n}`);
    });
    await step('painel: aba Pastas com a mesma navegação e "Mover para pasta" (reflete na vitrine do franqueado)', async () => {
      await ps.goto(`${BASE}/admin/brand-kit`); await ps.getByRole('tab', { name: 'Pastas' }).click();
      await ps.getByRole('button', { name: /^Abrir a pasta Logotipos/ }).click(); await ps.getByRole('button', { name: /^Abrir a pasta Logo Dark, 3 itens/ }).click();
      await ps.getByRole('button', { name: /^Selecionar todos \(3\)/ }).click(); await ps.getByRole('button', { name: 'Mover para pasta…' }).click();
      await ps.getByLabel('Pasta de destino').fill('Posts/Teste de mover'); await ps.getByRole('button', { name: 'Mover', exact: true }).click();
      await ps.getByRole('button', { name: 'Mover para pasta…' }).waitFor({ state: 'detached', timeout: 15000 }).catch(() => undefined);
      await pt.goto(`${BASE}/portal/brand-kit?aba=pastas&pasta=${encodeURIComponent('Posts/Teste de mover')}`);
      await pt.getByRole('button', { name: 'Baixar Logo teste a' }).waitFor();
    });
    await step('sem erros de JavaScript', async () => { if (errors.length) throw new Error(errors.slice(0, 2).join(' | ')); });
  } finally { await browser.close(); vite.kill(); }
  const failed = results.filter((r) => !r.ok).length; console.log(`\n${results.length - failed}/${results.length} passos ok`); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
