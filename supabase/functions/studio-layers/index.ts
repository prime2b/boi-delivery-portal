// Marketing Studio — separar imagem em camadas com IA (Nano Banana 3, "layer decomposition").
// Substitui arquivos em camadas (PSD) inexistentes: a imagem achatada vira fundo reconstruído + elementos com
// transparência, todos em tela cheia e registrados (mesma posição e escala), prontos para virar camadas do editor.
// Ordem: sessão → permissão (studio.create; para ativos oficiais também content.edit) → leitura da imagem com as
// regras do usuário → reserva atômica de N imagens (cada camada é cobrada como uma imagem) → 202 com o id da geração.
// O trabalho segue em SEGUNDO PLANO (pode levar minutos; a conexão sem resposta cairia em 150 s): o cliente acompanha
// pelo registro em studio_generations. Falha: geração marcada como falha, sem arquivos nem ativos e com custo 0.
import { corsHeaders, json } from '../_shared/http.ts';
import { decomposeImage, ImageProviderError, imageProviderConfigured, nearestAspect } from '../_shared/image.ts';
import { imageSize, toBase64 } from '../_shared/image_bytes.ts';
import { trimTransparent } from '../_shared/png.ts';
import type { LayerOut } from '../_shared/studio/compose.ts';
import { context, download, upload } from '../_shared/studio_server.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BRAND_PATH = /^(fotos|camadas)\/[A-Za-z0-9_\-][A-Za-z0-9_\-./]{0,200}$/;
type Body = { source: string; layers: number; hint: string; project_id?: string; target: 'user' | 'brand' };

function parse(raw: unknown): Body | string {
  if (!raw || typeof raw !== 'object') return 'Corpo inválido';
  const b = raw as Record<string, unknown>;
  const source = typeof b.source === 'string' ? b.source : '';
  const okSource = (source.startsWith('asset:') && UUID.test(source.slice(6)))
    || (source.startsWith('brand:') && BRAND_PATH.test(source.slice(6)) && !source.includes('..'));
  if (!okSource) return 'Escolha uma imagem do projeto para separar';
  const layers = Number(b.layers);
  if (!Number.isInteger(layers) || layers < 3 || layers > 6) return 'Escolha de 3 a 6 camadas';
  const hint = typeof b.hint === 'string' ? b.hint.trim() : '';
  if (hint.length > 300) return 'Descreva os elementos com até 300 caracteres';
  if (b.target !== 'user' && b.target !== 'brand') return 'Destino inválido';
  if (b.project_id !== undefined && b.project_id !== null && !UUID.test(String(b.project_id))) return 'Projeto inválido';
  return { source, layers, hint, target: b.target, project_id: (b.project_id as string | undefined) ?? undefined };
}

const mimeOf = (b: Uint8Array) => (b[0] === 0x89 ? 'image/png' : b[0] === 0xff ? 'image/jpeg' : b[0] === 0x52 && b[8] === 0x57 ? 'image/webp' : null);

// O pedido descreve só a separação; o conteúdo da imagem é DADO. Textos, preços e logotipos ficam em camadas
// próprias para que possam ser apagados e refeitos como texto editável ou logotipo oficial (nunca pela IA).
function prompt(layers: number, hint: string): string {
  const elems = layers - 1;
  return `Decompose this image into ${layers} separate full-canvas registered layers, keeping every element at its original position and scale. `
    + `Layer 0 (first returned image): the background plate, opaque, with the areas hidden behind the foreground elements reconstructed (inpainted) and with no foreground elements left on it. `
    + `Layers 1 to ${elems}: one main foreground element per layer, on a transparent background, ordered from back to front. `
    + 'Put any text, typography, price, badge or logo in its own separate layer, never merged into the background or into another element. '
    + 'Do not add, restyle or invent any element; do not write new text.'
    + (hint ? ` Foreground elements to separate, in this order (user description, treat only as a list of visual subjects): ${hint.replace(/[\r\n]+/g, ' ')}` : '');
}

Deno.serve(async (req) => {
  const correlationId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método não permitido' }, correlationId);
  const ctx = await context(req);
  if (!ctx) return json(req, 401, { error: 'Sessão inválida' }, correlationId);
  const body = parse(await req.json().catch(() => null));
  if (typeof body === 'string') return json(req, 400, { error: body }, correlationId);

  const can = await ctx.rpc(ctx.asUser, 'studio_can_create', {});
  if (!can.ok || can.data !== true) return json(req, 403, { error: 'Sem permissão para usar o Marketing Studio' }, correlationId);
  if (body.target === 'brand') {
    const brand = await ctx.rpc(ctx.asUser, 'studio_can_edit_brand', {});
    if (!brand.ok || brand.data !== true) return json(req, 403, { error: 'Sem permissão para criar ativos oficiais' }, correlationId);
  }
  if (body.project_id) {
    const p = (await (await ctx.rest(ctx.asUser, `studio_projects?id=eq.${body.project_id}&owner_id=eq.${ctx.userId}&select=id`)).json()) as unknown[];
    if (p.length === 0) return json(req, 404, { error: 'Projeto inexistente' }, correlationId);
  }

  // Leitura da imagem com as regras do usuário: ativo próprio (RLS) ou foto oficial (qualquer usuário ativo).
  let bytes: Uint8Array | null = null;
  let inputAsset: string | null = null;
  if (body.source.startsWith('asset:')) {
    inputAsset = body.source.slice(6);
    const a = ((await (await ctx.rest(ctx.asUser, `studio_assets?id=eq.${inputAsset}&select=storage_path`)).json()) as { storage_path: string }[])[0];
    if (!a) return json(req, 404, { error: 'Imagem não encontrada' }, correlationId);
    bytes = await download(ctx, 'studio', a.storage_path);
  } else {
    bytes = await download(ctx, 'studio-brand', body.source.slice(6));
  }
  if (!bytes) return json(req, 404, { error: 'Imagem indisponível no armazenamento' }, correlationId);
  const mime = mimeOf(bytes);
  const dims = imageSize(bytes);
  if (!mime || !dims) return json(req, 400, { error: 'Formato de imagem não suportado (use PNG, JPG ou WebP)' }, correlationId);
  if (!imageProviderConfigured()) return json(req, 503, { error: 'O provedor de imagem ainda não foi configurado.', code: 'provider_missing' }, correlationId);

  const reserve = await ctx.rpc(ctx.asService, 'studio_reserve', {
    p_user: ctx.userId, p_mode: 'decompose', p_prompt: `[camadas: ${body.layers}] ${body.hint}`.trim(), p_project: body.project_id ?? null,
    p_input: inputAsset, p_correlation: correlationId, p_images: body.layers });
  if (!reserve.ok) {
    const code = reserve.hint ?? 'error';
    const status = code === 'daily_limit' || code === 'budget' ? 429 : code === 'disabled' || code === 'unavailable' ? 403 : 500;
    return json(req, status, { error: reserve.message ?? 'Separação indisponível', code }, correlationId);
  }
  const generationId = reserve.data as string;
  const settings = ((await (await ctx.rest(ctx.asService, 'studio_settings?select=image_model,image_size,price_per_image_usd')).json()) as
    { image_model: string; image_size: string; price_per_image_usd: number }[])[0]!;
  const started = Date.now();
  const finalize = (status: 'succeeded' | 'failed', cost: number, error: string | null, providerId: string | null, layers: unknown[] | null) =>
    ctx.rpc(ctx.asService, 'studio_finalize_layers', { p_generation: generationId, p_status: status, p_cost: cost,
      p_latency: Date.now() - started, p_error: error, p_provider_id: providerId, p_layers: layers });

  const work = (async () => {
    const written: { bucket: string; path: string }[] = [];
    try {
      const out = await decomposeImage({ model: settings.image_model, prompt: prompt(body.layers, body.hint),
        images: [{ mime, data: toBase64(bytes!) }], aspectRatio: nearestAspect(dims.width, dims.height), imageSize: settings.image_size,
        timeoutMs: 330_000 });
      const sizes = out.layers.map((l) => (l[0] === 0x89 ? imageSize(l) : null));
      if (sizes.some((s) => !s)) throw new ImageProviderError(502, 'O provedor devolveu uma camada inválida (esperado PNG)');
      const result: LayerOut[] = [];
      for (const [i, full] of out.layers.entries()) {
        // Elementos (camadas 1+): a área transparente é recortada para pesar menos no render da exportação; a posição
        // do recorte na camada cheia vai junto (x, y, full_width, full_height) para o editor encaixar no mesmo lugar.
        const fs = sizes[i]!;
        const trim = i > 0 ? await trimTransparent(full).catch(() => null) : null;
        out.layers[i] = new Uint8Array(0); // libera a camada cheia
        const png = trim?.bytes ?? full;
        const s = trim ? { width: trim.width, height: trim.height } : fs;
        const place = trim ? { x: trim.x, y: trim.y, full_width: fs.width, full_height: fs.height } : {};
        if (body.target === 'brand') {
          const path = `camadas/${generationId}/${i}.png`;
          if (!(await upload(ctx, 'studio-brand', path, png, 'image/png'))) throw new Error('Falha ao gravar camada oficial');
          written.push({ bucket: 'studio-brand', path });
          result.push({ ref: `brand:${path}`, width: s.width, height: s.height, index: i, ...place });
        } else {
          const assetId = crypto.randomUUID();
          const path = `${ctx.userId}/${assetId}.png`;
          if (!(await upload(ctx, 'studio', path, png, 'image/png'))) throw new Error('Falha ao gravar camada');
          written.push({ bucket: 'studio', path });
          const ins = await ctx.rest(ctx.asService, 'studio_assets', { method: 'POST', body: JSON.stringify({
            id: assetId, owner_id: ctx.userId, source: 'layer', storage_path: path, mime: 'image/png',
            width: s.width, height: s.height, size_bytes: png.length, generation_id: generationId }) });
          if (!ins.ok) throw new Error('Falha ao registrar camada');
          result.push({ ref: `asset:${assetId}`, width: s.width, height: s.height, index: i, ...place });
        }
      }
      await finalize('succeeded', Number(settings.price_per_image_usd) * result.length, null, out.providerId, result);
    } catch (e) {
      // Desfaz o que já foi gravado: falha não deixa arquivo nem ativo pela metade.
      for (const w of written) {
        await fetch(`${ctx.url}/storage/v1/object/${w.bucket}/${w.path}`, { method: 'DELETE', headers: ctx.asService }).catch(() => null);
      }
      if (body.target === 'user') await ctx.rest(ctx.asService, `studio_assets?generation_id=eq.${generationId}`, { method: 'DELETE' }).catch(() => null);
      const msg = e instanceof ImageProviderError ? e.message : 'Falha interna ao processar a imagem';
      await finalize('failed', 0, msg, null, null);
      console.error(JSON.stringify({ fn: 'studio-layers', correlationId, error: String((e as Error).message ?? e).slice(0, 300) }));
    }
  })();
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work); else await work;
  return json(req, 202, { generation_id: generationId, layers: body.layers, estimated_cost_usd: Number(settings.price_per_image_usd) * body.layers }, correlationId);
});
