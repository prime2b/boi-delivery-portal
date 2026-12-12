// E2E da P6 no navegador: superadmin define a área do território e liga o mapa; titular busca, abre a ficha
// (fonte, horário, parceria desconhecida), favorita, anota, monta lista de visitas, gera roteiro pelo Boi IA e marca
// visita; mapa desligado mostra estado indisponível. Provedores FALSOS (somente teste): tests/fixtures/fake-places.mjs
// e tests/fixtures/fake-openai.mjs. Sem chave de navegador, o mapa interativo não é carregado (lista apenas).
// Uso: node tests/e2e/p6.cjs   (requer `npm run db:start` e supabase/functions/.env apontando para os provedores falsos)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p6/capturas');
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
  const originalMap = await must(admin.from('map_settings').select('*').single());
  const originalAi = await must(admin.from('ai_settings').select('*').single());
  await must(admin.from('map_settings').update({ enabled: false, search_price_usd: 0, details_price_usd: 0 }).eq('id', true));
  await must(admin.from('ai_settings').update({ enabled: true, price_input_mtok: 0.25, price_output_mtok: 2, user_daily_messages: 100, monthly_budget_usd: 1000 }).eq('id', true));
  const frName = `Franquia P6 ${run}`;
  const fr = (await must(admin.from('franchises').insert({ name: frName, city: 'Campinas', state: 'SP' }).select('id').single())).id;
  const terrName = `Centro P6 ${run}`;
  const terr = (await must(admin.from('territories').insert({ name: terrName, city: 'Campinas', state: 'SP' }).select('id').single())).id;
  await must(admin.from('franchise_territories').insert({ franchise_id: fr, territory_id: terr, exclusive: true }));
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const tit = await mk('p6-titular', 'Titular P6');
  const sa = await mk('p6-admin', 'Admin P6');
  await must(admin.from('memberships').insert([
    { user_id: tit.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' },
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
  ]));

  const fakePlaces = spawn('node', [path.join(root, 'tests/fixtures/fake-places.mjs'), '54397'], { stdio: 'ignore' });
  const fakeAi = spawn('node', [path.join(root, 'tests/fixtures/fake-openai.mjs'), '54399'], { stdio: 'ignore' });
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore', env: { ...process.env, VITE_GOOGLE_MAPS_BROWSER_KEY: '' } });
  const browser = await chromium.launch();
  const errors = [];
  try {
    await waitFor(BASE);
    await waitFor('http://127.0.0.1:54397/__ultima-requisicao');
    const actx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const ap = await actx.newPage();
    ap.on('pageerror', (e) => errors.push(e.message));
    const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const tp = await tctx.newPage();
    tp.on('pageerror', (e) => errors.push(e.message));

    await step('titular vê o mapa indisponível enquanto a franqueadora não liga', async () => {
      await login(tp, tit.email);
      await tp.getByRole('link', { name: 'Oportunidades' }).click();
      await tp.getByText('Mapa indisponível no momento').waitFor();
    });

    await step('superadmin define centro e raio do território', async () => {
      await login(ap, sa.email, '');
      await ap.getByRole('button', { name: 'Rede' }).click(); // o menu do painel agrupa os itens
      await ap.getByRole('link', { name: 'Territórios' }).click();
      const row = ap.getByRole('row').filter({ hasText: terrName });
      await row.getByRole('button', { name: 'Definir área' }).click();
      await ap.getByLabel('Latitude do centro').fill('-22,9056');
      await ap.getByLabel('Longitude do centro').fill('-47.0608');
      await ap.getByLabel('Raio (km)').fill('3');
      await snap(ap, 'territorio-area', 1440);
      await ap.getByRole('button', { name: 'Salvar área' }).click();
      await row.getByText('Raio de 3 km').waitFor();
      const t = await must(admin.from('territories').select('center_lat,radius_m').eq('id', terr).single());
      if (t.radius_m !== 3000 || Math.abs(t.center_lat + 22.9056) > 1e-6) throw new Error(`área gravada errada: ${JSON.stringify(t)}`);
    });

    await step('superadmin não liga sem preços; liga com preços, orçamento e limite', async () => {
      await ap.getByRole('link', { name: 'Mapa de oportunidades' }).click();
      await ap.getByLabel('Mapa de oportunidades ligado para a rede').check();
      await ap.getByText('Informe os preços antes de ligar.').waitFor();
      await ap.getByLabel('Preço por busca (US$)').fill('0.035');
      await ap.getByLabel('Preço por ficha (US$)').fill('0.02');
      await ap.getByLabel('Orçamento mensal (US$)').fill('50');
      await ap.getByLabel('Consultas por usuário por dia').fill('100');
      await snap(ap, 'admin-mapa-config', 1440);
      await ap.getByRole('button', { name: 'Salvar configuração' }).click();
      await ap.getByText('Configuração salva.').waitFor();
      await ap.getByRole('tab', { name: 'Categorias' }).click();
      await ap.getByRole('cell', { name: 'Boutiques de carnes' }).waitFor();
      await snap(ap, 'admin-mapa-categorias', 1440);
    });

    await step('titular busca açougues no território: lista, distância, descartes fora do raio e atribuição', async () => {
      await tp.goto(`${BASE}/portal/oportunidades`);
      await tp.getByLabel('Território').waitFor();
      await tp.getByLabel('Categoria').selectOption({ label: 'Açougues' });
      await tp.getByLabel('Bairro (opcional)').fill('Cambuí');
      await tp.getByRole('button', { name: 'Buscar' }).click();
      await tp.getByRole('heading', { name: '6 resultados' }).waitFor();
      await tp.getByText('2 fora da área do território foram descartados.').waitFor();
      await tp.getByText('Dados de lugares:').waitFor();
      if (await tp.getByText('Fora do raio').count()) throw new Error('resultado fora do raio exibido');
      await snap(tp, 'oportunidades-busca', 1440);
    });

    await step('ficha: fonte e horário da consulta, contato, rota e parceria desconhecida; favorita e anota', async () => {
      await tp.getByRole('button', { name: 'Ver ficha' }).first().click();
      const dlg = tp.getByRole('dialog');
      await dlg.getByText('Parceria:').waitFor();
      await dlg.getByText('desconhecida (sem integração com o sistema atual).').waitFor();
      await dlg.getByText(/Fonte: Google Maps · consultado em/).waitFor();
      await dlg.getByRole('link', { name: /Ligar/ }).waitFor();
      await dlg.getByRole('link', { name: 'Rota' }).waitFor();
      await dlg.getByRole('button', { name: 'Favoritar' }).click();
      await dlg.getByRole('button', { name: 'Favorito' }).waitFor();
      await dlg.getByLabel('Nova nota').fill('Dono prefere visita à tarde.');
      await dlg.getByRole('button', { name: 'Salvar nota' }).click();
      await dlg.getByText('Dono prefere visita à tarde.').waitFor();
      await snap(tp, 'oportunidades-ficha', 1440);
      await tp.keyboard.press('Escape');
      const fav = await must(admin.from('opportunity_favorites').select('*').eq('user_id', tit.id));
      if (fav.length !== 1 || Object.keys(fav[0]).sort().join() !== 'created_at,franchise_id,place_id,user_id') throw new Error('favorito gravou mais que o ID');
    });

    await step('lista de visitas: cria, adiciona pela ficha, gera roteiro pelo Boi IA e marca visitado', async () => {
      await tp.getByRole('tab', { name: 'Listas de visitas' }).click();
      await tp.getByLabel('Nova lista de visitas').fill('Rota de terça – Centro');
      await tp.getByRole('button', { name: 'Criar lista' }).click();
      await tp.getByRole('heading', { name: 'Rota de terça – Centro' }).waitFor();
      await tp.getByRole('tab', { name: 'Favoritos' }).click();
      await tp.getByRole('button', { name: 'Ver ficha' }).first().click();
      const dlg = tp.getByRole('dialog');
      await dlg.getByLabel('Lista de visitas').selectOption({ label: 'Rota de terça – Centro' });
      await dlg.getByRole('button', { name: 'Adicionar' }).click();
      await dlg.getByRole('button', { name: 'Adicionado' }).waitFor();
      await dlg.getByRole('button', { name: 'Gerar roteiro' }).click();
      await dlg.getByText('Rascunho gerado por IA a partir dos materiais oficiais.', { exact: false }).waitFor({ timeout: 30000 });
      await tp.keyboard.press('Escape');
      await tp.getByRole('tab', { name: 'Listas de visitas' }).click();
      await tp.getByRole('button', { name: 'Marcar visitado' }).click();
      await tp.getByText('1 de 1 visitados', { exact: false }).waitFor();
      await snap(tp, 'oportunidades-listas', 1440);
    });

    await step('uso aparece no painel (buscas e fichas com custo estimado)', async () => {
      await ap.goto(`${BASE}/admin/mapa`);
      await ap.getByRole('tab', { name: 'Uso e custos' }).click();
      await ap.getByText(/\d+ buscas · \d+ fichas/).waitFor();
      await snap(ap, 'admin-mapa-uso', 1440);
    });

    const mctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const mp = await mctx.newPage();
    mp.on('pageerror', (e) => errors.push(e.message));
    await step('mobile 360: busca e listas', async () => {
      await login(mp, tit.email);
      await mp.goto(`${BASE}/portal/oportunidades`);
      await mp.getByLabel('Categoria').selectOption({ label: 'Casas de carnes' });
      await mp.getByRole('button', { name: 'Buscar' }).click();
      await mp.getByRole('heading', { name: /resultados/ }).waitFor();
      await snap(mp, 'oportunidades-busca', 360);
      await mp.getByRole('tab', { name: 'Listas de visitas' }).click();
      await mp.getByRole('heading', { name: 'Rota de terça – Centro' }).waitFor();
      await snap(mp, 'oportunidades-listas', 360);
    });

    await step('franqueadora desliga o mapa: portal mostra indisponível', async () => {
      await must(admin.from('map_settings').update({ enabled: false }).eq('id', true));
      await tp.goto(`${BASE}/portal/oportunidades`);
      await tp.getByText('Mapa indisponível no momento').waitFor();
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
    fakePlaces.kill();
    fakeAi.kill();
    const { id: _i, updated_at: _u, updated_by: _b, ...m } = originalMap;
    await admin.from('map_settings').update(m).eq('id', true);
    const { id: _ai, updated_at: _au, ...a } = originalAi;
    await admin.from('ai_settings').update(a).eq('id', true);
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-e2e.json'), JSON.stringify({ data: new Date().toISOString(), provedores: 'falsos (tests/fixtures/fake-places.mjs, fake-openai.mjs)', resultados: results, acessibilidade: axeReport }, null, 1));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nE2E P6: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
