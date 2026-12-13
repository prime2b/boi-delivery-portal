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
const out = path.join(root, 'docs/p9/brandkit');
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




const DIR = process.env.BRANDKIT_DIR;
const REUSE = !!process.env.BRANDKIT_REUSE; // reaproveita a base já importada (só para repetir os passos da vitrine)
const stepI = (n, f) => (REUSE ? Promise.resolve() : step(n, f));
if (!DIR) { console.log('p9-brandkit ignorado: defina BRANDKIT_DIR com o catálogo (.json) e os pacotes (.zip) oficiais.'); process.exit(0); }
const find = (re) => { const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])); return walk(DIR).filter((f) => re.test(f)); };

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const fr = (await must(admin.from('franchises').insert({ name: `Franquia BK ${run}` }).select('id').single())).id;
  const sa = await mk('bk-super', 'Superadmin Brand Kit'); const ti = await mk('bk-tit', 'Titular Brand Kit');
  await must(admin.from('memberships').insert([{ user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' }, { user_id: ti.id, franchise_id: fr, role_id: await roleId('titular'), status: 'active' }]));
  if (!REUSE) await must(admin.from('brand_kit_assets').delete().not('id', 'is', null)); // base limpa para a contagem
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch(); const errors = []; let first;
  const catalogFile = find(/Catalogo_Ativos.*\.json$/)[0]; const zipFiles = find(/\.zip$/).filter((f) => /Brand_Kit_v1\.2_Portal|Acervo_159|Materiais_Franquias/.test(f));
  try {
    await waitFor(BASE);
    const ctxS = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' }); const ps = await ctxS.newPage(); ps.on('pageerror', (e) => errors.push(e.message));
    await login(ps, sa.email, '');
    const cat = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
    const expectedOk = cat.assets.filter((a) => zipFiles.some((z) => path.basename(z) === a.package)).length;

    await step('menu: Marketing > Brand Kit existe no painel', async () => {
      await ps.goto(`${BASE}/admin`); await ps.getByRole('button', { name: 'Marketing', exact: true }).click();
      await ps.locator('.sidebar').getByRole('link', { name: 'Brand Kit', exact: true }).click();
      await ps.getByRole('heading', { level: 1, name: 'Brand Kit' }).waitFor();
    });
    await stepI('importador: valida o catálogo, confere SHA-256 dos ZIPs e mostra a prévia (pacote ausente, duplicatas, pendências)', async () => {
      await ps.getByRole('tab', { name: 'Importar catálogo' }).click();
      await ps.locator('#imp-cat').setInputFiles(catalogFile); await ps.locator('#imp-zip').setInputFiles(zipFiles);
      await ps.getByRole('button', { name: 'Validar e pré-visualizar' }).click();
      await ps.getByText(/Prévia da importação/).waitFor({ timeout: 280000 });
      const txt = await ps.locator('.card', { hasText: 'Prévia da importação' }).innerText(); first = txt;
      if (!/Materiais_Franquias.*NÃO recebido/.test(txt.replace(/\n/g, ' '))) throw new Error('não avisou do pacote ausente');
      if (!/duplicado\(s\) por SHA-256/.test(txt)) throw new Error('sem contagem de duplicatas');
      console.log('   prévia:', txt.replace(/\s+/g, ' ').slice(0, 420));
    });
    await stepI('importador: envia tudo em lotes, registra e emite relatório', async () => {
      await ps.getByRole('button', { name: /^Importar \d+ arquivo/ }).click();
      await ps.getByText('Relatório da importação').waitFor({ timeout: 900000 });
      const rep = await ps.getByRole('status').filter({ hasText: 'criados' }).innerText(); console.log('   relatório:', rep);
      const n = (await admin.from('brand_kit_assets').select('id', { count: 'exact', head: true })).count;
      if (n < 200) throw new Error(`apenas ${n} registros criados`);
      const hidden = (await admin.from('brand_kit_assets').select('id', { count: 'exact', head: true }).neq('visibility', 'hidden')).count;
      if (hidden !== 0) throw new Error('importação publicou algo sozinha');
    });
    await stepI('idempotência: importar de novo não duplica nada', async () => {
      const before = (await admin.from('brand_kit_assets').select('id', { count: 'exact', head: true })).count;
      await ps.getByRole('button', { name: 'Validar e pré-visualizar' }).click(); await ps.getByText(/Prévia da importação/).waitFor({ timeout: 280000 });
      await ps.getByRole('button', { name: /^Importar \d+ arquivo/ }).click(); await ps.getByText('Relatório da importação').waitFor({ timeout: 900000 });
      const after = (await admin.from('brand_kit_assets').select('id', { count: 'exact', head: true })).count;
      if (before !== after) throw new Error(`${before} → ${after}`);
      const objs = (await admin.storage.from('brand-kit').list('files', { limit: 1000 })).data.length;
      console.log('   registros:', after, '· pastas de arquivo no Storage:', objs);
    });
    await step('franqueado não vê nada antes da liberação', async () => {
      const ctxT = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' }); globalThis.pt = await ctxT.newPage(); globalThis.pt.on('pageerror', (e) => errors.push(e.message));
      await login(globalThis.pt, ti.email); await globalThis.pt.goto(`${BASE}/portal/brand-kit`);
      if (!REUSE) await globalThis.pt.getByText('O Brand Kit ainda não foi liberado').waitFor();
    });
    await stepI('franqueadora libera conforme o catálogo (aprovado / referência histórica; restritos ficam só para a franqueadora)', async () => {
      await ps.getByRole('tab', { name: 'Ativos' }).click();
      await ps.getByRole('button', { name: 'Liberar conforme o catálogo' }).click();
      await ps.getByText(/liberado\(s\) conforme o catálogo/).waitFor({ timeout: 60000 });
      const vis = await admin.from('brand_kit_assets').select('visibility,status').neq('visibility', 'hidden');
      if (!vis.data.some((r) => r.visibility === 'franchisees') || !vis.data.some((r) => r.visibility === 'franchisor')) throw new Error('níveis de acesso não aplicados');
      const hist = (await admin.from('brand_kit_assets').select('id', { count: 'exact', head: true }).eq('status', 'historical_reference').eq('visibility', 'franchisees')).count;
      if (hist < 150) throw new Error(`referências históricas liberadas: ${hist}`);
    });
    const pt = () => globalThis.pt;
    await step('vitrine: cabeçalho, versão, acesso rápido e contadores', async () => {
      await pt().goto(`${BASE}/portal/brand-kit`); await pt().getByRole('heading', { level: 1, name: 'Brand Kit' }).waitFor();
      await pt().getByText(/Versão 1\.2/).waitFor(); await pt().getByRole('button', { name: 'Visualizar Brand Book' }).waitFor(); await pt().getByRole('button', { name: 'Baixar Brand Kit' }).waitFor();
      await pt().getByRole('heading', { name: 'Acesso rápido' }).waitFor(); await pt().getByRole('tab', { name: /Campanhas/ }).waitFor();
      await snap(pt(), 'visao-geral', 1366);
    });
    await step('Pastas: Logotipos, Posts (acervo por mês), Mascote, Brand Book e Identidade visual; navegação, trilha e busca global', async () => {
      await pt().getByRole('tab', { name: /^Pastas/ }).click();
      for (const n of ['Brand Book', 'Logotipos', 'Mascote', 'Posts', 'Identidade visual']) await pt().getByRole('button', { name: new RegExp(`^Abrir a pasta ${n},`) }).waitFor();
      await pt().getByRole('button', { name: /^Abrir a pasta Posts,/ }).click();
      await pt().getByRole('button', { name: /^Abrir a pasta Outubro,/ }).waitFor();
      const meses = await pt().getByRole('button', { name: /^Abrir a pasta (Janeiro|Fevereiro|Março|Maio|Junho|Julho|Agosto|Setembro|Outubro|Novembro),/ }).count();
      if (meses < 8) throw new Error(`pastas de meses: ${meses}`);
      await pt().getByRole('button', { name: /^Abrir a pasta Outubro,/ }).click(); await pt().getByRole('button', { name: /^Selecionar todos \(/ }).waitFor();
      await pt().getByRole('navigation', { name: 'Pasta atual' }).getByRole('button', { name: 'Posts' }).click();
      await pt().getByRole('navigation', { name: 'Pasta atual' }).getByRole('button', { name: 'Pastas' }).click();
      await pt().getByRole('button', { name: /^Abrir a pasta Logotipos,/ }).click(); await pt().getByRole('button', { name: /^Abrir a pasta Logo Dark,/ }).waitFor();
      await pt().getByLabel('Buscar em todas as pastas').fill('página 05'); await pt().getByRole('button', { name: /Baixar Brand Book • página 05/ }).waitFor();
      await snap(pt(), 'pastas-real', 1366);
    });
    await step('Brand Book: PDF, apresentação e 18 páginas; visualizador do PDF; navegação', async () => {
      await pt().getByRole('tab', { name: /^Brand Book/ }).click(); await pt().getByRole('heading', { name: 'Páginas' }).waitFor();
      await pt().getByRole('button', { name: /Ver Brand Book oficial/ }).waitFor();
      await pt().getByRole('button', { name: /Visualizar Brand Book oficial/ }).first().click();
      await pt().locator('iframe.bk-pdf').waitFor(); await pt().getByRole('button', { name: 'Tela cheia' }).waitFor(); await pt().keyboard.press('Escape');
      await pt().getByRole('button', { name: 'Visualizar Brand Book • página 01' }).click(); await pt().getByRole('button', { name: 'Próximo item' }).click();
      await pt().getByRole('heading', { name: 'Brand Book • página 02' }).waitFor(); await pt().keyboard.press('Escape'); await snap(pt(), 'brand-book', 1366);
    });
    await step('Logotipos: Dark, Light e Ícone com seletor de fundo; download individual com URL assinada', async () => {
      await pt().getByRole('tab', { name: /^Logotipos/ }).click(); await pt().getByRole('heading', { name: 'Logo Dark' }).waitFor(); await pt().getByRole('heading', { name: 'Ícone oficial' }).waitFor();
      await pt().getByRole('radio', { name: 'Vermelho Boi' }).first().click();
      if (await pt().getByText(/boi-delivery\.ai|originais-restritos/).count()) throw new Error('arquivo restrito apareceu ao franqueado');
      const [dl] = await Promise.all([pt().waitForEvent('download'), pt().getByRole('button', { name: /^Baixar Logo/ }).first().click()]);
      if (!/logo/i.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
      const n = (await admin.from('download_events').select('id', { count: 'exact', head: true }).eq('content_type', 'brand_kit_asset')).count; if (n < 1) throw new Error('download não registrado');
      await snap(pt(), 'logotipos', 1366);
    });
    await step('Mascote: galeria, traços do personagem e itens em desenvolvimento (sem character sheet inventado)', async () => {
      await pt().getByRole('tab', { name: /^Mascote/ }).click(); await pt().getByText('Focinho rosado').waitFor(); await pt().getByText('Character sheet master').waitFor();
      await pt().getByText('Poses', { exact: true }).first().waitFor(); await snap(pt(), 'mascote', 1366);
    });
    await step('Identidade visual: paleta (HEX/RGB/copiar, sem CMYK), tipografia e universo gráfico em desenvolvimento', async () => {
      await pt().getByRole('tab', { name: /^Identidade visual/ }).click();
      await pt().getByText('#791215').first().waitFor(); await pt().getByText('RGB 121, 18, 21').waitFor();
      if (await pt().getByText(/CMYK:?\s*\d/).count()) throw new Error('CMYK definitivo exibido');
      await pt().getByRole('link', { name: /Página oficial da fonte/ }).first().waitFor();
      await pt().getByText('Biblioteca vetorial de grafismos').waitFor(); await snap(pt(), 'identidade', 1366);
    });
    await step('Campanhas: acervo identificado como referência, busca, filtros por linha/mês/formato, lista e seleção múltipla em ZIP', async () => {
      await pt().getByRole('tab', { name: /^Campanhas/ }).click(); await pt().getByText(/Acervo de referência/).waitFor();
      const total = Number((await pt().getByRole('status').filter({ hasText: 'itens' }).first().innerText()).match(/\d+/)[0]); if (total < 150) throw new Error(`campanhas visíveis: ${total}`);
      await pt().getByLabel('Mês').selectOption({ label: 'Outubro' }); await pt().waitForTimeout(400);
      const t2 = Number((await pt().getByRole('status').filter({ hasText: 'itens' }).first().innerText()).match(/\d+/)[0]); if (!(t2 > 0 && t2 < total)) throw new Error(`filtro de mês: ${t2}/${total}`);
      await pt().getByLabel('Mês').selectOption(''); await pt().getByLabel('Linha de comunicação').selectOption({ label: 'Gastronomia e comercial' });
      await pt().getByRole('button', { name: 'Lista' }).click(); await pt().locator('.bk-card.is-list').first().waitFor();
      await pt().getByRole('button', { name: 'Grade' }).click(); await pt().getByLabel('Buscar campanhas por nome ou etiqueta').fill('carrossel');
      await pt().getByRole('button', { name: /^Selecionar todos \(/ }).click();
      const [dl] = await Promise.all([pt().waitForEvent('download', { timeout: 120000 }), pt().getByRole('button', { name: /Baixar selecionados/ }).click()]);
      if (!/\.zip$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
      await snap(pt(), 'campanhas', 1366);
    });
    await step('Franquias: material restrito à franqueadora não aparece ao franqueado; Banco de imagens e Templates em desenvolvimento', async () => {
      await pt().getByRole('tab', { name: /^Franquias/ }).click(); await pt().getByText('Nenhum material liberado').waitFor();
      await pt().getByRole('tab', { name: /^Banco de imagens/ }).click(); await pt().getByText('Banco fotográfico em desenvolvimento').waitFor();
      await pt().getByRole('tab', { name: /^Templates/ }).click(); await pt().getByText('Templates em desenvolvimento').waitFor(); await pt().getByText('Captação de franqueados').waitFor();
    });
    await step('segurança: franqueado não lê objetos restritos, logs nem substitui arquivos (API/Storage)', async () => {
      const row = (await admin.from('brand_kit_assets').select('id,storage_path').eq('visibility', 'franchisor').not('storage_path', 'is', null).limit(1).single()).data;
      const r = await pt().evaluate(async (p) => { const m = await import('/src/lib/supabase.ts'); const a = await m.supabase.storage.from('brand-kit').createSignedUrl(p, 60); const b = await m.supabase.from('brand_kit_activity_logs').select('id').limit(1); const c = await m.supabase.rpc('set_brand_kit_status', { p_ids: [], p_status: 'approved' }); return { url: a.data?.signedUrl ?? null, logs: b.data?.length ?? -1, rpc: c.error?.code }; }, row.storage_path);
      if (r.url) throw new Error('URL assinada de arquivo restrito'); if (r.logs !== 0) throw new Error('franqueado lê histórico'); if (r.rpc !== '42501') throw new Error(`RPC de aprovação: ${r.rpc}`);
    });
    await step('acessibilidade (axe) e rolagem: vitrine em 1366 e celular (390 px)', async () => {
      const bad = axeReport.filter((x) => x.violacoes.length || x.rolagemHorizontalPx > 0); if (bad.length) throw new Error(JSON.stringify(bad).slice(0, 380));
      const m = await (await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' })).newPage(); await login(m, ti.email);
      for (const a of ['', 'logotipos', 'campanhas', 'identidade']) { await m.goto(`${BASE}/portal/brand-kit${a ? `?aba=${a}` : ''}`); await m.getByRole('heading', { level: 1, name: 'Brand Kit' }).waitFor(); await m.waitForTimeout(700); await snap(m, `m-${a || 'visao'}`, 390); }
      const bad2 = axeReport.filter((x) => x.largura === 390 && (x.violacoes.length || x.rolagemHorizontalPx > 0)); if (bad2.length) throw new Error(JSON.stringify(bad2).slice(0, 380));
    });
    await step('painel: tela de ativos filtra, edita e arquiva; atividade registra', async () => {
      await ps.goto(`${BASE}/admin/brand-kit`); await ps.getByRole('tab', { name: 'Ativos' }).click(); await ps.getByRole('button', { name: /^Editar / }).first().waitFor();
      await snap(ps, 'admin-ativos', 1366);
      await ps.getByRole('tab', { name: 'Atividade' }).click(); await ps.locator('.feed li').first().waitFor();
    });
    await step('sem erros de JavaScript no navegador', async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(' | ')); });
  } finally {
    fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'relatorio-brandkit.json'), JSON.stringify({ results, axeReport, previa: first }, null, 2));
    await browser.close(); vite.kill();
  }
  const failed = results.filter((r) => !r.ok).length; console.log(`\n${results.length - failed}/${results.length} passos ok`); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
