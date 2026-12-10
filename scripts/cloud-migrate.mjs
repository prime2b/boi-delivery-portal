// Aplica as migrations pendentes num projeto Supabase em nuvem via Management API (HTTPS).
// O token é injetado pelo proxy do ambiente (não fica no código nem em variáveis versionadas).
// Mantém o histórico em supabase_migrations.schema_migrations (compatível com `supabase db push`).
// Uso: NODE_USE_ENV_PROXY=1 node scripts/cloud-migrate.mjs <project-ref> [--dry-run]
// (NODE_USE_ENV_PROXY faz o fetch do Node passar pelo proxy que injeta o token neste ambiente.)
import fs from 'node:fs';
import path from 'node:path';

const ref = process.argv[2];
const dry = process.argv.includes('--dry-run');
if (!/^[a-z0-9]{20}$/.test(ref ?? '')) throw new Error('Informe o project ref');
const token = process.env.SUPABASE_ACCESS_TOKEN ?? 'proxy-injected';

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 600)}`);
  return text ? JSON.parse(text) : null;
}

await sql(`create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);`);
const applied = new Set((await sql('select version from supabase_migrations.schema_migrations')).map((r) => r.version));
const dir = path.resolve(import.meta.dirname, '../supabase/migrations');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
for (const f of files) {
  const [version, ...rest] = f.replace(/\.sql$/, '').split('_');
  if (applied.has(version)) { console.log('= já aplicada', f); continue; }
  if (dry) { console.log('~ pendente', f); continue; }
  const body = fs.readFileSync(path.join(dir, f), 'utf8');
  const name = rest.join('_').replace(/'/g, "''");
  // Migration e registro no histórico na mesma transação.
  await sql(`begin;\n${body}\ninsert into supabase_migrations.schema_migrations(version, name, statements) values ('${version}', '${name}', array[]::text[]);\ncommit;`);
  console.log('+ aplicada', f);
}
