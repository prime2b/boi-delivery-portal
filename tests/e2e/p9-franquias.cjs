// P9 · Franquias: lista, assistente de cadastro (validações, máscaras, rascunho, território compartilhado, convite real),
// ficha (editar, suspender, reativar), acesso negado a quem não é da rede e axe/rolagem em 1366 e 390 px.
// Uso: node tests/e2e/p9-franquias.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/p9/franquias');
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


const CNPJ = '11222333000181', CNPJ_FMT = '11.222.333/0001-81';
async function inviteMail(mailpit, email) {
  for (let i = 0; i < 40; i++) {
    const s = await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    if (s.messages?.length) return s.messages[0];
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

(async () => {
  const env = localEnv();
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const mk = async (label, name) => (await must(admin.auth.admin.createUser({ email: `${label}.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } }))).user;
  await admin.from('franchises').delete().eq('cnpj', CNPJ);   // sobra de execuções anteriores
  const sa = await mk('fq-super', 'Superadmin FQ');
  const ti = await mk('fq-titular', 'Titular FQ');
  const city = `Catanduva${run}`.replace(/[0-9]/g, 'x');
  const exName = `Boi Delivery | Existente ${run}`, newName = `Boi Delivery | ${city}`;
  const exFr = (await must(admin.from('franchises').insert({ name: exName, city: 'Campinas', state: 'SP', status: 'active' }).select('id').single())).id;
  const tFree = (await must(admin.from('territories').insert({ name: `Livre ${run}`, city, state: 'SP' }).select('id').single())).id;
  const tOwned = (await must(admin.from('territories').insert({ name: `Ocupado ${run}`, city, state: 'SP' }).select('id').single())).id;
  await must(admin.from('franchise_territories').insert({ franchise_id: exFr, territory_id: tOwned, exclusive: true }));
  await must(admin.from('memberships').insert([
    { user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' },
    { user_id: ti.id, franchise_id: exFr, role_id: await roleId('titular'), status: 'active' },
  ]));
  const titularEmail = `titular-novo.${run}@teste.local`;
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errors = [];
  let newId = null;
  const overflowAt = async (p, w, label) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o > 0) throw new Error(`${label}: rolagem horizontal de ${o}px a ${w}px`); };
  try {
    await waitFor(BASE);
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    const secret = await login(p, sa.email, '');

    await step('lista: indicadores, busca, filtros e franquia sem titular sinalizada', async () => {
      await p.goto(BASE + '/admin/franquias'); await p.getByRole('heading', { name: 'Franquias', level: 1 }).waitFor();
      await p.getByRole('link', { name: exName, exact: true }).waitFor();
      await p.getByRole('button', { name: /Sem titular/ }).click();
      await p.getByRole('link', { name: exName, exact: true }).waitFor({ state: 'detached' });   // a existente tem titular ativo: não aparece em "Sem titular"
      await p.getByRole('button', { name: /Todas/ }).click();
      await p.getByLabel('Buscar franquia').fill('zzz-nao-existe'); await p.getByText('Nenhuma franquia encontrada com esse filtro.').waitFor();
      await p.getByLabel('Buscar franquia').fill(exName.toLowerCase()); await p.getByRole('link', { name: exName, exact: true }).waitFor();
      await p.getByLabel('Buscar franquia').fill('');
      await snap(p, 'lista', 1366);
    });

    await step('assistente: valida nome, CNPJ e nome repetido antes de avançar; máscaras enquanto digita', async () => {
      await p.getByRole('link', { name: 'Nova franquia' }).click(); await p.getByRole('heading', { name: 'Quem é a franquia' }).waitFor();
      await p.getByRole('button', { name: /Continuar/ }).click();
      await p.getByText('Informe o nome da franquia.').waitFor();
      await p.getByLabel(/Nome da franquia/).fill(exName); await p.getByLabel('CNPJ').fill('11222333000182');
      await p.getByRole('button', { name: /Continuar/ }).click();
      await p.getByText('CNPJ inválido. Confira os 14 dígitos.').waitFor();
      await p.getByLabel('CNPJ').fill(CNPJ);
      if ((await p.getByLabel('CNPJ').inputValue()) !== CNPJ_FMT) throw new Error('máscara do CNPJ não aplicada');
      await p.getByLabel(/Telefone/).fill('17992004529');
      if ((await p.getByLabel(/Telefone/).inputValue()) !== '(17) 99200-4529') throw new Error('máscara do telefone não aplicada');
      await p.getByRole('button', { name: /Continuar/ }).click();
      await p.getByText('Já existe uma franquia com este nome.').first().waitFor();
      await snap(p, 'etapa1-erros', 1366);
    });

    await step('etapa 1 válida; cidade sugerida a partir do nome; ficha viva acompanha o que se digita', async () => {
      await p.getByLabel(/Nome da franquia/).fill(newName); await p.getByLabel('Razão social').fill('Catanduva Carnes e Tecnologia Ltda');
      await p.getByLabel('E-mail de contato').fill('catanduva@teste.local');
      const ficha = p.getByRole('complementary', { name: 'Pré-visualização da ficha da franquia' });
      await ficha.getByText(newName).waitFor(); await ficha.getByText(CNPJ_FMT).waitFor(); await ficha.getByText(/Ficha \d+% completa/).waitFor();
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.getByRole('heading', { name: 'Onde a franquia atua' }).waitFor();
      if ((await p.locator('#f-cidade').inputValue()) !== city) throw new Error(`cidade sugerida errada: ${await p.locator('#f-cidade').inputValue()}`);
    });

    await step('etapa 2: estado, região nova, território livre, ocupado (vira compartilhado) e criado na hora', async () => {
      await p.getByLabel(/^Estado/).selectOption('SP');
      await p.getByRole('button', { name: 'Criar uma região nova' }).click(); await p.getByLabel('Nome da nova região').fill(`Região FQ ${run}`); await p.getByRole('button', { name: 'Criar', exact: true }).click();
      await p.getByLabel('Região da rede').selectOption({ label: `Região FQ ${run}` });
      await p.getByLabel('CEP').fill('15800000'); if ((await p.getByLabel('CEP').inputValue()) !== '15800-000') throw new Error('máscara do CEP');
      await p.getByLabel('Endereço').fill('Rua Brasil, 1425, Centro');
      const grp = p.getByRole('group', { name: 'Territórios existentes' }); await grp.waitFor();
      await grp.locator('.tp-card', { hasText: `Livre ${run}` }).click();
      const occ = grp.locator('.tp-card', { hasText: `Ocupado ${run}` }); await occ.getByText(`Exclusivo de ${exName}`).waitFor(); await occ.click();
      await occ.getByText('passa a dividir este território').waitFor();
      await p.getByLabel('Nome', { exact: true }).fill(`Zona Norte ${run}`); await p.getByRole('button', { name: 'Adicionar território' }).click();
      await p.getByRole('group', { name: 'Territórios escolhidos' }).getByText(new RegExp(`Zona Norte ${run}.*novo`)).waitFor();
      await snap(p, 'etapa2', 1366);
    });

    await step('rascunho sobrevive a recarregar a página; volta direto para a etapa em que estava', async () => {
      await p.reload(); await p.getByRole('heading', { name: 'Onde a franquia atua' }).waitFor();
      if ((await p.getByLabel('CEP').inputValue()) !== '15800-000') throw new Error('rascunho não restaurou o CEP');
      await p.getByRole('group', { name: 'Territórios escolhidos' }).getByText(new RegExp(`Zona Norte ${run}`)).waitFor();
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.getByRole('heading', { name: 'Ativação e titular' }).waitFor();
    });

    await step('etapa 3: titular exige e-mail válido; jornada indisponível sem modelo publicado', async () => {
      await p.locator('label[for="f-conv"]').click();
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.getByText('Informe o e-mail do titular para enviar o convite.').waitFor();
      await p.getByLabel('Nome do titular').fill('Rodrigo Teste'); await p.getByLabel(/E-mail do titular/).fill(titularEmail);
      // Sem modelo publicado: aviso. Com modelo (outras suítes deixam um no banco local): o interruptor exige escolher o modelo.
      const aviso = p.getByText('Nenhum modelo de jornada publicado ainda.'), chave = p.locator('label[for="f-onb"]');
      await Promise.race([aviso.waitFor(), chave.waitFor()]);
      if (await chave.count()) {
        await chave.click(); await p.getByRole('button', { name: /Continuar/ }).click();
        await p.getByText('Escolha o modelo da jornada.').waitFor();
        await chave.click(); await p.getByText('Escolha o modelo da jornada.').waitFor({ state: 'detached' });
      }
      await snap(p, 'etapa3', 1366);
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.getByRole('heading', { name: 'Revise antes de criar' }).waitFor();
    });

    await step('revisão mostra tudo, avisa do convite e do território compartilhado e permite voltar para editar', async () => {
      await p.getByText(`Enviar convite para`).waitFor(); await p.getByText('Um e-mail real será enviado ao titular.').waitFor();
      await p.getByText(/dono atual passa a dividir o território/).first().waitFor();
      await p.getByRole('button', { name: 'Editar Identificação' }).click(); await p.getByRole('heading', { name: 'Quem é a franquia' }).waitFor();
      // Imagem da franquia: tipo inválido é recusado; PNG válido aparece como prévia.
      await p.getByLabel('Imagem da franquia').setInputFiles({ name: 'x.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
      await p.getByText('Use uma imagem PNG, JPG ou WebP.').waitFor();
      await p.getByLabel('Imagem da franquia').setInputFiles(path.join(root, 'tests/fixtures/logo-franquia-teste.png'));
      await p.getByTestId('logo-chosen').waitFor();
      // Contrato: tipo inválido é recusado; PDF válido é anexado e aparece na revisão.
      await p.getByLabel('Arquivo do contrato').setInputFiles({ name: 'virus.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('x') });
      await p.getByText('Use um arquivo PDF, Word (.docx) ou imagem (PNG/JPG).').waitFor();
      await p.getByLabel('Arquivo do contrato').setInputFiles({ name: 'Contrato Catanduva.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% contrato de teste ' + run + '\n%%EOF') });
      await p.getByTestId('contract-chosen').getByText(/Contrato Catanduva\.pdf/).waitFor();
      for (let i = 0; i < 3; i++) { await p.getByRole('button', { name: /Continuar/ }).click(); await p.waitForTimeout(150); }
      await p.getByRole('heading', { name: 'Revise antes de criar' }).waitFor();
      await p.getByText('Guardar o contrato').waitFor(); await p.getByText(/Contrato Catanduva\.pdf \(/).waitFor();
      await snap(p, 'revisao', 1366);
    });

    await step('criação atômica: franquia, 3 territórios (o ocupado vira compartilhado), convite e e-mail enviado', async () => {
      await p.getByRole('button', { name: /Criar franquia/ }).click();
      const ok = p.getByRole('heading', { name: /está na rede/ }), bad = p.getByRole('alert').filter({ hasText: 'Não foi possível criar' });
      await Promise.race([ok.waitFor({ timeout: 30000 }), bad.waitFor({ timeout: 30000 })]).catch(() => undefined);
      if (await bad.count()) throw new Error(`erro ao criar: ${await bad.first().innerText()}`);
      await ok.waitFor({ timeout: 5000 });
      await p.getByText('Convite enviado para').waitFor({ timeout: 30000 });
      await p.getByText(/Contrato Catanduva\.pdf guardado como versão 1/).waitFor({ timeout: 30000 });
      await p.getByText(/logo-franquia-teste\.png definida como imagem da franquia/).waitFor({ timeout: 30000 });
      await p.getByRole('img', { name: /franquia cadastrada na rede/ }).waitFor(); await p.getByLabel('Franquia cadastrada', { exact: true }).waitFor();
      await snap(p, 'sucesso', 1366);
      const row = (await must(admin.from('franchises').select('*').eq('name', newName)))[0];
      newId = row.id;
      if (row.cnpj !== CNPJ || row.state !== 'SP' || row.city !== city || row.postal_code !== '15800000' || row.contact_phone !== '17992004529') throw new Error(`dados gravados errados: ${JSON.stringify(row)}`);
      const ft = await must(admin.from('franchise_territories').select('territory_id, exclusive').eq('franchise_id', newId));
      if (ft.length !== 3) throw new Error(`territórios vinculados: ${ft.length}`);
      const owned = await must(admin.from('franchise_territories').select('franchise_id, exclusive').eq('territory_id', tOwned));
      if (owned.length !== 2 || owned.some((x) => x.exclusive)) throw new Error('território ocupado não virou compartilhado para os dois');
      const inv = await must(admin.from('invitations').select('email, status').eq('franchise_id', newId));
      if (!inv.length || inv[0].email !== titularEmail) throw new Error('convite do titular não foi criado');
      const mail = await inviteMail(env.MAILPIT_URL, titularEmail); if (!mail) throw new Error('e-mail do convite não chegou');
      const lg = (await must(admin.from('franchises').select('logo_path').eq('id', newId)))[0]; if (!lg.logo_path || !lg.logo_path.startsWith(`${newId}/`)) throw new Error('logo_path não gravado');
      const lpub = await fetch(`${env.API_URL}/storage/v1/object/public/franchise-logos/${lg.logo_path}`); if (lpub.ok) throw new Error('imagem acessível publicamente');
      const ct = await must(admin.from('franchise_contracts').select('version, file_name, mime, size_bytes, storage_path').eq('franchise_id', newId));
      if (ct.length !== 1 || ct[0].version !== 1 || ct[0].mime !== 'application/pdf' || !ct[0].storage_path.startsWith(`${newId}/`)) throw new Error(`contrato não registrado: ${JSON.stringify(ct)}`);
      const pub = await fetch(`${env.API_URL}/storage/v1/object/public/franchise-contracts/${ct[0].storage_path}`); if (pub.ok) throw new Error('contrato acessível publicamente');
      if ((await must(admin.from('audit_logs').select('id').eq('entity', 'franchises').eq('entity_id', newId))).length < 1) throw new Error('sem trilha de auditoria');
    });

    await step('ficha: dados completos, equipe com convite pendente, territórios e jornada', async () => {
      await p.getByRole('link', { name: 'Abrir a ficha da franquia' }).click();
      await p.getByRole('heading', { name: newName, level: 1 }).waitFor();
      await p.getByText(CNPJ_FMT).waitFor(); await p.getByText('Catanduva Carnes e Tecnologia Ltda').waitFor();
      await p.getByRole('region', { name: `Resumo de ${newName}` }).getByText(/Ficha \d+% completa/).waitFor();
      await p.getByText('Rodrigo Teste').first().waitFor(); await p.getByText('Convite pendente').waitFor();
      await p.getByText(`Zona Norte ${run}`).waitFor(); await p.getByText('Compartilhado').first().waitFor();
      await p.getByText('Nenhuma jornada atribuída.').waitFor();
      await snap(p, 'ficha', 1366);
    });

    await step('ficha: contrato listado, baixa por URL assinada e aceita nova versão', async () => {
      const sec = p.getByRole('region', { name: 'Contrato' });
      await sec.getByText('Contrato Catanduva.pdf').waitFor(); await sec.getByText(/Versão 1 \(atual\)/).waitFor();
      const [resp] = await Promise.all([p.waitForResponse((r) => /\/object\/sign\/franchise-contracts\//.test(r.url()) && r.request().method() === 'POST'), sec.getByRole('button', { name: /Baixar Contrato Catanduva\.pdf, versão 1/ }).click()]);
      const signed = (await resp.json()).signedURL; if (!signed) throw new Error('sem URL assinada');
      const file = await fetch(`${env.API_URL}/storage/v1${signed}`); const txt = await file.text();
      if (!file.ok || !txt.includes(`contrato de teste ${run}`)) throw new Error(`arquivo baixado não confere (${file.status})`);
      await sec.getByTestId('contract-upload').setInputFiles({ name: 'Contrato v2.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK\x03\x04 teste ' + run) });
      await sec.getByText(/Versão 2 \(atual\)/).waitFor({ timeout: 20000 }); await sec.getByText('Contrato v2.docx').waitFor();
      await snap(p, 'ficha-contrato', 1366);
    });

    await step('ficha: mostra a imagem enviada com o selo de cadastrada e permite trocar', async () => {
      await p.getByRole('region', { name: `Resumo de ${newName}` }).locator('.mono img').waitFor({ timeout: 20000 });
      await p.getByRole('region', { name: `Resumo de ${newName}` }).getByRole('img', { name: /franquia cadastrada na rede/ }).waitFor();
      await p.getByTestId('logo-upload').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
      await p.getByText('Use uma imagem PNG, JPG ou WebP.').waitFor();
      await p.getByTestId('logo-upload').setInputFiles(path.join(root, 'tests/fixtures/logo-franquia-teste.png'));
      await p.waitForTimeout(1500);
      const lg2 = (await must(admin.from('franchises').select('logo_path').eq('id', newId)))[0].logo_path; if (!lg2) throw new Error('imagem não gravada');
      await snap(p, 'ficha-imagem', 1366);
    });

    await step('ficha: edita dados (com máscara e validação), recusa nome de outra franquia e salva', async () => {
      await p.getByRole('button', { name: 'Editar dados' }).click(); await p.getByRole('heading', { name: 'Editar dados da franquia' }).waitFor();
      await p.getByLabel(/Nome da franquia/).fill(exName); await p.getByRole('button', { name: 'Salvar alterações' }).click();
      await p.getByText('Já existe uma franquia com este nome.').first().waitFor();
      await p.getByLabel(/Nome da franquia/).fill(newName); await p.getByLabel(/Telefone/).fill('1733221100');
      if ((await p.getByLabel(/Telefone/).inputValue()) !== '(17) 3322-1100') throw new Error('máscara de telefone fixo');
      await p.getByLabel('Contrato assinado em').fill('2026-12-01');
      await p.getByLabel('CPF do franqueado').fill('52998224726'); await p.getByRole('button', { name: 'Salvar alterações' }).click(); await p.getByText('CPF inválido. Confira os 11 dígitos.').waitFor();
      await p.getByLabel('CPF do franqueado').fill('52998224725'); if ((await p.getByLabel('CPF do franqueado').inputValue()) !== '529.982.247-25') throw new Error('máscara de CPF');
      await p.getByRole('button', { name: 'Salvar alterações' }).click(); await p.getByRole('heading', { name: 'Editar dados da franquia' }).waitFor({ state: 'detached' });
      await p.getByText('(17) 3322-1100').waitFor(); await p.getByText('01/12/2026').first().waitFor();
      const row = (await must(admin.from('franchises').select('contact_phone, contract_signed_on').eq('id', newId)))[0];
      if (row.contact_phone !== '1733221100' || row.contract_signed_on !== '2026-12-01') throw new Error('edição não gravada');
      const pv = await must(admin.from('franchise_private').select('cpf').eq('franchise_id', newId)); if (pv[0]?.cpf !== '52998224725') throw new Error('CPF não gravado na tabela restrita');
      await p.getByText('529.982.247-25').first().waitFor();
      const pubRow = await must(admin.from('franchises').select('*').eq('id', newId)); if (JSON.stringify(pubRow).includes('52998224725')) throw new Error('CPF vazou para a linha da franquia');
    });

    await step('ficha: suspender pede confirmação, bloqueia e reativar devolve; encerrar fica separado', async () => {
      await p.getByRole('button', { name: 'Suspender', exact: true }).click(); await p.getByRole('heading', { name: 'Suspender a franquia' }).waitFor();
      await p.getByRole('button', { name: 'Cancelar' }).click();
      if ((await must(admin.from('franchises').select('status').eq('id', newId)))[0].status !== 'active') throw new Error('cancelar não deveria mudar nada');
      await p.getByRole('button', { name: 'Suspender', exact: true }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Suspender' }).click();
      await p.getByText('Franquia suspensa.').waitFor();
      if ((await must(admin.from('franchises').select('status').eq('id', newId)))[0].status !== 'suspended') throw new Error('status não gravado');
      await p.getByRole('button', { name: 'Reativar' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Reativar' }).click();
      await p.getByText('Franquia suspensa.').waitFor({ state: 'detached' });
      await p.getByRole('button', { name: 'Encerrar franquia' }).waitFor();
    });

    await step('lista depois do cadastro: titular em convite pendente, 3 territórios e filtros', async () => {
      await p.goto(BASE + '/admin/franquias'); await p.getByRole('link', { name: newName, exact: true }).waitFor();
      const r = p.getByRole('row').filter({ hasText: newName });
      await r.getByText('Convite pendente').waitFor(); await r.getByRole('cell', { name: '3', exact: true }).waitFor();
      await p.getByRole('button', { name: /Sem titular/ }).click(); await p.getByRole('link', { name: newName, exact: true }).waitFor({ state: 'detached' });
      await snap(p, 'lista-depois', 1366);
    });

    await step('contrato com texto: ao anexar, o sistema lê o PDF e preenche o cadastro (sem sobrescrever o que já foi digitado)', async () => {
      await p.goto(`${BASE}/admin/franquias/nova`); await p.evaluate(() => sessionStorage.clear()); await p.reload();
      await p.getByRole('heading', { name: 'Quem é a franquia' }).waitFor();
      await p.getByLabel(/Telefone/).fill('11999990000');   // já digitado: deve ser mantido
      await p.getByLabel('Arquivo do contrato').setInputFiles(path.join(root, 'tests/fixtures/contrato-franquia-teste.pdf'));
      await p.getByText('Li o contrato e preenchi o cadastro.').waitFor({ timeout: 30000 });
      const val = async (l) => p.getByLabel(l).first().inputValue();
      const got = { nome: await val(/Nome da franquia/), razao: await val(/Razão social/), cnpj: await val(/CNPJ/), email: await val(/E-mail de contato/), tel: await val(/Telefone/), data: await val('Contrato assinado em') };
      const want = { nome: 'Boi Delivery | Marilia', razao: 'Leitura Automatica Comercio de Carnes LTDA', cnpj: '45.723.174/0001-10', email: 'contato@leituraautomatica.com.br', tel: '(11) 99999-0000', data: '2026-12-15' };
      for (const k of Object.keys(want)) if (got[k] !== want[k]) throw new Error(`campo ${k}: esperado ${want[k]}, veio ${got[k]}`);
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.getByRole('heading', { name: 'Onde a franquia atua' }).waitFor();
      if ((await p.getByLabel('CEP').inputValue()) !== '17500-000') throw new Error('CEP não preenchido');
      if (!/Marilia/.test(await p.locator('#f-cidade').inputValue())) throw new Error('cidade não preenchida');
      await snap(p, 'contrato-lido', 1366);
      await p.evaluate(() => sessionStorage.clear());
    });

    await step('contrato anexado de novo com campos já preenchidos: explica e oferece substituir; trocar de arquivo atualiza o que foi preenchido pelo contrato', async () => {
      await p.goto(`${BASE}/admin/franquias/nova`); await p.evaluate(() => sessionStorage.clear()); await p.reload();
      await p.getByRole('heading', { name: 'Quem é a franquia' }).waitFor();
      const pdf = path.join(root, 'tests/fixtures/contrato-franquia-teste.pdf');
      await p.getByLabel('Arquivo do contrato').setInputFiles(pdf); await p.getByText('Li o contrato e preenchi o cadastro.').waitFor({ timeout: 30000 });
      await p.getByLabel(/Nome da franquia/).fill('Nome digitado à mão');
      await p.getByLabel('Arquivo do contrato').setInputFiles(pdf);
      await p.getByText('Li o contrato, mas os campos já estavam preenchidos.').waitFor({ timeout: 30000 });
      if ((await p.getByLabel(/Nome da franquia/).inputValue()) !== 'Nome digitado à mão') throw new Error('sobrescreveu o que foi digitado');
      await p.getByRole('button', { name: 'Usar os dados do contrato' }).click();
      await p.getByText('Li o contrato e preenchi o cadastro.').waitFor();
      if ((await p.getByLabel(/Nome da franquia/).inputValue()) !== 'Boi Delivery | Marilia') throw new Error('não substituiu pelo contrato');
      await p.evaluate(() => sessionStorage.clear());
    });

    if (process.env.CONTRATO_REAL) await step('contrato real (arquivo local, fora do repositório): lê e preenche sem dados financeiros nem documentos', async () => {
      await p.goto(`${BASE}/admin/franquias/nova`); await p.evaluate(() => sessionStorage.clear()); await p.reload();
      await p.getByRole('heading', { name: 'Quem é a franquia' }).waitFor();
      await p.getByLabel('Arquivo do contrato').setInputFiles(process.env.CONTRATO_REAL);
      await p.getByText('Li o contrato e preenchi o cadastro.').waitFor({ timeout: 60000 });
      if ((await p.getByLabel(/Nome da franquia/).inputValue()) !== 'Boi Delivery | Catanduva') throw new Error('nome não preenchido');
      if ((await p.getByLabel('Contrato assinado em').inputValue()) !== '2026-12-13') throw new Error('data não preenchida');
      const html = await p.content(); if (/46933387|6\.500|royalt/i.test(html)) throw new Error('RG ou dado financeiro na tela');
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.getByRole('heading', { name: 'Onde a franquia atua' }).waitFor(); await p.getByRole('button', { name: /Voltar/ }).click(); await p.getByRole('heading', { name: 'Quem é a franquia' }).waitFor();
      if ((await p.getByLabel('CPF do franqueado').inputValue()) !== '412.077.818-51') throw new Error('CPF do franqueado não preenchido');
      if ((await p.getByLabel(/Razão social/).inputValue()) !== 'Rodrigo Bertucci do Amaral') throw new Error('nome do franqueado não entrou como razão social');
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.getByRole('heading', { name: 'Onde a franquia atua' }).waitFor();
      if ((await p.locator('#f-cidade').inputValue()) !== 'Catanduva') throw new Error('cidade não preenchida');
      await p.evaluate(() => sessionStorage.clear());
    });

    await step('home: a imagem da franquia aparece antes da saudação (titular); franqueadora vê o monograma da marca', async () => {
      await p.goto(`${BASE}/portal`); await p.getByRole('heading', { name: /^Olá/ }).waitFor();
      await p.locator('.home-id .mono').waitFor();
      if (await p.locator('.home-id .mono img').count()) throw new Error('franqueadora sem franquia não deveria ter imagem');
      const png = fs.readFileSync(path.join(root, 'tests/fixtures/logo-franquia-teste.png'));
      const lp = `${exFr}/e2e/logo.png`;
      const up = await admin.storage.from('franchise-logos').upload(lp, png, { contentType: 'image/png', upsert: true }); if (up.error) throw up.error;
      await must(admin.from('franchises').update({ logo_path: lp }).eq('id', exFr));
      const tctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' });
      const tp = await tctx.newPage(); await login(tp, ti.email);
      await tp.getByRole('heading', { name: /^Olá/ }).waitFor();
      await tp.locator('.home-id .mono img').waitFor({ timeout: 20000 });
      const box = await tp.locator('.home-id .mono').boundingBox(); const h1 = await tp.getByRole('heading', { name: /^Olá/ }).boundingBox();
      if (!box || !h1 || box.x + box.width > h1.x + 2) throw new Error('imagem não está antes da saudação');
      await tp.getByRole('img', { name: /franquia cadastrada na rede/ }).waitFor();
      await snap(tp, 'home-imagem', 1366);
      await tctx.close();
    });

    await step('quem não é da rede não abre o cadastro nem a ficha', async () => {
      const t = await (await browser.newContext({ viewport: { width: 1366, height: 800 } })).newPage();
      await login(t, ti.email);
      for (const path_ of ['/admin/franquias/nova', `/admin/franquias/${newId}`]) { await t.goto(BASE + path_); await t.waitForURL((u) => !u.pathname.startsWith('/admin'), { timeout: 10000 }); }
    });

    await step('celular (390 px): lista, assistente e ficha sem rolagem horizontal e sem violações', async () => {
      const m = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
      await login(m, sa.email, secret);
      await m.goto(BASE + '/admin/franquias'); await m.getByRole('heading', { name: 'Franquias', level: 1 }).waitFor(); await m.waitForTimeout(300); await overflowAt(m, 390, 'lista'); await snap(m, 'lista-390', 390);
      await m.goto(BASE + '/admin/franquias/nova'); await m.getByRole('heading', { name: /Quem é a franquia|Revise|Onde|Ativação/ }).waitFor();
      await m.getByRole('button', { name: 'Voltar' }).waitFor(); await overflowAt(m, 390, 'assistente'); await snap(m, 'assistente-390', 390);
      await m.goto(BASE + `/admin/franquias/${newId}`); await m.getByRole('heading', { name: newName, level: 1 }).waitFor(); await overflowAt(m, 390, 'ficha'); await snap(m, 'ficha-390', 390);
    });
    if (errors.length) results.push({ name: 'sem erros de JavaScript', ok: false, error: errors.join(' | ').slice(0, 300) });
  } finally {
    await browser.close(); vite.kill('SIGTERM');
    if (newId) { await admin.from('invitations').delete().eq('franchise_id', newId); await admin.from('franchises').delete().eq('id', newId); }
    await admin.from('franchises').delete().eq('id', exFr);
    await admin.from('franchises').delete().eq('cnpj', CNPJ);
    await admin.from('territories').delete().like('name', `%${run}%`).then(() => undefined, () => undefined);
    await admin.from('regions').delete().like('name', `%${run}%`).then(() => undefined, () => undefined);
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'relatorio-franquias.json'), JSON.stringify({ data: new Date().toISOString(), resultados: results, acessibilidade: axeReport }, null, 1));
  for (const f of fs.readdirSync(out)) if (f.endsWith('.png') && !(process.env.KEEP_SHOT && f.startsWith('home-imagem'))) fs.unlinkSync(path.join(out, f));
  const fails = results.filter((r) => !r.ok);
  const axeFails = axeReport.filter((a) => a.violacoes.length || a.rolagemHorizontalPx > 0);
  console.log(`\nFranquias P9: ${results.length - fails.length}/${results.length} passos ok · telas com problema: ${axeFails.length}/${axeReport.length}`);
  for (const a of axeFails) console.log(' a11y', a.tela, a.largura, a.rolagemHorizontalPx, a.violacoes.join(' ; '));
  process.exit(fails.length || axeFails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
