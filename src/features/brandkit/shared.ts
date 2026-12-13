import { supabase } from '../../lib/supabase';

export type BkCategory = { id: string; slug: string; name: string; description: string | null; parent_id: string | null; icon: string | null; sort_order: number; is_active: boolean };
export type BkAsset = {
  id: string; catalog_id: string | null; category_id: string; title: string; description: string | null; asset_type: string; storage_path: string | null; thumbnail_path: string | null;
  mime_type: string | null; file_size: number | null; width: number | null; height: number | null; tags: string[]; status: string; visibility: string; version: number;
  source: string | null; sha256: string | null; is_featured: boolean; ai_reference_enabled: boolean; carousel_group_id: string | null; carousel_position: number | null;
  sort_order: number; metadata: Record<string, unknown>; approved_at: string | null; created_at: string; updated_at: string;
};
export const ASSET_COLUMNS = 'id,catalog_id,category_id,title,description,asset_type,storage_path,thumbnail_path,mime_type,file_size,width,height,tags,status,visibility,version,source,sha256,is_featured,ai_reference_enabled,carousel_group_id,carousel_position,sort_order,metadata,approved_at,created_at,updated_at';

export const STATUS: Record<string, [string, string]> = {
  draft: ['Rascunho', ''], in_review: ['Em revisão', 'badge-info'], approved: ['Aprovado', 'badge-success'],
  historical_reference: ['Referência histórica', 'badge-warning'], in_development: ['Em desenvolvimento', 'badge-brand'], archived: ['Arquivado', ''],
};
export const VISIBILITY: Record<string, string> = { hidden: 'Oculto (só equipe de marketing)', franchisor: 'Só franqueadora', franchisees: 'Toda a rede' };

// Abas da tela do Brand Kit: slug da categoria (ou grupo) que cada uma exibe.
export const TABS: { key: string; label: string; slugs: string[] }[] = [
  { key: 'visao-geral', label: 'Visão geral', slugs: [] },
  { key: 'pastas', label: 'Pastas', slugs: [] },
  { key: 'brand-book', label: 'Brand Book', slugs: ['brand_book'] },
  { key: 'logotipos', label: 'Logotipos', slugs: ['logotipos'] },
  { key: 'mascote', label: 'Mascote', slugs: ['mascote'] },
  { key: 'identidade', label: 'Identidade visual', slugs: ['identidade_visual'] },
  { key: 'campanhas', label: 'Campanhas', slugs: ['campanhas'] },
  { key: 'franquias', label: 'Franquias', slugs: ['franquias'] },
  { key: 'imagens', label: 'Banco de imagens', slugs: ['banco_imagens'] },
  { key: 'templates', label: 'Templates', slugs: ['templates'] },
];

export const LINES: Record<string, string> = {
  'impacto-e-personalidade': 'Impacto e personalidade', 'gastronomia-e-comercial': 'Gastronomia e comercial', 'tecnologia-e-conveniencia': 'Tecnologia e conveniência',
};
export const MONTHS: Record<string, string> = {
  '01-janeiro': 'Janeiro', '02-fevereiro': 'Fevereiro', '03-marco': 'Março', '04-abril': 'Abril', '05-maio': 'Maio', '06-junho': 'Junho', '07-julho': 'Julho',
  '08-agosto': 'Agosto', '09-setembro': 'Setembro', '10-outubro': 'Outubro', '11-novembro': 'Novembro', '12-dezembro': 'Dezembro',
};

export const meta = (a: BkAsset, k: string) => { const v = a.metadata?.[k]; return typeof v === 'string' ? v : undefined; };
export const isImage = (a: BkAsset) => !!a.mime_type?.startsWith('image/') && a.mime_type !== 'image/svg+xml';
export const fileExt = (a: BkAsset) => (a.storage_path?.split('.').pop() ?? a.mime_type?.split('/').pop() ?? '').toUpperCase().slice(0, 5);
export const format = (a: BkAsset) => {
  if (!a.width || !a.height) return null;
  const r = a.width / a.height;
  if (Math.abs(r - 0.8) < 0.03) return 'Feed 4:5';
  if (Math.abs(r - 1) < 0.03) return 'Quadrado 1:1';
  if (Math.abs(r - 9 / 16) < 0.03) return 'Stories 9:16';
  if (r > 1.2) return 'Paisagem';
  return 'Retrato';
};
export const hexToRgb = (hex: string) => { const n = parseInt(hex.replace('#', ''), 16); return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`; };

// URLs assinadas em lote (miniaturas de uma página): uma chamada por lote, validade de 1 h.
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const uniq = [...new Set(paths.filter(Boolean))];
  if (!uniq.length) return {};
  const out: Record<string, string> = {};
  for (let i = 0; i < uniq.length; i += 100) {
    const { data, error } = await supabase.storage.from('brand-kit').createSignedUrls(uniq.slice(i, i + 100), 3600);
    if (error) throw error;
    for (const d of data) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  }
  return out;
}

export async function downloadAsset(a: BkAsset) {
  if (!a.storage_path) throw new Error('Este item ainda não tem arquivo.');
  const name = a.storage_path.split('/').pop() ?? a.title;
  const { data, error } = await supabase.storage.from('brand-kit').createSignedUrl(a.storage_path, 120, { download: name });
  if (error) throw error;
  const link = document.createElement('a'); link.href = data.signedUrl; link.rel = 'noopener'; document.body.appendChild(link); link.click(); link.remove();
  await supabase.from('download_events').insert({ content_type: 'brand_kit_asset', content_id: a.id }).then(() => undefined, () => undefined);
}

export const fmtBytes = (n: number | null | undefined) => (!n ? '—' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

// ZIP montado no navegador a partir de URLs assinadas (kit essencial e seleção múltipla). Não passa por servidor algum.
export async function downloadZip(assets: BkAsset[], zipName: string, onProgress?: (done: number, total: number) => void) {
  const zip = await import('@zip.js/zip.js');
  const files = assets.filter((a) => a.storage_path);
  const writer = new zip.ZipWriter(new zip.BlobWriter('application/zip'), { level: 0 }); // originais já comprimidos: sem recompressão
  const used = new Set<string>();
  let done = 0;
  for (const a of files) {
    const base = (meta(a, 'path') ?? a.storage_path!).split('/').slice(-2).join('/');
    let name = base; for (let i = 2; used.has(name); i++) name = base.replace(/(\.[^.]+)?$/, `-${i}$1`);
    used.add(name);
    const { data, error } = await supabase.storage.from('brand-kit').createSignedUrl(a.storage_path!, 300);
    if (error) throw error;
    const res = await fetch(data.signedUrl); if (!res.ok) throw new Error(`Falha ao baixar “${a.title}”.`);
    await writer.add(name, new zip.BlobReader(await res.blob()));
    onProgress?.(++done, files.length);
    void supabase.from('download_events').insert({ content_type: 'brand_kit_asset', content_id: a.id }).then(() => undefined, () => undefined);
  }
  const blob = await writer.close();
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = zipName; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
