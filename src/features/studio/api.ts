// Marketing Studio — acesso a dados do navegador. Autorização real: RLS + RPCs no banco e Edge Functions.
// A composição é renderizada pelo MESMO módulo usado na exportação (compose.ts), garantindo prévia = arquivo final.
import { useQueries, useQuery } from '@tanstack/react-query';
import { functionsUrl, supabase } from '../../lib/supabase';
import {
  type Composition, type Editable, type Layer, type LayerOut, type Resolved, layerRef, validateComposition,
} from '../../../supabase/functions/_shared/studio/compose.ts';

export * from '../../../supabase/functions/_shared/studio/compose.ts';

export type ProjectStatus = 'draft' | 'in_review' | 'changes_requested' | 'approved' | 'rejected' | 'revoked';
export type Project = {
  id: string; owner_id: string; franchise_id: string | null; title: string; kind: 'template' | 'free'; template_version_id: string | null;
  composition: Composition; content_hash: string; status: ProjectStatus; converted_at: string | null; created_at: string; updated_at: string;
};
export type TemplateVersion = { id: string; template_id: string; version: number; composition: Composition; editable: Editable; brand_kit_version_id: string | null };
export type BrandLogo = { key: string; name: string; path: string };
export type BrandKit = { id: string; version: number | null; colors: string[]; fonts: string[]; logos: BrandLogo[]; mandatory_text: string | null; notes: string | null; status: 'draft' | 'published'; published_at: string | null };
export type StudioStatus = { ai_enabled: boolean; daily_limit: number; used_today: number; background_removal: boolean };

export const STATUS_LABEL: Record<ProjectStatus, [string, string]> = {
  draft: ['Rascunho', ''], in_review: ['Em aprovação', 'badge-info'], changes_requested: ['Ajustes solicitados', 'badge-warning'],
  approved: ['Aprovado', 'badge-success'], rejected: ['Reprovado', 'badge-danger'], revoked: ['Revogado', 'badge-danger'],
};

export class StudioError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

async function call<T>(fn: 'studio-export' | 'studio-generate' | 'studio-layers', body: unknown): Promise<T> {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, 'x-correlation-id': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new StudioError(String(j.error ?? 'Falha na operação. Tente novamente.'), res.status, j.code as string | undefined);
  return j as T;
}

/** Exporta no servidor e inicia o download pela URL assinada curta (o caminho volta relativo ao projeto Supabase). */
export async function exportProject(projectId: string, format: 'png' | 'jpg') {
  const r = await call<{ download_path: string; width: number; height: number; size_bytes: number; kind: string }>('studio-export', { action: 'export', project_id: projectId, format });
  const base = (import.meta.env.VITE_SUPABASE_URL as string).replace(/\/$/, '');
  const a = document.createElement('a');
  a.href = `${base}${r.download_path}`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  return r;
}

export const renderPreview = (projectId: string, versionId: string) =>
  call<{ preview_path: string }>('studio-export', { action: 'preview', project_id: projectId, version_id: versionId });

export const generateImage = (body: { mode: 'generate' | 'edit'; prompt: string; width: number; height: number; project_id?: string; input_asset_id?: string }) =>
  call<{ asset_id: string; width: number; height: number }>('studio-generate', body);

// ------------------------------------------------------------------ separação em camadas (Nano Banana 3)
export const startLayerSplit = (body: { source: string; layers: number; hint: string; target: 'user' | 'brand'; project_id?: string }) =>
  call<{ generation_id: string; layers: number; estimated_cost_usd: number }>('studio-layers', body);

/** Acompanha a separação (roda em segundo plano no servidor) até concluir ou falhar. */
export async function waitLayerSplit(id: string, signal: AbortSignal, timeoutMs = 7 * 60_000): Promise<LayerOut[]> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (signal.aborted) throw new StudioError('Acompanhamento cancelado', 0);
    const { data, error } = await supabase.from('studio_generations').select('status,error,output_layers').eq('id', id).single();
    if (error) throw new StudioError('Não foi possível acompanhar a separação. Tente de novo.', 0);
    if (data.status === 'succeeded') return ((data.output_layers ?? []) as LayerOut[]).slice().sort((a, b) => a.index - b.index);
    if (data.status === 'failed') throw new StudioError(data.error ?? 'A separação falhou.', 502, 'provider_error');
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new StudioError('A separação está demorando mais que o esperado. Ela continua no servidor; tente reabrir mais tarde.', 504);
}

export function studioErrorText(e: unknown): string {
  if (e instanceof StudioError) {
    if (e.code === 'disabled') return 'A IA visual está desligada pela franqueadora no momento.';
    if (e.code === 'provider_missing') return 'A IA visual ainda não foi configurada pela franqueadora.';
    if (e.code === 'daily_limit') return 'Você atingiu o limite diário de imagens geradas. Tente novamente amanhã.';
    if (e.code === 'budget') return 'O limite mensal de IA visual da rede foi atingido.';
    return e.message;
  }
  const m = (e as { message?: string })?.message ?? '';
  return m && m.length < 200 ? m : 'Algo deu errado. Tente novamente.';
}

// ------------------------------------------------------------------ upload de imagens
const MAX_SIDE = 2400;
/**
 * Prepara a imagem no navegador: decodifica, reduz para no máximo 2400 px e reencoda em PNG (se tiver transparência)
 * ou JPG. WebP/HEIC viram PNG/JPG — a exportação no servidor só aceita PNG e JPG.
 */
export async function prepareImage(file: File): Promise<{ blob: Blob; mime: 'image/png' | 'image/jpeg'; width: number; height: number }> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Envie uma imagem PNG, JPG ou WebP.');
  if (file.size > 20 * 1024 * 1024) throw new Error('A imagem passa de 20 MB.');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('Não foi possível ler esta imagem.'); });
  const s = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * s)), height = Math.max(1, Math.round(bmp.height * s));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  let alpha = false;
  if (file.type !== 'image/jpeg') {
    const d = ctx.getImageData(0, 0, width, height).data;
    for (let i = 3; i < d.length; i += 4 * 7) if (d[i]! < 250) { alpha = true; break; }
  }
  const mime = alpha ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Falha ao converter a imagem.'))), mime, 0.9));
  return { blob, mime, width, height };
}

/** Upload do usuário: Storage privado (pasta = uid) + registro do ativo. Devolve a referência `asset:<id>`. */
export async function uploadUserImage(uid: string, file: File) {
  const img = await prepareImage(file);
  const path = `${uid}/${crypto.randomUUID()}.${img.mime === 'image/png' ? 'png' : 'jpg'}`;
  const up = await supabase.storage.from('studio').upload(path, img.blob, { contentType: img.mime, upsert: false });
  if (up.error) throw up.error;
  const { data, error } = await supabase.rpc('studio_register_upload', { p_path: path, p_mime: img.mime, p_size: img.blob.size, p_width: img.width, p_height: img.height });
  if (error) throw error;
  return { ref: `asset:${data as string}`, width: img.width, height: img.height };
}

/** Upload oficial (franqueadora) no bucket studio-brand. Devolve a referência `brand:<caminho>`. */
export async function uploadBrandImage(folder: 'fotos' | 'logos', file: File) {
  const img = await prepareImage(file);
  const path = `${folder}/${crypto.randomUUID()}.${img.mime === 'image/png' ? 'png' : 'jpg'}`;
  const up = await supabase.storage.from('studio-brand').upload(path, img.blob, { contentType: img.mime, upsert: false });
  if (up.error) throw up.error;
  return { path, ref: `brand:${path}`, width: img.width, height: img.height };
}

// ------------------------------------------------------------------ resolução de imagens para a prévia
async function loadSize(href: string): Promise<{ width: number; height: number }> {
  return new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => ok({ width: im.naturalWidth, height: im.naturalHeight });
    im.onerror = () => fail(new Error('Imagem indisponível'));
    im.src = href;
  });
}

async function resolveRef(ref: string, logos: BrandLogo[]): Promise<Resolved> {
  let bucket: 'studio' | 'studio-brand', path: string | undefined;
  if (ref.startsWith('brand:')) { bucket = 'studio-brand'; path = ref.slice(6); }
  else if (ref.startsWith('logo:')) { bucket = 'studio-brand'; path = logos.find((l) => l.key === ref.slice(5))?.path; }
  else if (ref.startsWith('asset:')) {
    bucket = 'studio';
    const { data } = await supabase.from('studio_assets').select('storage_path').eq('id', ref.slice(6)).maybeSingle();
    path = data?.storage_path;
  } else return null;
  if (!path) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (error || !data) return null;
  const size = await loadSize(data.signedUrl).catch(() => null);
  return size ? { href: data.signedUrl, ...size } : null;
}

/** Resolve todas as imagens/logotipos da composição (URLs assinadas de 1 h, em cache por referência). */
export function useResolver(c: Composition | undefined, logos: BrandLogo[]) {
  const refs = [...new Set((c?.layers ?? []).map(layerRef).filter((r): r is string => !!r))];
  const logoKey = logos.map((l) => `${l.key}=${l.path}`).join('|');
  const qs = useQueries({
    queries: refs.map((ref) => ({
      queryKey: ['studio-ref', ref, ref.startsWith('logo:') ? logoKey : ''],
      queryFn: () => resolveRef(ref, logos),
      staleTime: 50 * 60_000, gcTime: 55 * 60_000,
    })),
  });
  const map = new Map<string, Resolved>();
  refs.forEach((r, i) => map.set(r, qs[i]?.data ?? null));
  const loading = qs.some((q) => q.isPending);
  return { resolve: (ref: string) => map.get(ref) ?? null, loading };
}

// ------------------------------------------------------------------ consultas
export function usePublishedBrandKit(id?: string | null) {
  return useQuery({
    queryKey: ['brand-kit-published', id ?? 'latest'],
    queryFn: async () => {
      let q = supabase.from('brand_kit_versions').select('*').eq('status', 'published');
      q = id ? q.eq('id', id) : q.order('version', { ascending: false }).limit(1);
      const { data, error } = await q.maybeSingle();
      if (error) throw error;
      return (data as unknown as BrandKit | null) ?? null;
    },
  });
}

export function useStudioStatus() {
  return useQuery({
    queryKey: ['studio-status'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('studio_status');
      if (error) throw error;
      return ((data as unknown as StudioStatus[])[0] ?? { ai_enabled: false, daily_limit: 0, used_today: 0, background_removal: false });
    },
  });
}

export function parseComposition(raw: unknown): Composition {
  const v = validateComposition(raw);
  if (!v.ok) throw new Error(v.error);
  return v.value;
}

export function newId(layers: Layer[], prefix: string) {
  let i = layers.length + 1;
  while (layers.some((l) => l.id === `${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

export function layerLabel(l: Layer): string {
  if (l.name) return l.name;
  if (l.type === 'text') return l.text.trim().slice(0, 28) || 'Texto';
  return { image: 'Imagem', logo: 'Logotipo', shape: l.type === 'shape' && l.shape === 'ellipse' ? 'Elipse' : 'Retângulo' }[l.type] ?? l.type;
}
