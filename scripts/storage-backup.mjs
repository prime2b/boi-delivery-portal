// Cópia dos arquivos do Storage (PDFs, imagens, anexos), que ficam FORA dos backups do banco do Supabase.
// Baixa todos os objetos de todos os buckets para <destino>/<bucket>/<caminho>, de forma incremental:
// pula o que já existe com o mesmo tamanho. Grava um manifest.json com caminho, tamanho e data.
// Uso: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/storage-backup.mjs <destino>
// A chave secreta nunca vai para o repositório: use o cofre de segredos de quem roda a cópia (CI, servidor).
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const dest = process.argv[2];
if (!url || !key || !dest) throw new Error('Defina SUPABASE_URL, SUPABASE_SECRET_KEY e o destino');
const sb = createClient(url, key, { auth: { persistSession: false } });

async function list(bucket, prefix = '') {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const e of data) {
      const p = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id === null) out.push(...(await list(bucket, p))); // pasta
      else out.push({ path: p, size: e.metadata?.size ?? null, updated_at: e.updated_at });
    }
    if (data.length < 1000) return out;
  }
}

const { data: buckets, error } = await sb.storage.listBuckets();
if (error) throw error;
const manifest = { feito_em: new Date().toISOString(), buckets: {} };
let baixados = 0, pulados = 0, falhas = 0;
for (const b of buckets) {
  const objs = await list(b.name);
  manifest.buckets[b.name] = objs;
  for (const o of objs) {
    const file = path.join(dest, b.name, o.path);
    if (fs.existsSync(file) && o.size !== null && fs.statSync(file).size === o.size) { pulados++; continue; }
    const { data: blob, error: e } = await sb.storage.from(b.name).download(o.path);
    if (e) { falhas++; console.error('falha', b.name, o.path, e.message); continue; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
    baixados++;
  }
}
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(manifest, null, 1));
const total = Object.values(manifest.buckets).reduce((s, l) => s + l.length, 0);
console.log(`Storage: ${buckets.length} buckets, ${total} objetos · baixados ${baixados}, já copiados ${pulados}, falhas ${falhas}`);
process.exit(falhas ? 1 : 0);
