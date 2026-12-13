import { supabase } from '../../../lib/supabase';
import { safeFileName } from '../../../lib/storage';

export type CatalogAsset = {
  id: string; path: string; package: string; title: string; category: string; kind?: string; status?: string; suggested_access?: string; mime_type: string; bytes: number; sha256: string;
  source?: string | null; description?: string | null; width?: number; height?: number; creative_line?: string; month?: string; classification?: string; original_filename?: string;
};
export type CatalogPending = { id: string; title: string; path: string; description?: string; status?: string };
export type Catalog = { brand: string; version: string; brand_book_version?: string; generated_date?: string; packages: { file: string; role: string }[]; assets: CatalogAsset[]; pending_assets?: CatalogPending[] };

export type PlanItem = { asset: CatalogAsset; state: 'ok' | 'missing-package' | 'missing-file' | 'sha-mismatch'; sha?: string; read?: () => Promise<Blob>; dupOf?: string };
export type Plan = { catalog: Catalog; items: PlanItem[]; pending: CatalogPending[]; packages: Record<string, 'presente' | 'ausente'>; duplicates: number; totalBytes: number };
export type ReportRow = { id: string; title: string; result: 'created' | 'skipped' | 'versioned' | 'missing' | 'failed'; detail?: string };

const REQUIRED = ['id', 'path', 'package', 'title', 'category', 'mime_type', 'sha256'] as const;
export async function readCatalog(file: File): Promise<Catalog> {
  let c: unknown;
  try { c = JSON.parse(await file.text()); } catch { throw new Error('O catálogo não é um JSON válido.'); }
  const cat = c as Catalog;
  if (!cat || typeof cat !== 'object' || !Array.isArray(cat.assets) || !cat.version || !Array.isArray(cat.packages)) throw new Error('Catálogo fora do formato esperado (faltam "version", "packages" ou "assets").');
  const ids = new Set<string>();
  for (const a of cat.assets) {
    for (const k of REQUIRED) if (!a[k]) throw new Error(`Registro de catálogo sem "${k}": ${a.id ?? a.title ?? '?'}`);
    if (!/^[0-9a-f]{64}$/.test(a.sha256)) throw new Error(`SHA-256 inválido em ${a.id}`);
    if (ids.has(a.id)) throw new Error(`Identificador repetido no catálogo: ${a.id}`);
    ids.add(a.id);
  }
  return cat;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256Of = async (blob: Blob) => hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));

/** Lê os ZIPs sem descompactar tudo: cada arquivo é extraído sob demanda. Caminho do catálogo primeiro; "source" como alternativa (acervo). */
export async function buildPlan(catalog: Catalog, zips: File[], onProgress: (done: number, total: number) => void): Promise<Plan> {
  const zip = await import('@zip.js/zip.js');
  type Ent = { getData: (w: unknown) => Promise<Blob> };
  const entries: Record<string, Map<string, Ent>> = {};
  for (const f of zips) {
    const reader = new zip.ZipReader(new zip.BlobReader(f));
    const m = new Map<string, Ent>();
    for (const e of await reader.getEntries()) if (!e.directory) m.set(e.filename, e as unknown as Ent);
    entries[f.name] = m;
  }
  const items: PlanItem[] = []; const seen = new Map<string, string>(); let totalBytes = 0;
  for (const [i, asset] of catalog.assets.entries()) {
    onProgress(i, catalog.assets.length);
    const pk = entries[asset.package];
    if (!pk) { items.push({ asset, state: 'missing-package' }); continue; }
    const entry = pk.get(asset.path) ?? (asset.source ? pk.get(asset.source) : undefined);
    if (!entry) { items.push({ asset, state: 'missing-file' }); continue; }
    const blob = await entry.getData(new zip.BlobWriter(asset.mime_type));
    const sha = await sha256Of(blob);
    if (sha !== asset.sha256) { items.push({ asset, state: 'sha-mismatch', sha }); continue; }
    totalBytes += blob.size;
    items.push({ asset, state: 'ok', sha, read: async () => blob, dupOf: seen.get(sha) });
    if (!seen.has(sha)) seen.set(sha, asset.id);
  }
  onProgress(catalog.assets.length, catalog.assets.length);
  const packages = Object.fromEntries(catalog.packages.map((p) => [p.file, entries[p.file] ? 'presente' : 'ausente'])) as Plan['packages'];
  return { catalog, items, pending: catalog.pending_assets ?? [], packages, duplicates: items.filter((x) => x.dupOf).length, totalBytes };
}

const PENDING_CAT: Record<string, string> = { 'character-sheet': 'mascote', 'grafismos-vetoriais': 'identidade_visual', 'banco-fotografico': 'banco_imagens', templates: 'templates' };
const typeOf = (mime: string) => mime === 'application/pdf' ? 'pdf' : mime.includes('presentation') ? 'presentation' : mime === 'image/svg+xml' ? 'vector' : mime.startsWith('image/') ? 'image' : mime.includes('json') || mime === 'text/css' ? 'data' : 'document';
const MONTH_NAMES: Record<string, string> = { '01': 'janeiro', '02': 'fevereiro', '03': 'março', '04': 'abril', '05': 'maio', '06': 'junho', '07': 'julho', '08': 'agosto', '09': 'setembro', '10': 'outubro', '11': 'novembro', '12': 'dezembro' };

// Carrosséis: preserva o grupo e a posição do arquivo original (ex.: carrossel-03-02.png → grupo "carrossel-03", posição 2).
export function carouselOf(a: CatalogAsset): { group: string; position: number } | null {
  const name = (a.original_filename ?? a.path.split('/').pop() ?? '').toLowerCase();
  if (!name.includes('carrossel')) return null;
  const m = name.match(/^(.*?)[-_ ]?(\d{1,2})\.[a-z]+$/);
  if (!m) return null;
  return { group: `${a.month ?? 'sem-mes'}/${m[1]!.replace(/[^a-z0-9]+/g, '-')}`.slice(0, 120), position: Number(m[2]) };
}

async function thumbOf(blob: Blob): Promise<Blob | null> {
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type)) return null;
  try {
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    return await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
  } catch { return null; }
}

async function upload(path: string, blob: Blob, contentType: string) {
  const { error } = await supabase.storage.from('brand-kit').upload(path, blob, { contentType, upsert: false, cacheControl: '31536000' });
  if (error && !/already exists|Duplicate/i.test(error.message)) throw error;
}

/** Envia o arquivo (uma cópia por conteúdo), gera a miniatura e registra o ativo. Idempotente: repetir a importação não duplica. */
export async function importOne(item: PlanItem, catalogVersion: string, known: Map<string, { storage_path: string; thumbnail_path: string | null }>): Promise<ReportRow> {
  const a = item.asset;
  try {
    const sha = item.sha!;
    let k = known.get(sha);
    if (!k) {
      const blob = await item.read!();
      const path = `files/${sha}/${safeFileName(a.path.split('/').pop() ?? a.title)}`;
      await upload(path, new Blob([blob], { type: a.mime_type }), a.mime_type);
      let thumb: string | null = null;
      const t = await thumbOf(blob);
      if (t) { thumb = `thumbs/${sha}.webp`; await upload(thumb, t, 'image/webp'); }
      k = { storage_path: path, thumbnail_path: thumb }; known.set(sha, k);
    }
    const car = carouselOf(a);
    const tags = [a.creative_line, a.month ? MONTH_NAMES[a.month.slice(0, 2)] : null, a.kind].filter(Boolean) as string[];
    const { data, error } = await supabase.rpc('import_brand_kit_asset', { p: {
      catalog_id: a.id, category: a.category, title: a.title, description: a.description ?? '', asset_type: typeOf(a.mime_type), storage_path: k.storage_path, thumbnail_path: k.thumbnail_path,
      mime_type: a.mime_type, file_size: a.bytes, width: a.width ?? null, height: a.height ?? null, tags, source: a.source ?? '', sha256: sha,
      carousel_group_id: car?.group ?? null, carousel_position: car?.position ?? null,
      metadata: { path: a.path, package: a.package, kind: a.kind, catalog_status: a.status, suggested_access: a.suggested_access, creative_line: a.creative_line, month: a.month, classification: a.classification, original_filename: a.original_filename, catalog_version: catalogVersion },
    } as never });
    if (error) throw error;
    return { id: a.id, title: a.title, result: (data as { action: ReportRow['result'] }).action };
  } catch (e) { return { id: a.id, title: a.title, result: 'failed', detail: e instanceof Error ? e.message : String(e) }; }
}

export async function importPending(p: CatalogPending, catalogVersion: string): Promise<ReportRow> {
  try {
    const { data, error } = await supabase.rpc('import_brand_kit_asset', { p: { catalog_id: `pending-${p.id}`, category: PENDING_CAT[p.id] ?? 'pendencias', title: p.title, description: p.description ?? '', asset_type: 'placeholder',
      metadata: { path: p.path, catalog_status: p.status ?? 'em_desenvolvimento', suggested_access: 'franqueados', catalog_version: catalogVersion } } as never });
    if (error) throw error;
    return { id: p.id, title: p.title, result: (data as { action: ReportRow['result'] }).action };
  } catch (e) { return { id: p.id, title: p.title, result: 'failed', detail: e instanceof Error ? e.message : String(e) }; }
}

export async function knownBlobs(shas: string[]) {
  const m = new Map<string, { storage_path: string; thumbnail_path: string | null }>();
  for (let i = 0; i < shas.length; i += 100) {
    const { data, error } = await supabase.from('brand_kit_assets').select('sha256,storage_path,thumbnail_path').in('sha256', shas.slice(i, i + 100)).not('storage_path', 'is', null);
    if (error) throw error;
    for (const r of data) if (r.sha256 && r.storage_path) m.set(r.sha256, { storage_path: r.storage_path, thumbnail_path: r.thumbnail_path });
  }
  return m;
}

export async function runImport(plan: Plan, onProgress: (done: number, total: number) => void, signal?: { stop: boolean }): Promise<ReportRow[]> {
  const todo = plan.items.filter((i) => i.state === 'ok');
  const known = await knownBlobs([...new Set(todo.map((i) => i.sha!))]);
  const rows: ReportRow[] = [];
  const total = todo.length + plan.pending.length; let done = 0;
  for (const i of plan.items) if (i.state !== 'ok') rows.push({ id: i.asset.id, title: i.asset.title, result: i.state === 'sha-mismatch' ? 'failed' : 'missing', detail: i.state === 'missing-package' ? `Pacote ausente: ${i.asset.package}` : i.state === 'missing-file' ? 'Arquivo não encontrado no ZIP' : 'SHA-256 diverge do catálogo' });
  // Duplicatas por SHA: o primeiro registro envia o arquivo; os demais reutilizam o mesmo objeto.
  const first = todo.filter((i) => !i.dupOf), rest = todo.filter((i) => i.dupOf);
  const pool = async (list: PlanItem[], n: number) => { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { for (let it = q.shift(); it && !signal?.stop; it = q.shift()) { rows.push(await importOne(it, plan.catalog.version, known)); onProgress(++done, total); } })); };
  await pool(first, 3); await pool(rest, 3);
  for (const p of plan.pending) { if (signal?.stop) break; rows.push(await importPending(p, plan.catalog.version)); onProgress(++done, total); }
  return rows;
}
