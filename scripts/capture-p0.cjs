// Capturas e auditoria axe do protótipo P0 (usa o Playwright pré-instalado do ambiente).
// Uso: node scripts/capture-p0.cjs <saida> [widths=360,768,1024,1440] [routes=all] [dsf=1]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const file = 'file://' + path.join(root, 'prototype/dist/index.html');
const out = path.resolve(process.argv[2] || 'docs/p0/capturas');
const widths = (process.argv[3] || '360,768,1024,1440').split(',').map(Number);
const ROUTES = {
  login: '/login', home: '/portal', documentos: '/portal/documentos', marketing: '/portal/marketing', studio: '/portal/studio',
  ensina: '/portal/ensina', ia: '/portal/ia', mapa: '/portal/oportunidades', jornada: '/portal/jornada', atendimento: '/portal/atendimento',
  notificacoes: '/portal/notificacoes', sugestoes: '/portal/sugestoes', 'design-system': '/design-system',
  'admin-visao-geral': '/admin', 'admin-conecta': '/admin/conecta', 'admin-aprovacoes': '/admin/studio/aprovacoes', 'admin-brand-kit': '/admin/brand-kit', 'admin-franquias': '/admin/franquias',
};
const pick = process.argv[4] && process.argv[4] !== 'all' ? process.argv[4].split(',') : Object.keys(ROUTES);
const dsf = Number(process.argv[5] || 1);
const axeSrc = fs.readFileSync(path.join(root, 'prototype/node_modules/axe-core/axe.min.js'), 'utf8');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const report = [];
  for (const w of widths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 780 : 900 }, deviceScaleFactor: dsf, reducedMotion: 'reduce' }); // estado final, sem animação de entrada
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    for (const name of pick) {
      await page.goto(file + '#' + ROUTES[name]);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.screenshot({ path: path.join(out, `${name}-${w}.png`), fullPage: true });
      await page.addScriptTag({ content: axeSrc });
      const axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help, targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
      });
      report.push({ route: name, width: w, horizontalOverflowPx: overflow, axeViolations: axe, errors: [...errors] });
      errors.length = 0;
    }
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(out, 'relatorio.json'), JSON.stringify(report, null, 1));
  const bad = report.filter((r) => r.axeViolations.length || r.horizontalOverflowPx > 0 || r.errors.length);
  console.log(`telas: ${report.length} · com problemas: ${bad.length}`);
  for (const r of bad) console.log(r.route, r.width, 'overflow=' + r.horizontalOverflowPx, JSON.stringify(r.axeViolations.map((v) => `${v.id}(${v.impact})x${v.nodes} ${v.targets.join(' | ')}`)), r.errors.join(' ; '));
})();
