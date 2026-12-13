// P9 · Resiliência: aba antiga após um deploy (arquivo da tela some) não pode deixar tela branca.
// Uso: node tests/e2e/p9-resiliencia.cjs   (requer `npm run db:start`)
const { chromium } = require('playwright');
const { authenticator } = require('otplib');
const { createClient } = require('@supabase/supabase-js');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs'); const path = require('node:path');
const root = '/home/user/boi-delivery-portal';
const out = '/tmp';
const W = 1366;
const BASE = 'http://127.0.0.1:5173'; const PASSWORD = 'E2eTeste2026Seguro';
const run = Math.random().toString(36).slice(2, 7);
const txt = execSync('npx supabase status -o env', { cwd: root, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] });
const env = Object.fromEntries(txt.split('\n').filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')]}));
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth:{persistSession:false} });
const must = async p => { const {data,error}=await p; if(error) throw error; return data; };

(async () => {
  const roleId = async (k) => (await must(admin.from('roles').select('id').eq('key', k).single())).id;
  const sa = (await must(admin.auth.admin.createUser({ email: `res-super.${run}@teste.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: 'Superadmin Resiliência' } }))).user;
  await must(admin.from('memberships').insert({ user_id: sa.id, franchise_id: null, role_id: await roleId('superadmin'), status: 'active' }));
  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* aguarda */ } await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.launch();
  let ok = true; const say = (m, good) => { console.log(good ? '✓' : '✗', m); if (!good) ok = false; };
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: 800 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(BASE + '/login'); await p.getByLabel('E-mail').fill(sa.email); await p.getByLabel('Senha', { exact: true }).fill(PASSWORD);
    await p.getByRole('button', { name: 'Entrar no portal' }).click(); await p.waitForURL(BASE + '/mfa'); await p.getByRole('img', { name: /QR code/ }).waitFor();
    const secret = (await p.locator('code').innerText()).trim();
    await p.getByLabel('Código de 6 dígitos').fill(authenticator.generate(secret)); await p.getByRole('button', { name: /Verificar e continuar/ }).click(); await p.waitForURL(BASE + '/admin');
    await p.getByRole('heading', { level: 1 }).first().waitFor();
    // Simula a aba antiga: o arquivo da tela do Mapa deixou de existir no servidor (404 com HTML, como na Netlify).
    await p.route(/AdminMapa/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
    await p.getByRole('button', { name: 'Rede', exact: true }).click();
    await p.getByRole('link', { name: 'Mapa de oportunidades', exact: true }).first().click();
    // 1ª tentativa recarrega sozinha; como o arquivo continua faltando, a 2ª mostra o aviso em vez de tela branca.
    await p.getByRole('heading', { name: 'Há uma versão nova do portal' }).waitFor({ timeout: 20000 });
    say('arquivo da tela ausente: aviso com botão em vez de tela branca', true);
    await p.unroute(/AdminMapa/);
    await p.getByRole('button', { name: 'Recarregar a página' }).click();
    await p.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 20000 });
    say('depois de recarregar com o arquivo disponível a tela abre normalmente', (await p.locator('main h1').count()) > 0 || (await p.getByRole('heading', { level: 1 }).count()) > 0);
  } catch (e) { say(String(e.message || e).slice(0, 300), false); } finally { await browser.close(); vite.kill(); }
  process.exit(ok ? 0 : 1);
})();
