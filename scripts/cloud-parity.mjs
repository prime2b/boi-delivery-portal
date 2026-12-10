// Compara a impressão digital de segurança do banco LOCAL com a do projeto em nuvem.
// Garante que os testes pgTAP executados localmente valem para a nuvem (mesmas políticas, funções e grants).
// Uso: NODE_USE_ENV_PROXY=1 node scripts/cloud-parity.mjs <project-ref>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ref = process.argv[2];
if (!/^[a-z0-9]{20}$/.test(ref ?? '')) throw new Error('Informe o project ref');
const query = fs.readFileSync(path.resolve(import.meta.dirname, 'sql/security-fingerprint.sql'), 'utf8');
const local = JSON.parse(execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-At', '-c', query], { encoding: 'utf8' }));
const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN ?? 'proxy-injected'}` }, body: JSON.stringify({ query }),
});
if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
const cloud = (await res.json())[0].fp;
let diff = 0;
for (const k of Object.keys(local)) {
  const same = JSON.stringify(local[k]) === JSON.stringify(cloud[k]);
  if (!same) diff++;
  console.log(`${same ? '✔' : '✘'} ${k}`);
}
process.exit(diff ? 1 : 0);
