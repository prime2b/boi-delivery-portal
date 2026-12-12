// E2E da P8 no navegador: automação editorial do Boi Conecta e do Marketing. Marketing vê a automação desligada e não
// configura; superadmin (MFA) liga; marketing gera rascunho agora (provedor FALSO, só teste); o post fica em revisão;
// a campanha gerada só publica depois de revisão humana (ajustes → reenvio → aprovação). Telas a 1440 e 360 com axe.
// Uso: node tests/e2e/p8.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p8/capturas');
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
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  const sa = await mk('p8-super', 'Superadmin P8');
  const mkt = await mk('p8-marketing', 'Marketing P8');
  await must(admin.from('memberships').insert([
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
    { user_id: mkt.id, franchise_id: null, role_id: await roleId('marketing'), status: 'active' },
  ]));
  // Provedor de texto FALSO (somente teste) e automação desligada, com audiência definida para poder ser ligada na tela.
  const fake = spawn('node', ['tests/fixtures/fake-openai.mjs', '54399'], { cwd: root, stdio: 'ignore' });
  await admin.from('generation_jobs').update({ status: 'cancelled', error: 'limpeza do E2E' }).in('status', ['queued', 'running']);
  await must(admin.from('ai_settings').update({ price_input_mtok: 0.25, price_output_mtok: 2 }).eq('id', true));
  await must(admin.from('editorial_configs').update({ enabled: false, instructions: null, weekly_limit: 21, monthly_budget_usd: 5, audience: [{ kind: 'all' }], template_ids: [] }).in('kind', ['feed_post', 'marketing_campaign']));
  // Espera a tarefa manual do usuário de marketing terminar (o histórico pode ter tarefas antigas de outros testes).
  const job = async (kind) => {
    for (let i = 0; i < 90; i++) {
      const j = (await must(admin.from('generation_jobs').select('id,status,error,feed_post_id,campaign_id').eq('kind', kind).eq('requested_by', mkt.id).order('created_at', { ascending: false }).limit(1)))[0];
      if (j && ['succeeded', 'failed', 'cancelled'].includes(j.status)) { if (j.status !== 'succeeded') throw new Error(`tarefa ${j.status}: ${j.error}`); return j; }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('tarefa não terminou');
  };

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  let saSecret = '', mkSecret = '', campaignId = '';
  try {
    await waitFor(BASE);
    const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const sp = await sctx.newPage();
    sp.on('pageerror', (e) => errors.push(e.message));
    const mctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const mp = await mctx.newPage();
    mp.on('pageerror', (e) => errors.push(e.message));

    await step('marketing vê a automação desligada, sem poder configurar e sem gerar', async () => {
      mkSecret = await login(mp, mkt.email, '');
      await mp.goto(`${BASE}/admin/conecta`);
      await mp.getByRole('tab', { name: 'Automação' }).click();
      await mp.getByText('Desligada', { exact: true }).waitFor();
      await mp.getByText('Nenhuma tarefa é criada enquanto estiver desligada.').waitFor();
      if (!(await mp.getByRole('button', { name: 'Gerar rascunho agora' }).isDisabled())) throw new Error('gerar habilitado com a automação desligada');
      if (await mp.getByRole('button', { name: 'Salvar configuração' }).count()) throw new Error('marketing pode salvar a configuração');
      await snap(mp, 'automacao-desligada', 1440);
    });

    await step('superadmin (MFA) liga a automação do Boi Conecta pela tela', async () => {
      saSecret = await login(sp, sa.email, '');
      await sp.goto(`${BASE}/admin/conecta`);
      await sp.getByRole('tab', { name: 'Automação' }).click();
      await sp.getByLabel('Automação ligada').check();
      await sp.getByRole('button', { name: 'Salvar configuração' }).click();
      await sp.getByText('Configuração salva.').waitFor();
      await sp.getByText('Ligada', { exact: true }).waitFor();
      await sp.getByText(/Próxima geração:/).waitFor();
      const c = await must(admin.from('editorial_configs').select('enabled,updated_by').eq('kind', 'feed_post').single());
      if (!c.enabled || c.updated_by !== sa.id) throw new Error('configuração não gravada pelo superadmin');
      await snap(sp, 'automacao-config', 1440);
    });

    await step('marketing gera rascunho agora: tarefa concluída e post em revisão, não publicado', async () => {
      await mp.reload();
      await mp.getByRole('tab', { name: 'Automação' }).click();
      await mp.getByRole('button', { name: 'Gerar rascunho agora' }).click();
      await mp.getByText('Pedido registrado.', { exact: false }).waitFor();
      const j = await job('feed_post');
      await mp.getByRole('link', { name: 'Abrir rascunho' }).first().waitFor();
      const p = await must(admin.from('feed_posts').select('status,origin').eq('id', j.feed_post_id).single());
      if (p.status !== 'in_review') throw new Error(`post em ${p.status}`);
      await snap(mp, 'automacao-historico', 1440);
      await mp.locator(`a[href$="${j.feed_post_id}"]`).click();
      await mp.waitForURL(new RegExp(`/admin/conecta/${j.feed_post_id}$`));
      if (await mp.getByRole('button', { name: 'Aprovar' }).count()) throw new Error('marketing consegue aprovar');
    });

    await step('marketing gera campanha (sem template): rascunho de IA em revisão; publicar bloqueado', async () => {
      await must(admin.from('editorial_configs').update({ enabled: true }).eq('kind', 'marketing_campaign'));
      await mp.goto(`${BASE}/admin/marketing`);
      await mp.getByRole('tab', { name: 'Automação' }).click();
      await mp.getByRole('button', { name: 'Gerar rascunho agora' }).click();
      await mp.getByText('Pedido registrado.', { exact: false }).waitFor();
      campaignId = (await job('marketing_campaign')).campaign_id;
      if (!campaignId) throw new Error('campanha não criada');
      await sp.goto(`${BASE}/admin/marketing/${campaignId}`);
      await sp.getByText('Gerada pela automação editorial').waitFor();
      if (!(await sp.getByRole('button', { name: 'Publicar' }).isDisabled())) throw new Error('publicar habilitado sem aprovação');
      await snap(sp, 'campanha-ia-revisao', 1440);
    });

    await step('superadmin pede ajustes com motivo; marketing anexa peça e reenvia; superadmin aprova e publica', async () => {
      await sp.getByRole('button', { name: 'Pedir ajustes' }).click();
      const dlg = sp.getByRole('dialog');
      if (!(await dlg.getByRole('button', { name: 'Pedir ajustes' }).isDisabled())) throw new Error('pedir ajustes sem motivo');
      await dlg.getByLabel('Motivo').fill('Troque a legenda por algo mais curto.');
      await dlg.getByRole('button', { name: 'Pedir ajustes' }).click();
      await sp.getByText('Troque a legenda por algo mais curto.').waitFor();
      await mp.goto(`${BASE}/admin/marketing/${campaignId}`);
      // Ajuste: marketing anexa a peça oficial; a campanha continua aguardando nova revisão.
      await mp.getByLabel('Arquivo (até 100 MB)').setInputFiles(path.join(root, 'references/logotipos/logo-branco-amarelo.png'));
      await mp.getByLabel('Nome da peça').fill('Peça do feed');
      await mp.getByRole('button', { name: 'Enviar peça' }).click();
      await mp.getByRole('heading', { name: 'Peças (1)' }).waitFor();
      await mp.getByRole('button', { name: 'Reenviar para revisão' }).click();
      await mp.getByText('Gerada pela automação editorial').waitFor();
      await sp.reload();
      await sp.getByRole('button', { name: 'Aprovar versão' }).click();
      await sp.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Publicar' && !b.disabled));
      await sp.getByRole('button', { name: 'Publicar' }).click();
      for (let i = 0; i < 20; i++) {
        const c = await must(admin.from('campaigns').select('status,review_status,approved_by').eq('id', campaignId).single());
        if (c.status === 'published') { if (c.approved_by !== sa.id) throw new Error('aprovação sem autoria'); return; }
        await new Promise((r) => setTimeout(r, 500));
      }
      throw new Error('campanha não publicada');
    });

    const xctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce' });
    const xp = await xctx.newPage();
    xp.on('pageerror', (e) => errors.push(e.message));
    await step('mobile 360: aba Automação e campanha gerada', async () => {
      await login(xp, mkt.email, mkSecret);
      await xp.goto(`${BASE}/admin/marketing`);
      await xp.getByRole('tab', { name: 'Automação' }).click();
      await xp.getByText('Histórico de tarefas').waitFor();
      await snap(xp, 'automacao', 360);
      await xp.goto(`${BASE}/admin/marketing/${campaignId}`);
      await xp.getByText('Gerada pela automação editorial').waitFor();
      await snap(xp, 'campanha-ia', 360);
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
    fake.kill('SIGTERM');
    await admin.from('editorial_configs').update({ enabled: false, audience: [], weekly_limit: 3 }).eq('kind', 'feed_post');
    await admin.from('editorial_configs').update({ enabled: false, audience: [], weekly_limit: 2 }).eq('kind', 'marketing_campaign');
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-e2e.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nE2E P8: ${results.length - fails.length}/${results.length} passos ok · telas com problema de a11y/overflow: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
