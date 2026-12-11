// Marketing Studio — composição (JSON v1) → SVG. Módulo PURO compartilhado pelo editor (navegador) e pela
// exportação (Edge Function), para que a prévia e o arquivo final sejam idênticos (ADR-0009).
// Sem dependência de DOM ou Deno. Texto: quebra de linha explícita calculada com as larguras das próprias fontes
// (metrics.ts) e kerning desligado; o SVG resultante usa <tspan> por linha.
import { CHARS, METRICS } from './metrics.ts';

export type FontFamily = 'Inter' | 'Nunito';
export const FONT_WEIGHTS: Record<FontFamily, number[]> = { Inter: [400, 600, 700, 800], Nunito: [400, 700, 800, 900] };
export const FORMATS = [
  { key: 'feed', label: 'Feed quadrado (1080×1080)', width: 1080, height: 1080 },
  { key: 'retrato', label: 'Feed retrato 4:5 (1080×1350)', width: 1080, height: 1350 },
  { key: 'story', label: 'Story/Reels 9:16 (1080×1920)', width: 1080, height: 1920 },
] as const;

type Base = { id: string; name?: string; x: number; y: number; w: number; h: number; rotation?: number; opacity?: number; locked?: boolean };
export type ImageLayer = Base & { type: 'image'; src: string; crop?: { x: number; y: number; zoom: number }; radius?: number };
export type TextLayer = Base & {
  type: 'text'; text: string; font: FontFamily; weight: number; size: number; color: string;
  align: 'left' | 'center' | 'right'; lineHeight: number; uppercase?: boolean;
};
export type ShapeLayer = Base & { type: 'shape'; shape: 'rect' | 'ellipse'; fill: string; radius?: number };
export type LogoLayer = Base & { type: 'logo'; logo: string };
export type Layer = ImageLayer | TextLayer | ShapeLayer | LogoLayer;
export type Composition = { v: 1; width: number; height: number; background: string; layers: Layer[] };
export type EditableSpec = { maxChars?: number; maxLines?: number; replace?: boolean; label?: string };
export type Editable = Record<string, EditableSpec>;
export type Resolved = { href: string; width: number; height: number } | null;
export type Resolver = (ref: string) => Resolved;

// ------------------------------------------------------------------ validação
const ID = /^[a-z0-9_-]{1,40}$/i;
const COLOR = /^#[0-9a-f]{6}$/i;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const SRC = new RegExp(`^(brand:[A-Za-z0-9_\\-][A-Za-z0-9_\\-./]{0,200}|asset:${UUID})$`, 'i');
const num = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

export function validateComposition(raw: unknown): { ok: true; value: Composition } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Composição inválida' };
  const c = raw as Record<string, unknown>;
  if (c.v !== 1) return { ok: false, error: 'Versão de composição não suportada' };
  if (!num(c.width, 200, 4000) || !num(c.height, 200, 4000) || !Number.isInteger(c.width) || !Number.isInteger(c.height)) return { ok: false, error: 'Dimensões inválidas (200 a 4000 px)' };
  if (typeof c.background !== 'string' || !COLOR.test(c.background)) return { ok: false, error: 'Cor de fundo inválida' };
  if (!Array.isArray(c.layers) || c.layers.length > 60) return { ok: false, error: 'Camadas inválidas (máximo 60)' };
  const seen = new Set<string>();
  for (const [i, l0] of (c.layers as unknown[]).entries()) {
    const l = l0 as Record<string, unknown>;
    const where = `Camada ${i + 1}`;
    if (!l || typeof l !== 'object' || typeof l.id !== 'string' || !ID.test(l.id) || seen.has(l.id)) return { ok: false, error: `${where}: identificador inválido` };
    seen.add(l.id);
    if (!num(l.x, -8000, 8000) || !num(l.y, -8000, 8000) || !num(l.w, 1, 8000) || !num(l.h, 1, 8000)) return { ok: false, error: `${where}: posição ou tamanho inválido` };
    if (l.rotation !== undefined && !num(l.rotation, -360, 360)) return { ok: false, error: `${where}: rotação inválida` };
    if (l.opacity !== undefined && !num(l.opacity, 0, 1)) return { ok: false, error: `${where}: opacidade inválida` };
    if (l.name !== undefined && (typeof l.name !== 'string' || l.name.length > 60)) return { ok: false, error: `${where}: nome inválido` };
    if (l.locked !== undefined && typeof l.locked !== 'boolean') return { ok: false, error: `${where}: trava inválida` };
    if (l.type === 'image') {
      if (typeof l.src !== 'string' || !SRC.test(l.src) || l.src.includes('..')) return { ok: false, error: `${where}: imagem inválida` };
      const cr = l.crop as Record<string, unknown> | undefined;
      if (cr !== undefined && (!cr || !num(cr.x, 0, 1) || !num(cr.y, 0, 1) || !num(cr.zoom, 1, 5))) return { ok: false, error: `${where}: enquadramento inválido` };
      if (l.radius !== undefined && !num(l.radius, 0, 2000)) return { ok: false, error: `${where}: arredondamento inválido` };
    } else if (l.type === 'text') {
      if (typeof l.text !== 'string' || l.text.length > 500) return { ok: false, error: `${where}: texto inválido (máximo 500 caracteres)` };
      if (l.font !== 'Inter' && l.font !== 'Nunito') return { ok: false, error: `${where}: fonte não permitida` };
      if (!FONT_WEIGHTS[l.font].includes(l.weight as number)) return { ok: false, error: `${where}: peso de fonte indisponível` };
      if (!num(l.size, 8, 400) || !num(l.lineHeight, 0.8, 3)) return { ok: false, error: `${where}: tamanho ou entrelinha inválido` };
      if (typeof l.color !== 'string' || !COLOR.test(l.color)) return { ok: false, error: `${where}: cor inválida` };
      if (!['left', 'center', 'right'].includes(l.align as string)) return { ok: false, error: `${where}: alinhamento inválido` };
      if (l.uppercase !== undefined && typeof l.uppercase !== 'boolean') return { ok: false, error: `${where}: caixa alta inválida` };
    } else if (l.type === 'shape') {
      if (l.shape !== 'rect' && l.shape !== 'ellipse') return { ok: false, error: `${where}: forma inválida` };
      if (typeof l.fill !== 'string' || !COLOR.test(l.fill)) return { ok: false, error: `${where}: cor inválida` };
      if (l.radius !== undefined && !num(l.radius, 0, 2000)) return { ok: false, error: `${where}: arredondamento inválido` };
    } else if (l.type === 'logo') {
      if (typeof l.logo !== 'string' || !ID.test(l.logo)) return { ok: false, error: `${where}: logotipo inválido` };
    } else {
      return { ok: false, error: `${where}: tipo de camada desconhecido` };
    }
  }
  return { ok: true, value: raw as Composition };
}

// ------------------------------------------------------------------ texto
const INDEX = new Map<string, number>([...CHARS].map((ch, i) => [ch, i]));
const FALLBACK = INDEX.get('n') ?? 0;

export function textWidth(text: string, font: FontFamily, weight: number, size: number): number {
  const m = METRICS[`${font}:${weight}`] ?? METRICS[`${font}:400`]!;
  let units = 0;
  for (const ch of text) units += m.w[INDEX.get(ch) ?? FALLBACK] ?? 0;
  return (units * size) / m.upm;
}

/** Quebra o texto em linhas que cabem na largura da camada (palavras inteiras; palavra longa quebra por caractere). */
export function wrapText(l: Pick<TextLayer, 'text' | 'font' | 'weight' | 'size' | 'w' | 'uppercase'>): string[] {
  const raw = l.uppercase ? l.text.toLocaleUpperCase('pt-BR') : l.text;
  const fits = (s: string) => textWidth(s, l.font, l.weight, l.size) <= l.w + 0.5;
  const lines: string[] = [];
  for (const para of raw.split('\n')) {
    const words = para.split(/ +/).filter((w) => w.length > 0);
    if (words.length === 0) { lines.push(''); continue; }
    let cur = '';
    for (const word of words) {
      const next = cur ? `${cur} ${word}` : word;
      if (fits(next)) { cur = next; continue; }
      if (cur) lines.push(cur);
      if (fits(word)) { cur = word; continue; }
      let piece = '';
      for (const ch of word) {
        if (fits(piece + ch) || piece === '') piece += ch;
        else { lines.push(piece); piece = ch; }
      }
      cur = piece;
    }
    lines.push(cur);
  }
  return lines;
}

// ------------------------------------------------------------------ SVG
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const n = (v: number) => (Math.round(v * 100) / 100).toString();

function wrapGroup(l: Layer, inner: string): string {
  const attrs: string[] = [];
  if (l.rotation) attrs.push(`transform="rotate(${n(l.rotation)} ${n(l.x + l.w / 2)} ${n(l.y + l.h / 2)})"`);
  if (l.opacity !== undefined && l.opacity < 1) attrs.push(`opacity="${n(l.opacity)}"`);
  return `<g data-layer="${esc(l.id)}"${attrs.length ? ' ' + attrs.join(' ') : ''}>${inner}</g>`;
}

// Reamostragem no render do servidor: o bicúbico (padrão do resvg) custa ~3× mais que o vizinho mais próximo e, numa Edge
// Function com 2 s de CPU, não cabe com várias imagens grandes. Ampliações e reduções leves (escala ≥ 0,6) usam o modo
// rápido, visualmente equivalente nesse intervalo; reduções fortes mantêm o bicúbico (e desenham poucos pixels).
export const FAST_SCALE_MIN = 0.6;
const fastAttr = (fast: boolean | undefined, scale: number) => (fast && scale >= FAST_SCALE_MIN ? ' image-rendering="optimizeSpeed"' : '');

/** Geometria do desenho de uma imagem em camada (cobrir a caixa, com zoom e enquadramento). */
export function imageDraw(l: Pick<ImageLayer, 'x' | 'y' | 'w' | 'h' | 'crop'>, r: { width: number; height: number }) {
  const zoom = l.crop?.zoom ?? 1;
  const scale = Math.max(l.w / r.width, l.h / r.height) * zoom;
  const dw = r.width * scale, dh = r.height * scale;
  return { scale, dw, dh, dx: l.x + (l.w - dw) * (l.crop?.x ?? 0.5), dy: l.y + (l.h - dh) * (l.crop?.y ?? 0.5) };
}

function imageSvg(l: ImageLayer, r: Resolved, uid: string, fast?: boolean): string {
  const clip = `${uid}-c-${l.id}`;
  const box = `<rect x="${n(l.x)}" y="${n(l.y)}" width="${n(l.w)}" height="${n(l.h)}"${l.radius ? ` rx="${n(l.radius)}"` : ''}/>`;
  if (!r) return `<g>${box.replace('/>', ' fill="#D9D2CC"/>')}</g>`;
  const { scale, dw, dh, dx, dy } = imageDraw(l, r);
  return `<clipPath id="${clip}">${box}</clipPath><g clip-path="url(#${clip})"><image href="${esc(r.href)}" x="${n(dx)}" y="${n(dy)}" width="${n(dw)}" height="${n(dh)}" preserveAspectRatio="none"${fastAttr(fast, scale)}/></g>`;
}

function logoSvg(l: LogoLayer, r: Resolved, fast?: boolean): string {
  if (!r) return `<rect x="${n(l.x)}" y="${n(l.y)}" width="${n(l.w)}" height="${n(l.h)}" fill="none" stroke="#D9D2CC" stroke-width="4"/>`;
  const s = Math.min(l.w / r.width, l.h / r.height);
  const dw = r.width * s, dh = r.height * s;
  return `<image href="${esc(r.href)}" x="${n(l.x + (l.w - dw) / 2)}" y="${n(l.y + (l.h - dh) / 2)}" width="${n(dw)}" height="${n(dh)}" preserveAspectRatio="none"${fastAttr(fast, s)}/>`;
}

export function textSvg(l: TextLayer): string {
  const lines = wrapText(l);
  const lh = l.size * l.lineHeight;
  const anchor = l.align === 'center' ? 'middle' : l.align === 'right' ? 'end' : 'start';
  const x = l.align === 'center' ? l.x + l.w / 2 : l.align === 'right' ? l.x + l.w : l.x;
  const spans = lines.map((line, i) => `<tspan x="${n(x)}" y="${n(l.y + i * lh + (lh - l.size) / 2 + l.size * 0.8)}">${esc(line)}</tspan>`).join('');
  return `<text font-family="Studio ${l.font}" font-weight="${l.weight}" font-size="${n(l.size)}" fill="${l.color}" text-anchor="${anchor}" xml:space="preserve">${spans}</text>`;
}

export function layerRef(l: Layer): string | null {
  return l.type === 'image' ? l.src : l.type === 'logo' ? `logo:${l.logo}` : null;
}

/** SVG completo da composição. `watermark` aplica a marca RASCUNHO (prévia de criação não aprovada). */
export function toSvg(c: Composition, resolve: Resolver, opts: { watermark?: boolean; uid?: string; fast?: boolean } = {}): string {
  const uid = opts.uid ?? 's';
  const body = c.layers.map((l) => {
    const inner = l.type === 'image' ? imageSvg(l, resolve(l.src), uid, opts.fast)
      : l.type === 'logo' ? logoSvg(l, resolve(`logo:${l.logo}`), opts.fast)
      : l.type === 'text' ? textSvg(l)
      : l.shape === 'ellipse'
        ? `<ellipse cx="${n(l.x + l.w / 2)}" cy="${n(l.y + l.h / 2)}" rx="${n(l.w / 2)}" ry="${n(l.h / 2)}" fill="${l.fill}"/>`
        : `<rect x="${n(l.x)}" y="${n(l.y)}" width="${n(l.w)}" height="${n(l.h)}"${l.radius ? ` rx="${n(l.radius)}"` : ''} fill="${l.fill}"/>`;
    return wrapGroup(l, inner);
  }).join('');
  let wm = '';
  if (opts.watermark) {
    const step = Math.round(Math.max(c.width, c.height) / 4);
    const rows: string[] = [];
    for (let y = -c.height; y < c.height * 2; y += step) {
      for (let x = -c.width; x < c.width * 2; x += step * 2) {
        rows.push(`<tspan x="${x}" y="${y}">RASCUNHO</tspan>`);
      }
    }
    wm = `<g transform="rotate(-30 ${c.width / 2} ${c.height / 2})"><text font-family="Studio Nunito" font-weight="900" font-size="${Math.round(step / 3)}" fill="#FFFFFF" fill-opacity="0.38" stroke="#211B19" stroke-opacity="0.25" stroke-width="2">${rows.join('')}</text></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="0 0 ${c.width} ${c.height}" font-kerning="none">`
    + `<rect width="${c.width}" height="${c.height}" fill="${c.background}"/>${body}${wm}</svg>`;
}

// ------------------------------------------------------------------ carga do render no servidor
// Estimativa do trabalho de CPU do render (resvg-wasm na Edge Function, limite de 2 s por requisição), em "ms locais"
// calibrados (ADR-0009, validação de 11/12/2026): decodificar a imagem de origem + desenhá-la no tamanho final
// (o resvg reamostra a imagem inteira no tamanho desenhado, mesmo a parte recortada ou fora da tela).
// O limite deixa margem para a inicialização (wasm e fontes) e a codificação do arquivo; a nuvem é ~2,2× mais lenta.
export const RENDER_LIMIT = 420;
// Modo rápido: custo pela área visível (recortada pela caixa e pela tela) + um resíduo pelo tamanho desenhado.
// Bicúbico: a imagem inteira é reamostrada no tamanho desenhado, visível ou não.
const COST = { decodePerMp: 45, fastVisiblePerMp: 90, fastDrawnPerMp: 30, qualityPerMp: 330 };
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

export type RenderLoad = { cost: number; ratio: number; ok: boolean; images: number; heaviest: { id: string; name?: string; cost: number } | null };

/** Carga do render da composição na escala de saída (`outWidth`, padrão: largura da peça). Imagens sem resolução contam 0. */
export function renderLoad(c: Composition, resolve: Resolver, outWidth = c.width): RenderLoad {
  const k = Math.min(1, outWidth / c.width);
  let cost = 0, images = 0;
  let heaviest: RenderLoad['heaviest'] = null;
  for (const l of c.layers) {
    if (l.type !== 'image' && l.type !== 'logo') continue;
    const r = resolve(l.type === 'image' ? l.src : `logo:${l.logo}`);
    if (!r) continue;
    images++;
    let scale: number, dw: number, dh: number, dx: number, dy: number;
    if (l.type === 'image') ({ scale, dw, dh, dx, dy } = imageDraw(l, r));
    else { scale = Math.min(l.w / r.width, l.h / r.height); dw = r.width * scale; dh = r.height * scale; dx = l.x + (l.w - dw) / 2; dy = l.y + (l.h - dh) / 2; }
    const drawnMp = (dw * k) * (dh * k) / 1e6;
    const visW = overlap(dx, dx + dw, Math.max(l.x, 0), Math.min(l.x + l.w, c.width));
    const visH = overlap(dy, dy + dh, Math.max(l.y, 0), Math.min(l.y + l.h, c.height));
    const visibleMp = (visW * k) * (visH * k) / 1e6;
    const draw = scale >= FAST_SCALE_MIN ? COST.fastVisiblePerMp * visibleMp + COST.fastDrawnPerMp * drawnMp : COST.qualityPerMp * drawnMp;
    const one = COST.decodePerMp * (r.width * r.height) / 1e6 + draw;
    cost += one;
    if (!heaviest || one > heaviest.cost) heaviest = { id: l.id, name: l.name, cost: Math.round(one) };
  }
  cost = Math.round(cost);
  return { cost, ratio: cost / RENDER_LIMIT, ok: cost <= RENDER_LIMIT, images, heaviest };
}

export const RENDER_LIMIT_MESSAGE = 'A peça tem imagens demais (ou grandes demais) para gerar o arquivo. Remova camadas de imagem escondidas ou desnecessárias, ou reduza o zoom das fotos.';

// ------------------------------------------------------------------ conformidade com template (espelha authz.studio_conforms)
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object), kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
const omit = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

export function allowedKeys(l: Layer, spec: EditableSpec | undefined): string[] {
  if (!spec) return [];
  if (l.type === 'text') return ['text'];
  if (l.type === 'image' && spec.replace) return ['src', 'crop'];
  return [];
}

/** Motivo da não conformidade (null = conforme). Inclui o limite de linhas após a quebra automática. */
export function conformance(tpl: Composition, editable: Editable, c: Composition): string | null {
  if (!sameJson(omit(tpl, ['layers']), omit(c, ['layers']))) return 'Formato ou fundo diferente do template';
  if (tpl.layers.length !== c.layers.length) return 'Camadas adicionadas ou removidas';
  for (let i = 0; i < tpl.layers.length; i++) {
    const t = tpl.layers[i]!, p = c.layers[i]!;
    const spec = editable[t.id];
    const keys = allowedKeys(t, spec);
    if (!sameJson(omit(t, keys), omit(p, keys))) return `Camada "${t.name ?? t.id}" alterada fora dos campos liberados`;
    if (t.type === 'text' && p.type === 'text' && spec) {
      if (!p.text.trim()) return `Preencha "${spec.label ?? t.name ?? t.id}"`;
      if (p.text.length > (spec.maxChars ?? 200)) return `"${spec.label ?? t.name ?? t.id}" passa de ${spec.maxChars ?? 200} caracteres`;
      if (wrapText(p).length > (spec.maxLines ?? 3)) return `"${spec.label ?? t.name ?? t.id}" passa de ${spec.maxLines ?? 3} linha(s)`;
    }
  }
  return null;
}

export function blankComposition(width: number, height: number, background = '#FFFFFF'): Composition {
  return { v: 1, width, height, background, layers: [] };
}

// ------------------------------------------------------------------ separação em camadas (IA)
/**
 * Camada devolvida pela separação. `width`/`height`: tamanho do arquivo gravado. Quando a área transparente foi
 * recortada no servidor, `x`/`y` dão a posição do recorte dentro da camada de tela cheia `full_width`×`full_height`.
 */
export type LayerOut = { ref: string; width: number; height: number; index: number; x?: number; y?: number; full_width?: number; full_height?: number };

/**
 * Troca a camada de imagem `layerId` pelas camadas separadas, na mesma posição, tamanho, recorte e rotação
 * (as camadas da IA são de tela cheia e registradas: empilhadas, reproduzem a imagem original).
 * Camada 0 = fundo; as demais seguem de trás para a frente. `names` nomeia os elementos na ordem informada.
 */
// Posição de um recorte (`o.x`, `o.y`, `o.width`×`o.height` dentro da camada cheia) na caixa da camada original:
// mesma escala e mesmo deslocamento do desenho da camada cheia; a nova caixa é a parte visível (interseção com a caixa
// original), com zoom/enquadramento que reproduzem o recorte. Rotação: o centro da nova caixa gira em torno do centro
// da original, e a camada mantém o mesmo ângulo. Sem recorte (ou recorte invisível), mantém a caixa original.
function placeLayer(base: ImageLayer, o: LayerOut): ImageLayer {
  if (o.x === undefined || o.y === undefined || !o.full_width || !o.full_height) return base;
  const d = imageDraw(base, { width: o.full_width, height: o.full_height });
  const px = d.dx + o.x * d.scale, py = d.dy + o.y * d.scale, pw = o.width * d.scale, ph = o.height * d.scale;
  const vx = Math.max(px, base.x), vy = Math.max(py, base.y);
  const vw = Math.min(px + pw, base.x + base.w) - vx, vh = Math.min(py + ph, base.y + base.h) - vy;
  if (vw < 1 || vh < 1) return base;
  const zoom = d.scale / Math.max(vw / o.width, vh / o.height);
  let box: Pick<ImageLayer, 'x' | 'y' | 'w' | 'h' | 'crop'>;
  if (zoom > 5) {
    box = { x: px, y: py, w: pw, h: ph, crop: undefined }; // recorte muito maior que a parte visível: caixa = recorte inteiro
  } else {
    const ddw = o.width * d.scale, ddh = o.height * d.scale;
    const cx = ddw - vw > 0.01 ? (vx - px) / (ddw - vw) : 0.5, cy = ddh - vh > 0.01 ? (vy - py) / (ddh - vh) : 0.5;
    const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
    box = { x: vx, y: vy, w: vw, h: vh, crop: zoom > 1.0001 || cx !== 0.5 || cy !== 0.5 ? { x: r4(Math.min(1, Math.max(0, cx))), y: r4(Math.min(1, Math.max(0, cy))), zoom: r4(Math.max(1, zoom)) } : undefined };
  }
  if (base.rotation) {
    const a = (base.rotation * Math.PI) / 180, c0x = base.x + base.w / 2, c0y = base.y + base.h / 2;
    const c1x = box.x + box.w / 2 - c0x, c1y = box.y + box.h / 2 - c0y;
    box.x = c0x + c1x * Math.cos(a) - c1y * Math.sin(a) - box.w / 2;
    box.y = c0y + c1x * Math.sin(a) + c1y * Math.cos(a) - box.h / 2;
  }
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const same = Math.abs(box.w - base.w) < 0.5 && Math.abs(box.h - base.h) < 0.5;
  return { ...base, x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h), crop: box.crop, radius: same ? base.radius : undefined };
}

export function explodeImageLayer(comp: Composition, layerId: string, layers: LayerOut[], names: string[] = []): Composition {
  const idx = comp.layers.findIndex((l) => l.id === layerId);
  const base = comp.layers[idx];
  if (!base || base.type !== 'image' || layers.length === 0) return comp;
  const rest = comp.layers.filter((l) => l.id !== layerId);
  const made: Layer[] = [];
  layers.forEach((o, i) => {
    let n = 1;
    while ([...rest, ...made].some((l) => l.id === `cam${n}`)) n++;
    const id = `cam${n}`;
    const name = i === 0 ? 'Fundo (IA)' : `${names[i - 1]?.trim() || `Elemento ${i}`} (IA)`;
    made.push({ ...placeLayer(base, o), id, name: name.slice(0, 60), src: o.ref, locked: undefined });
  });
  return { ...comp, layers: [...rest.slice(0, idx), ...made, ...rest.slice(idx)] };
}

