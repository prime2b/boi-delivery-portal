// P9 · Galeria de criativos e Solicitação de material: cadastro e publicação pelo painel, vitrine por audiência, visualizador
// (imagem/vídeo), download assinado, favoritos, pedido da franquia → atendimento da franqueadora → entrega, notas internas
// escondidas, isolamento entre franquias, Marketing Studio como "Em breve" e axe/rolagem em 1366 e 390 px.
// Uso: node tests/e2e/p9-galeria.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p9/galeria');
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
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(40)]);
const png = (name) => ({ name, mimeType: 'image/png', buffer: PNG });
const mp4 = (name) => ({ name, mimeType: 'video/mp4', buffer: MP4 });

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const frA = (await must(admin.from('franchises').insert({ name: `Franquia Gal A ${run}` }).select('id').single())).id;
  const frB = (await must(admin.from('franchises').insert({ name: `Franquia Gal B ${run}` }).select('id').single())).id;
  const sa = await mk('gal-super', 'Superadmin Galeria');
  const ta = await mk('gal-tit-a', 'Titular A Galeria');
  const tb = await mk('gal-tit-b', 'Titular B Galeria');
  await must(admin.from('memberships').insert([
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
    { user_id: ta.id, franchise_id: frA, role_id: await roleId('titular'), status: 'active' },
    { user_id: tb.id, franchise_id: frB, role_id: await roleId('titular'), status: 'active' },
  ]));
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  const imgTitle = `Arte picanha ${run}`, vidTitle = `Vídeo institucional ${run}`, reqTitle = `Stories de sábado ${run}`;
  let reqUrl = '';
  try {
    await waitFor(BASE);
    const ctxA = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' });
    const ctxB = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' });
    const ctxS = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' });
    const [pa, pb, ps] = await Promise.all([ctxA.newPage(), ctxB.newPage(), ctxS.newPage()]);
    for (const p of [pa, pb, ps]) { p.on('pageerror', (e) => errors.push(e.message)); livePages.push(p); }
    await login(ps, sa.email, '');
    await login(pa, ta.email); await login(pb, tb.email);

    await step('Marketing Studio aparece como "Em breve", sem link, e a rota mostra o aviso (portal e painel)', async () => {
      await pa.getByRole('button', { name: 'Marketing', exact: true }).click();
      const item = pa.locator('.sidebar [aria-disabled="true"]', { hasText: 'Marketing Studio' });
      await item.waitFor();
      if (!(await item.innerText()).includes('Em breve')) throw new Error('sem a tag Em breve (portal)');
      if (await pa.locator('.sidebar a[href^="/portal/studio"]').count()) throw new Error('ainda existe link do Studio no menu (portal)');
      await pa.goto(`${BASE}/portal/studio`);
      await pa.getByRole('heading', { level: 1, name: /Marketing Studio/ }).waitFor();
      await pa.getByText('Estamos preparando o Marketing Studio').waitFor();
      await ps.goto(`${BASE}/admin`); await ps.getByRole('button', { name: 'Marketing', exact: true }).click();
      const adm = ps.locator('.sidebar [aria-disabled="true"]', { hasText: 'Marketing Studio' });
      await adm.waitFor();
      if (await ps.locator('.sidebar a[href^="/admin/studio"]').count()) throw new Error('ainda existe link do Studio no menu (painel)');
      await ps.goto(`${BASE}/admin/studio/aprovacoes`); await ps.getByText('Estamos preparando o Marketing Studio').waitFor();
    });

    await step('painel: adiciona imagem (audiência só da franquia A) e vídeo (toda a rede) e publica', async () => {
      await ps.goto(`${BASE}/admin/galeria`);
      await ps.getByRole('heading', { level: 1, name: 'Galeria de criativos' }).waitFor();
      await ps.getByRole('button', { name: 'Adicionar à galeria' }).click();
      await ps.getByLabel('Arquivo(s)').setInputFiles(png('picanha.png'));
      await ps.getByLabel('Título', { exact: true }).fill(imgTitle);
      await ps.getByRole('dialog').getByLabel('Categoria').selectOption('promocoes');
      await ps.getByLabel('Formato (opcional)').fill('Feed 1080×1080');
      await ps.getByLabel(/Etiquetas/).fill('picanha, Feed, sábado');
      await ps.getByRole('button', { name: 'Criar item' }).click();
      await ps.waitForURL(/\/admin\/galeria\/[0-9a-f-]{36}/);
      await ps.getByText('Rascunho').first().waitFor();
      await ps.getByRole('radio', { name: 'Franquias' }).check();
      await ps.getByLabel(`Franquia Gal A ${run}`).check();
      await ps.getByRole('button', { name: 'Publicar', exact: true }).click();
      await ps.getByText(/Publicado: as franquias da audiência/).waitFor();

      await ps.goto(`${BASE}/admin/galeria`);
      await ps.getByRole('button', { name: 'Adicionar à galeria' }).click();
      await ps.getByLabel('Arquivo(s)').setInputFiles(mp4('institucional.mp4'));
      await ps.getByLabel('Título', { exact: true }).fill(vidTitle);
      await ps.getByLabel('Capa do vídeo (imagem, opcional)').setInputFiles(png('capa.png'));
      await ps.getByRole('button', { name: 'Criar item' }).click();
      await ps.waitForURL(/\/admin\/galeria\/[0-9a-f-]{36}/);
      await ps.getByRole('button', { name: 'Publicar', exact: true }).click();
      await ps.getByText(/Publicado: as franquias da audiência/).waitFor();
    });

    await step('publicar sem salvar audiência não é possível por outra rota: rascunho some para a franquia', async () => {
      await ps.goto(`${BASE}/admin/galeria`);
      await ps.getByRole('button', { name: 'Adicionar à galeria' }).click();
      await ps.getByLabel('Arquivo(s)').setInputFiles([png(`lote-a-${run}.png`), png(`lote-b-${run}.png`)]);
      await ps.route('**/storage/v1/object/gallery/**', async (r) => { await new Promise((x) => setTimeout(x, 800)); await r.continue(); });
      await ps.getByRole('button', { name: 'Criar 2 itens' }).click();
      const bar = ps.getByRole('progressbar', { name: 'Progresso do envio dos arquivos' });
      await bar.waitFor();
      await ps.getByText(/arquivo 1 de 2/).waitFor();
      await ps.getByRole('button', { name: 'Cancelar' }).isDisabled().then((d) => { if (!d) throw new Error('Cancelar deveria ficar bloqueado durante o envio'); });
      await bar.waitFor({ state: 'detached', timeout: 20000 });
      await ps.unroute('**/storage/v1/object/gallery/**');
      await ps.getByRole('link', { name: new RegExp(`lote a ${run}`) }).waitFor();
      await pa.goto(`${BASE}/portal/galeria`); await pa.getByRole('heading', { level: 1, name: 'Galeria de criativos' }).waitFor();
      await pa.getByRole('button', { name: new RegExp(imgTitle) }).waitFor();
      if (await pa.getByRole('button', { name: new RegExp(`lote a ${run}`) }).count()) throw new Error('rascunho apareceu na vitrine');
    });

    await step('vitrine: franquia A vê imagem e vídeo; franquia B vê só o vídeo (audiência)', async () => {
      await pa.getByRole('button', { name: new RegExp(vidTitle) }).waitFor();
      await pb.goto(`${BASE}/portal/galeria`); await pb.getByRole('heading', { level: 1, name: 'Galeria de criativos' }).waitFor();
      await pb.getByRole('button', { name: new RegExp(vidTitle) }).waitFor();
      if (await pb.getByRole('button', { name: new RegExp(imgTitle) }).count()) throw new Error('franquia B enxerga arte da franquia A');
    });

    await step('filtros e busca: tipo Vídeos, etiqueta e categoria', async () => {
      await pa.goto(`${BASE}/portal/galeria`); await pa.getByRole('button', { name: new RegExp(imgTitle) }).waitFor();
      await pa.getByRole('button', { name: /^Vídeos/ }).click();
      if (await pa.getByRole('button', { name: new RegExp(imgTitle) }).count()) throw new Error('filtro de vídeos mostrou imagem');
      await pa.getByRole('button', { name: /^Tudo/ }).click();
      await pa.getByLabel('Buscar na galeria').fill('sábado');
      await pa.getByRole('button', { name: new RegExp(imgTitle) }).waitFor();
      if (await pa.getByRole('button', { name: new RegExp(vidTitle) }).count()) throw new Error('busca por etiqueta mostrou item sem a etiqueta');
      await pa.getByLabel('Buscar na galeria').fill('');
      await pa.getByRole('button', { name: 'Promoções', exact: true }).click();
      await pa.getByRole('button', { name: new RegExp(imgTitle) }).waitFor();
      if (await pa.getByRole('button', { name: new RegExp(vidTitle) }).count()) throw new Error('categoria não filtrou');
    });

    await step('visualizador: imagem com detalhes, download por link assinado, favorito; vídeo com player', async () => {
      await pa.goto(`${BASE}/portal/galeria`);
      await pa.getByRole('button', { name: new RegExp(imgTitle) }).click();
      const dlg = pa.getByRole('dialog');
      await dlg.getByText('Feed 1080×1080').waitFor();
      await dlg.getByText('#picanha').waitFor();
      await dlg.getByRole('img', { name: imgTitle }).waitFor();
      const [pop] = await Promise.all([ctxA.waitForEvent('page'), dlg.getByRole('button', { name: 'Baixar arquivo' }).click()]);
      await pop.close();
      await dlg.getByRole('button', { name: new RegExp(`Favoritar ${imgTitle}`) }).click();
      await dlg.getByRole('button', { name: new RegExp(`Remover ${imgTitle} dos favoritos`) }).waitFor();
      await pa.keyboard.press('Escape');
      await pa.getByRole('button', { name: new RegExp(vidTitle) }).click();
      await pa.getByRole('dialog').locator('video').waitFor();
      await pa.keyboard.press('Escape');
      const n = (await admin.from('download_events').select('id', { count: 'exact', head: true }).eq('user_id', ta.id).eq('content_type', 'gallery_item')).count;
      if (n !== 1) throw new Error(`download registrado ${n}x`);
      await pa.getByRole('button', { name: 'Somente favoritos' }).click();
      await pa.getByRole('button', { name: new RegExp(imgTitle) }).waitFor();
    });

    await step('acesso direto ao arquivo da franquia A pelo Storage é negado à franquia B', async () => {
      const item = await must(admin.from('gallery_items').select('storage_path').eq('title', imgTitle).single());
      const r = await pb.evaluate(async (p) => {
        const mod = await import('/src/lib/supabase.ts');
        const { data, error } = await mod.supabase.storage.from('gallery').createSignedUrl(p, 60);
        return { url: data?.signedUrl ?? null, error: error?.message ?? null };
      }, item.storage_path);
      if (r.url) throw new Error('franquia B recebeu URL assinada de arte alheia');
    });

    await step('franquia A solicita material com referência e acompanha o andamento', async () => {
      await pa.goto(`${BASE}/portal/solicitacoes`);
      await pa.getByRole('heading', { level: 1, name: 'Solicitar material' }).waitFor();
      await pa.getByText('Nenhuma solicitação ainda').waitFor();
      await pa.getByRole('link', { name: 'Nova solicitação' }).click();
      await pa.getByRole('button', { name: 'Enviar solicitação' }).click();
      await pa.getByText(/título com pelo menos 4/).waitFor();
      await pa.getByLabel('Título do pedido').fill(reqTitle);
      await pa.getByLabel('Descreva o material').fill('Arte de stories com a promoção de picanha, fundo vermelho e o logo da franquia.');
      await pa.getByLabel(/Formato ou canal/).fill('Stories 1080×1920');
      await pa.getByLabel('Referências (opcional)').setInputFiles(png('logo.png'));
      await pa.getByRole('button', { name: 'Enviar solicitação' }).click();
      await pa.getByText(/Informe até quando/).waitFor();
      const d = new Date(Date.now() + 5 * 86400_000); const iso = d.toISOString().slice(0, 10);
      await pa.getByLabel('Preciso até').fill(iso);
      await pa.getByRole('button', { name: 'Enviar solicitação' }).click();
      await pa.waitForURL(/\/portal\/solicitacoes\/[0-9a-f-]{36}$/);
      reqUrl = new URL(pa.url()).pathname.replace('/portal', '');
      await pa.getByText('Solicitação enviada.').waitFor();
      await pa.getByRole('heading', { name: /Pedido #\d+/ }).waitFor();
      await pa.getByRole('list', { name: 'Andamento do pedido' }).waitFor();
      await pa.getByText('logo.png').waitFor();
      await pa.getByRole('button', { name: 'Cancelar solicitação' }).waitFor();
    });

    await step('equipe é avisada; fila da franqueadora mostra o pedido; franquia B não acessa por URL', async () => {
      await ps.goto(`${BASE}/admin/solicitacoes`);
      await ps.getByRole('heading', { level: 1, name: 'Solicitações de material' }).waitFor();
      await ps.getByRole('link', { name: new RegExp(reqTitle) }).waitFor();
      const n = (await admin.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', sa.id).like('event_key', 'matreq:%:created')).count;
      if (!(n >= 1)) throw new Error('superadmin não foi notificado');
      await pb.goto(`${BASE}/portal${reqUrl}`);
      await pb.getByText('Solicitação indisponível').waitFor();
    });

    await step('atendimento: análise, pergunta à franquia, nota interna escondida e resposta', async () => {
      await ps.getByRole('link', { name: new RegExp(reqTitle) }).click();
      await ps.getByRole('heading', { name: /Pedido #\d+/ }).waitFor();
      await ps.getByLabel('Mudar status para').selectOption('aguardando_informacoes');
      await ps.getByRole('button', { name: 'Aplicar' }).isDisabled();
      await ps.getByLabel(/Motivo ou o que falta/).fill('Qual o preço da picanha na promoção?');
      await ps.getByRole('button', { name: 'Aplicar' }).click();
      await ps.getByText(/Status atualizado para “Aguardando você”/).waitFor();
      await ps.getByLabel('Mensagem').fill('Cliente pediu urgência, priorizar.');
      await ps.getByLabel(/Nota interna/).check();
      await ps.getByRole('button', { name: 'Enviar' }).click();
      await ps.getByText('Nota interna ·').waitFor();
      await pa.goto(`${BASE}/portal${reqUrl}`);
      await pa.getByText('Aguardando você').first().waitFor();
      await pa.getByText('Qual o preço da picanha na promoção?').waitFor();
      if (await pa.getByText('Cliente pediu urgência').count()) throw new Error('franquia viu a nota interna');
      await pa.getByLabel('Mensagem').fill('R$ 49,90 o kg, até domingo.');
      await pa.getByRole('button', { name: 'Enviar' }).click();
      await pa.getByText('R$ 49,90 o kg, até domingo.').waitFor();
    });

    await step('entrega: não conclui sem arquivo; com arquivo a franquia baixa o material', async () => {
      await ps.goto(`${BASE}/admin${reqUrl}`);
      await ps.getByRole('heading', { name: /Pedido #\d+/ }).waitFor();
      await ps.getByLabel('Mudar status para').selectOption('em_producao');
      await ps.getByRole('button', { name: 'Aplicar' }).click();
      await ps.getByText(/Status atualizado para “Em produção”/).waitFor();
      await ps.getByLabel('Mudar status para').selectOption('entregue');
      await ps.getByRole('button', { name: 'Aplicar' }).click();
      await ps.getByText(/Anexe ao menos um arquivo de entrega/).first().waitFor();
      await ps.locator('section:has(h2:text("Arquivos de entrega")) input[type=file]').setInputFiles(png('stories-final.png'));
      await ps.locator('section:has(h2:text("Referências da franquia"))').getByText('logo.png').waitFor();
      await ps.getByLabel('Mudar status para').selectOption('entregue');
      await ps.getByRole('button', { name: 'Aplicar' }).click();
      await ps.getByText(/Status atualizado para “Entregue”/).waitFor();
      await pa.goto(`${BASE}/portal${reqUrl}`);
      await pa.getByRole('region', { name: 'Material entregue' }).waitFor();
      await pa.getByText('stories-final.png').waitFor();
      const [pop] = await Promise.all([ctxA.waitForEvent('page'), pa.getByRole('region', { name: 'Material entregue' }).getByRole('button', { name: 'Baixar' }).click()]);
      await pop.waitForURL(/\/storage\/v1\/object\/sign\//, { timeout: 8000 }).catch(() => undefined);
      await pop.close();
      if (await pa.getByRole('button', { name: 'Cancelar solicitação' }).count()) throw new Error('pedido entregue ainda pode ser cancelado');
    });

    await step('franquia cancela pedido novo e ele sai da fila de abertas', async () => {
      await pa.goto(`${BASE}/portal/solicitacoes/nova`);
      await pa.getByLabel('Título do pedido').fill(`Pedido para cancelar ${run}`);
      await pa.getByLabel('Descreva o material').fill('Pedido de teste que será cancelado em seguida.');
      await pa.getByLabel('Preciso até').fill(new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10));
      await pa.getByRole('button', { name: 'Enviar solicitação' }).click();
      await pa.waitForURL(/\/portal\/solicitacoes\/[0-9a-f-]{36}$/);
      pa.once('dialog', (d) => d.accept());
      await pa.getByRole('button', { name: 'Cancelar solicitação' }).click();
      await pa.getByText('Pedido cancelado pela franquia.').first().waitFor();
      await ps.goto(`${BASE}/admin/solicitacoes`);
      await ps.getByRole('heading', { level: 1, name: 'Solicitações de material' }).waitFor();
      if (await ps.getByRole('link', { name: new RegExp(`Pedido para cancelar ${run}`) }).count()) throw new Error('cancelado ainda está entre as abertas');
      await ps.getByRole('button', { name: 'Recusadas e canceladas' }).click();
      await ps.getByRole('link', { name: new RegExp(`Pedido para cancelar ${run}`) }).waitFor();
    });

    await step('home do portal e do painel trazem os atalhos novos e o Studio como Em breve', async () => {
      await pa.goto(`${BASE}/portal`); await pa.getByRole('heading', { level: 1 }).first().waitFor();
      await pa.getByRole('link', { name: /Galeria de criativos/ }).first().waitFor();
      await pa.getByRole('link', { name: /Solicitar material/ }).first().waitFor();
      await pa.getByRole('group', { name: 'Marketing Studio, em breve' }).waitFor();
      await ps.goto(`${BASE}/admin`); await ps.getByRole('heading', { level: 1 }).first().waitFor();
      await ps.getByRole('link', { name: /Solicitações de material/ }).first().waitFor();
      await ps.getByRole('group', { name: 'Marketing Studio, em breve' }).waitFor();
    });

    await step('acessibilidade (axe) e rolagem em 1366 px: galeria, visualizador, solicitações e painel', async () => {
      await pa.goto(`${BASE}/portal/galeria`); await pa.getByRole('button', { name: new RegExp(imgTitle) }).waitFor(); await snap(pa, 'portal-galeria', 1366);
      await pa.getByRole('button', { name: new RegExp(imgTitle) }).click(); await pa.getByRole('dialog').waitFor(); await snap(pa, 'portal-galeria-visualizador', 1366); await pa.keyboard.press('Escape');
      await pa.goto(`${BASE}/portal/solicitacoes`); await pa.getByRole('link', { name: new RegExp(reqTitle) }).waitFor(); await snap(pa, 'portal-solicitacoes', 1366);
      await pa.goto(`${BASE}/portal/solicitacoes/nova`); await pa.getByLabel('Título do pedido').waitFor(); await snap(pa, 'portal-solicitacao-nova', 1366);
      await pa.goto(`${BASE}/portal${reqUrl}`); await pa.getByRole('heading', { name: /Pedido #\d+/ }).waitFor(); await snap(pa, 'portal-solicitacao-detalhe', 1366);
      await pa.goto(`${BASE}/portal/studio`); await pa.getByText('Estamos preparando').waitFor(); await snap(pa, 'portal-studio-em-breve', 1366);
      await ps.goto(`${BASE}/admin/galeria`); await ps.getByRole('link', { name: new RegExp(imgTitle) }).waitFor(); await snap(ps, 'admin-galeria', 1366);
      await ps.getByRole('link', { name: new RegExp(imgTitle) }).click(); await ps.getByLabel('Título', { exact: true }).waitFor(); await snap(ps, 'admin-galeria-item', 1366);
      await ps.goto(`${BASE}/admin/solicitacoes`); await ps.getByRole('button', { name: 'Todas', exact: true }).click(); await ps.getByRole('link', { name: new RegExp(reqTitle) }).waitFor(); await snap(ps, 'admin-solicitacoes', 1366);
      await ps.goto(`${BASE}/admin${reqUrl}`); await ps.getByRole('heading', { name: /Pedido #\d+/ }).waitFor(); await snap(ps, 'admin-solicitacao-detalhe', 1366);
      await ps.goto(`${BASE}/admin`); await ps.getByRole('heading', { level: 1 }).waitFor(); await snap(ps, 'admin-visao-geral', 1366);
      const bad = axeReport.filter((r) => r.largura === 1366 && (r.violacoes.length || r.rolagemHorizontalPx > 0));
      if (bad.length) throw new Error(JSON.stringify(bad).slice(0, 380));
    });

    await step('celular (390 px): galeria, pedido e painel sem rolagem horizontal e sem violações', async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
      const m = await ctx.newPage(); m.on('pageerror', (e) => errors.push(e.message));
      await login(m, ta.email);
      await m.goto(`${BASE}/portal/galeria`); await m.getByRole('button', { name: new RegExp(imgTitle) }).waitFor(); await snap(m, 'm-portal-galeria', 390);
      await m.getByRole('button', { name: new RegExp(imgTitle) }).click(); await m.getByRole('dialog').waitFor(); await snap(m, 'm-portal-galeria-visualizador', 390); await m.keyboard.press('Escape');
      await m.goto(`${BASE}/portal/solicitacoes/nova`); await m.getByLabel('Título do pedido').waitFor(); await snap(m, 'm-portal-solicitacao-nova', 390);
      await m.goto(`${BASE}/portal${reqUrl}`); await m.getByRole('heading', { name: /Pedido #\d+/ }).waitFor(); await snap(m, 'm-portal-solicitacao-detalhe', 390);
      const bad = axeReport.filter((r) => r.largura === 390 && (r.violacoes.length || r.rolagemHorizontalPx > 0));
      if (bad.length) throw new Error(JSON.stringify(bad).slice(0, 380));
    });

    await step('sem erros de JavaScript no navegador', async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(' | ')); });
  } finally {
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'resultado.json'), JSON.stringify({ results, axeReport }, null, 2));
    await browser.close(); vite.kill();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passos ok`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
