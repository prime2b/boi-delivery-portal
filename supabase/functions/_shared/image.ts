// Adaptador de IA visual (PRD §8 ImageProvider): Gemini API, modelo configurável (padrão gemini-nano-banana-3),
// via Interactions API sem SDK (ADR-0009 §4). Sem fallback silencioso: erro do provedor é propagado e registrado.
// GEMINI_BASE_URL só é sobrescrito em TESTE (provedor falso local); a chave fica somente em secrets.

export class ImageProviderError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function imageProviderConfigured(): boolean {
  return !!Deno.env.get('GEMINI_API_KEY');
}

const ASPECTS: [string, number][] = [['1:1', 1], ['4:5', 0.8], ['3:4', 0.75], ['2:3', 2 / 3], ['9:16', 9 / 16], ['5:4', 1.25], ['4:3', 4 / 3], ['3:2', 1.5], ['16:9', 16 / 9]];
export function nearestAspect(width: number, height: number): string {
  const r = width / height;
  return ASPECTS.reduce((best, cur) => (Math.abs(Math.log(cur[1] / r)) < Math.abs(Math.log(best[1] / r)) ? cur : best))[0];
}

type Found = { data: string; mime: string };
// Procura o último bloco de imagem (base64) na resposta, qualquer que seja a profundidade (steps → model_output).
function findImage(node: unknown, acc: Found[] = []): Found[] {
  if (Array.isArray(node)) { for (const x of node) findImage(x, acc); return acc; }
  if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>;
    if (o.type === 'image' && typeof o.data === 'string' && o.data.length > 100) {
      acc.push({ data: o.data, mime: String(o.mime_type ?? o.mimeType ?? 'image/png') });
    }
    for (const [k, v] of Object.entries(o)) if (k !== 'data') findImage(v, acc);
  }
  return acc;
}

export type ImageResult = { bytes: Uint8Array; mime: string; providerId: string | null };

export async function generateImage(p: {
  model: string; prompt: string; images: { mime: string; data: string }[]; aspectRatio: string; imageSize: string;
}): Promise<ImageResult> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new ImageProviderError(503, 'Provedor de imagem não configurado');
  const base = (Deno.env.get('GEMINI_BASE_URL') ?? 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
  let res: Response;
  try {
    res = await fetch(`${base}/v1beta/interactions`, {
      method: 'POST',
      signal: AbortSignal.timeout(120_000),
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
      body: JSON.stringify({
        model: p.model,
        input: [{ type: 'text', text: p.prompt }, ...p.images.map((i) => ({ type: 'image', mime_type: i.mime, data: i.data }))],
        response_format: { type: 'image', mime_type: 'image/png', aspect_ratio: p.aspectRatio, image_size: p.imageSize },
      }),
    });
  } catch (e) {
    throw new ImageProviderError(504, (e as Error).name === 'TimeoutError' ? 'O provedor de imagem não respondeu a tempo' : 'Falha de rede ao chamar o provedor de imagem');
  }
  const text = await res.text();
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* resposta não JSON */ }
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } } | null)?.error?.message ?? `HTTP ${res.status}`;
    throw new ImageProviderError(res.status, `Provedor de imagem respondeu ${res.status}: ${String(msg).slice(0, 300)}`);
  }
  const img = findImage(body).pop();
  if (!img) throw new ImageProviderError(502, 'O provedor não devolveu imagem (possível bloqueio de conteúdo). Ajuste o briefing e tente de novo.');
  const bytes = Uint8Array.from(atob(img.data), (c) => c.charCodeAt(0));
  return { bytes, mime: img.mime, providerId: (body as { id?: string } | null)?.id ?? null };
}
