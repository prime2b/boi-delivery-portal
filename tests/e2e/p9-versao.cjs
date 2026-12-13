// P9 · Versão nova publicada com a aba aberta: o portal recarrega sozinho em vez de ficar com tela branca.
// Gera duas versões do código compilado (A e B), serve A como a Netlify (arquivos reais primeiro, o resto cai no index.html),
// troca para B apagando os arquivos de A (como um deploy) e clica num item do menu na aba que ainda roda A.
// Uso: node tests/e2e/p9-versao.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs'); const path = require('node:path');
const root = '/home/user/boi-delivery-portal';
const out = '/tmp';
const W = +(process.argv[3] || 1440);
const BASE = 'http://127.0.0.1:4180'; const PASSWORD = 'E2eTeste2026Seguro';
const run = Math.random().toString(36).slice(2, 7);
const txt = execSync('npx supabase status -o env', { cwd: root, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] });
const env = Object.fromEntries(txt.split('\n').filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')]}));
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth:{persistSession:false} });
const must = async p => { const {data,error}=await p; if(error) throw error; return data; };

const http = require('node:http');
const build = (dir) => execSync(`npx vite build --outDir ${dir} --emptyOutDir`, { cwd: root, stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: env.API_URL, VITE_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY } });
(async () => {
  const live = '/tmp/p9-live'; fs.rmSync(live, { recursive: true, force: true });
  build('/tmp/p9-vA'); await new Promise((r) => setTimeout(r, 1200));
  // Versão B muda de verdade o código da tela de Franquias (como um deploy real): o arquivo dela muda de nome e o antigo some.
  const fq = path.join(root, 'src/features/admin/Franquias.tsx'); const orig = fs.readFileSync(fq, 'utf8');
  try { fs.writeFileSync(fq, `console.debug('build-B');\n${orig}`); build('/tmp/p9-vB'); } finally { fs.writeFileSync(fq, orig); }
  const names = (d) => fs.readdirSync(`${d}/assets`).filter((n) => n.startsWith('Franquias-'))[0];
  if (names('/tmp/p9-vA') === names('/tmp/p9-vB')) throw new Error('o arquivo da tela de Franquias não mudou entre as versões: teste inválido');
  const idA = JSON.parse(fs.readFileSync('/tmp/p9-vA/version.json', 'utf8')).id, idB = JSON.parse(fs.readFileSync('/tmp/p9-vB/version.json', 'utf8')).id;
  fs.cpSync('/tmp/p9-vA', live, { recursive: true });
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]); let f = path.join(live, u);
    if (!f.startsWith(live) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(live, 'index.html'); // como a Netlify: 200 com o index
    res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
  }).listen(4180, '127.0.0.1');
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const sa = (await must(admin.auth.admin.createUser({ email: `ver.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: 'Versão Teste' } }))).user;
  await must(admin.from('memberships').insert({ user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' }));
  const browser = await chromium.launch(); let ok = true; const say = (m, g) => { console.log(g ? '✓' : '✗', m); if (!g) ok = false; };
  try {
    say(`duas versões distintas (${idA} ≠ ${idB})`, idA !== idB);
    const p = await (await browser.newContext({ viewport: { width: 1366, height: 800 } })).newPage();
    await p.goto(BASE + '/login'); await p.getByLabel('E-mail').fill(sa.email); await p.getByLabel('Senha', { exact: true }).fill(PASSWORD); await p.getByRole('button', { name: 'Entrar no portal' }).click();
    await p.waitForURL(BASE + '/mfa'); await p.getByRole('img', { name: /QR code/ }).waitFor(); const secret = (await p.locator('code').innerText()).trim();
    await p.getByLabel('Código de 6 dígitos').fill(authenticator.generate(secret)); await p.getByRole('button', { name: /Verificar e continuar/ }).click(); await p.waitForURL(BASE + '/admin');
    await p.getByRole('heading', { level: 1 }).first().waitFor();
    await p.evaluate(() => { window.__aba_antiga = true; });
    // "deploy": a pasta passa a conter só a versão B (os arquivos de A deixam de existir)
    fs.rmSync(live, { recursive: true, force: true }); fs.cpSync('/tmp/p9-vB', live, { recursive: true });
    await p.getByRole('link', { name: 'Franquias', exact: true }).first().click();
    await p.getByRole('heading', { level: 1, name: 'Franquias' }).waitFor({ timeout: 20000 });
    say('clique no menu após o deploy: a tela abre (recarregou na versão nova), sem tela branca', true);
    const n = await p.evaluate(async () => (await (await fetch('/version.json', { cache: 'no-store' })).json()).id);
    say('a página recarregou (a aba antiga foi substituída)', (await p.evaluate(() => window.__aba_antiga === true)) === false);
    say('a página agora roda a versão nova', n === idB && (await p.evaluate(() => document.body.innerText.trim().length)) > 100);
  } catch (e) { say(String(e.message || e).slice(0, 300), false); } finally { await browser.close(); srv.close(); }
  process.exit(ok ? 0 : 1);
})();
