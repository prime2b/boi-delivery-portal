// Utilitários de servidor do Studio: contexto autenticado (JWT do usuário + service role), Storage e resolução
// de referências da composição (brand:, asset:, logo:) para data URIs. Ativo de usuário só resolve se for do dono.
import { env } from './http.ts';
import { type Composition, layerRef, type Resolved } from './studio/compose.ts';
import { imageSize, toBase64 } from './studio_render.ts';

export type Ctx = {
  url: string; userId: string;
  asUser: Record<string, string>; asService: Record<string, string>;
  rest: (h: Record<string, string>, path: string, init?: RequestInit) => Promise<Response>;
  rpc: (h: Record<string, string>, fn: string, args: Record<string, unknown>) => Promise<{ ok: boolean; status: number; data: unknown; code?: string; message?: string; hint?: string }>;
};

export async function context(req: Request): Promise<Ctx | null> {
  const url = env('SUPABASE_URL');
  const anonKey = env('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
  if (!who.ok) return null;
  const userId = ((await who.json()) as { id: string }).id;
  const asUser = { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const asService = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const rest = (h: Record<string, string>, path: string, init: RequestInit = {}) =>
    fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...h, ...(init.headers as Record<string, string> ?? {}) } });
  const rpc = async (h: Record<string, string>, fn: string, args: Record<string, unknown>) => {
    const r = await rest(h, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
    const data = await r.json().catch(() => null);
    if (r.ok) return { ok: true, status: r.status, data };
    const e = (data ?? {}) as { code?: string; message?: string; hint?: string };
    return { ok: false, status: r.status, data, code: e.code, message: e.message, hint: e.hint };
  };
  return { url, userId, asUser, asService, rest, rpc };
}

/** Código PostgreSQL → status HTTP. */
export function httpStatus(code?: string): number {
  return code === '42501' ? 403 : code === 'P0002' ? 404 : code === '55000' ? 409 : code === '22023' || code === '23514' ? 422 : 500;
}

export async function download(ctx: Ctx, bucket: string, path: string): Promise<Uint8Array | null> {
  const r = await fetch(`${ctx.url}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, { headers: ctx.asService });
  if (!r.ok) return null;
  return new Uint8Array(await r.arrayBuffer());
}

export async function upload(ctx: Ctx, bucket: string, path: string, bytes: Uint8Array, mime: string, upsert = false): Promise<boolean> {
  const r = await fetch(`${ctx.url}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    headers: { apikey: ctx.asService.apikey!, Authorization: ctx.asService.Authorization!, 'Content-Type': mime, 'x-upsert': upsert ? 'true' : 'false' },
    body: bytes,
  });
  return r.ok;
}

export async function signedUrl(ctx: Ctx, bucket: string, path: string, seconds: number, downloadName?: string): Promise<string | null> {
  const r = await fetch(`${ctx.url}/storage/v1/object/sign/${bucket}/${path}`, { method: 'POST', headers: ctx.asService, body: JSON.stringify({ expiresIn: seconds }) });
  if (!r.ok) return null;
  const s = ((await r.json()) as { signedURL?: string }).signedURL;
  if (!s) return null;
  // Caminho relativo: o host interno da função (ex.: kong no ambiente local) não é o host público; o cliente prefixa a URL do projeto.
  return `/storage/v1${s}${downloadName ? `&download=${encodeURIComponent(downloadName)}` : ''}`;
}

const MIMES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
function sniff(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  return null;
}

/**
 * Resolve todas as imagens da composição. `owner` limita ativos (asset:) aos do dono do projeto;
 * logotipos vêm da versão do Brand Kit informada (ou da última publicada). Falha explícita se algo faltar.
 */
export async function resolveAll(ctx: Ctx, c: Composition, owner: string, brandKitVersionId: string | null): Promise<{ resolve: (ref: string) => Resolved } | { error: string }> {
  const refs = [...new Set(c.layers.map(layerRef).filter((r): r is string => !!r))];
  const map = new Map<string, Resolved>();
  let logos: { key: string; path: string }[] | null = null;
  for (const ref of refs) {
    let bucket = '', path = '';
    if (ref.startsWith('brand:')) { bucket = 'studio-brand'; path = ref.slice(6); }
    else if (ref.startsWith('asset:')) {
      const id = ref.slice(6);
      const a = ((await (await ctx.rest(ctx.asService, `studio_assets?id=eq.${id}&owner_id=eq.${owner}&select=storage_path`)).json()) as { storage_path: string }[])[0];
      if (!a) return { error: 'Imagem da composição não pertence a este projeto' };
      bucket = 'studio'; path = a.storage_path;
    } else if (ref.startsWith('logo:')) {
      if (!logos) {
        const q = brandKitVersionId ? `brand_kit_versions?id=eq.${brandKitVersionId}&select=logos` : 'brand_kit_versions?status=eq.published&select=logos&order=version.desc&limit=1';
        logos = (((await (await ctx.rest(ctx.asService, q)).json()) as { logos: { key: string; path: string }[] }[])[0]?.logos) ?? [];
      }
      const l = logos.find((x) => x.key === ref.slice(5));
      if (!l) return { error: 'Logotipo não encontrado no Brand Kit publicado' };
      bucket = 'studio-brand'; path = l.path;
    } else return { error: 'Referência de imagem inválida' };
    const bytes = await download(ctx, bucket, path);
    if (!bytes) return { error: 'Imagem da composição indisponível no armazenamento' };
    const mime = sniff(bytes) ?? MIMES[path.split('.').pop()?.toLowerCase() ?? ''];
    const size = imageSize(bytes);
    if (!mime || !size || sniff(bytes) === null) return { error: 'Formato de imagem não suportado na exportação (use PNG ou JPG)' };
    map.set(ref, { href: `data:${mime};base64,${toBase64(bytes)}`, ...size });
  }
  return { resolve: (ref) => map.get(ref) ?? null };
}
