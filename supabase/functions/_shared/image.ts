// Adaptador de IA visual (PRD §8 ImageProvider): Gemini API, modelo configurável (padrão gemini-nano-banana-3),
// via Interactions API sem SDK (ADR-0009 §4). Sem fallback silencioso: erro do provedor é propagado e registrado.
// GEMINI_BASE_URL só é sobrescrito em TESTE (provedor falso local); a chave fica somente em secrets.
import { fromBase64 } from './image_bytes.ts';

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

// Imagens finais da resposta: só os passos `model_output` (os passos de raciocínio podem trazer rascunhos).
// Sem `steps` (formato inesperado), cai na busca genérica. A ordem é preservada (camada 0 = fundo).
function outputImages(body: unknown): Found[] {
  const steps = (body as { steps?: unknown } | null)?.steps;
  if (Array.isArray(steps)) {
    const outs = steps.filter((s) => (s as { type?: string })?.type === 'model_output');
    if (outs.length) return findImage(outs);
  }
  return findImage(body);
}

export type ImageResult = { bytes: Uint8Array; mime: string; providerId: string | null };
type Request = { model: string; prompt: string; images: { mime: string; data: string }[]; aspectRatio: string; imageSize: string; timeoutMs?: number };

export async function generateImage(p: Request): Promise<ImageResult> {
  const r = await call(p);
  const img = outputImages(r.body).pop();
  if (!img) throw new ImageProviderError(502, 'O provedor não devolveu imagem (possível bloqueio de conteúdo). Ajuste o briefing e tente de novo.');
  return { bytes: fromBase64(img.data), mime: img.mime, providerId: r.id };
}

/** Separação em camadas (layer decomposition): N PNGs de tela cheia; camada 0 = fundo reconstruído, demais com alfa. */
export async function decomposeImage(p: Request): Promise<{ layers: Uint8Array[]; providerId: string | null }> {
  const r = await call(p);
  const imgs = outputImages(r.body);
  if (imgs.length < 2) {
    throw new ImageProviderError(502, imgs.length === 0
      ? 'O provedor não devolveu camadas (possível bloqueio de conteúdo). Tente outra imagem.'
      : 'O provedor devolveu só uma imagem, sem separar as camadas. Tente de novo ou descreva os elementos.');
  }
  return { layers: imgs.map((i) => fromBase64(i.data)), providerId: r.id };
}


async function call(p: Request): Promise<{ body: unknown; id: string | null }> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new ImageProviderError(503, 'Provedor de imagem não configurado');
  const base = (Deno.env.get('GEMINI_BASE_URL') ?? 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
  let res: Response;
  try {
    res = await fetch(`${base}/v1beta/interactions`, {
      method: 'POST',
      signal: AbortSignal.timeout(p.timeoutMs ?? 120_000),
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
  // A resposta de camadas traz várias PNGs em base64 (e rascunhos do raciocínio): o texto cru não é guardado.
  let text: string | null = await res.text();
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* resposta não JSON */ }
  if (res.ok) text = null;
  if (!res.ok) {
    // O detalhe técnico do provedor (em inglês, com links) fica só no log da função; a tela recebe uma mensagem acionável.
    const detail = String((body as { error?: { message?: string } } | null)?.error?.message ?? text ?? '').slice(0, 400);
    console.error(JSON.stringify({ provider: 'gemini', status: res.status, detail }));
    throw new ImageProviderError(res.status, providerMessage(res.status, detail));
  }
  return { body, id: (body as { id?: string } | null)?.id ?? null };
}

export function providerMessage(status: number, detail: string): string {
  if (status === 429 && /free tier|quota|limit: 0|billing/i.test(detail)) {
    return 'A conta do provedor de imagem (Gemini) está sem cota ou sem faturamento ativo. A franqueadora precisa ativar o faturamento da chave. Nada foi cobrado.';
  }
  if (status === 429) return 'O provedor de imagem está recebendo muitos pedidos agora. Tente de novo em alguns minutos. Nada foi cobrado.';
  if (status === 401 || status === 403) return 'A chave do provedor de imagem foi recusada. A franqueadora precisa conferir a configuração. Nada foi cobrado.';
  if (status === 400 && /safety|blocked|policy/i.test(detail)) return 'O pedido foi bloqueado pelas regras de segurança do provedor. Ajuste a descrição e tente de novo.';
  if (status === 400) return 'O provedor de imagem recusou o pedido. Ajuste a descrição ou a imagem e tente de novo.';
  return `O provedor de imagem está indisponível no momento (HTTP ${status}). Tente de novo em alguns minutos. Nada foi cobrado.`;
}
