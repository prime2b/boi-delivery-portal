// PNG mínimo para o servidor (sem dependências): lê PNG de 8 bits RGB/RGBA sem entrelaçamento, recorta e regrava.
// Usado para tirar a área transparente das camadas da separação com IA: camadas menores pesam menos no render da
// exportação (o resvg reamostra a imagem inteira, inclusive os pixels transparentes). Inflate/deflate são nativos
// (Compression Streams); o trabalho em JS é só desfazer os filtros das linhas. Formato não suportado → null.

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(b: Uint8Array, start: number, end: number): number {
  let c = -1;
  for (let i = start; i < end; i++) c = CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

async function pipe(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}

export type Pixels = { width: number; height: number; channels: 3 | 4; data: Uint8Array };

/** Decodifica PNG 8 bits RGB (tipo 2) ou RGBA (tipo 6), sem entrelaçamento. Outros formatos: null. */
export async function decodePng(b: Uint8Array): Promise<Pixels | null> {
  if (b.length < 33 || SIG.some((v, i) => b[i] !== v)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let pos = 8, width = 0, height = 0, channels: 3 | 4 = 4;
  const idat: Uint8Array[] = [];
  while (pos + 8 <= b.length) {
    const len = dv.getUint32(pos), type = String.fromCharCode(b[pos + 4]!, b[pos + 5]!, b[pos + 6]!, b[pos + 7]!);
    const body = b.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = dv.getUint32(pos + 8); height = dv.getUint32(pos + 12);
      const depth = body[8], color = body[9], interlace = body[12];
      if (depth !== 8 || (color !== 2 && color !== 6) || interlace !== 0) return null;
      channels = color === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (!width || !height || idat.length === 0) return null;
  const all = new Uint8Array(idat.reduce((s, x) => s + x.length, 0));
  let o = 0;
  for (const x of idat) { all.set(x, o); o += x.length; }
  const raw = await pipe(all, new DecompressionStream('deflate'));
  const stride = width * channels;
  if (raw.length < (stride + 1) * height) return null;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]!, src = y * (stride + 1) + 1, dst = y * stride, prev = dst - stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[src + x]!;
      const a = x >= channels ? out[dst + x - channels]! : 0;
      const up = y > 0 ? out[prev + x]! : 0;
      let p: number;
      if (f === 0) p = v;
      else if (f === 1) p = v + a;
      else if (f === 2) p = v + up;
      else if (f === 3) p = v + ((a + up) >> 1);
      else if (f === 4) {
        const c = y > 0 && x >= channels ? out[prev + x - channels]! : 0;
        const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
        p = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
      } else return null;
      out[dst + x] = p & 0xff;
    }
  }
  return { width, height, channels, data: out };
}

/** Menor retângulo com alfa acima de `threshold` (RGBA). Imagem toda transparente: null. RGB: imagem inteira. */
export function alphaBounds(p: Pixels, threshold = 2): { x: number; y: number; w: number; h: number } | null {
  if (p.channels === 3) return { x: 0, y: 0, w: p.width, h: p.height };
  let x0 = p.width, y0 = p.height, x1 = -1, y1 = -1;
  for (let y = 0; y < p.height; y++) {
    const row = y * p.width * 4;
    for (let x = 0; x < p.width; x++) {
      if (p.data[row + x * 4 + 3]! > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Codifica o retângulo dado como PNG 8 bits (mesmo número de canais), filtro "Up" e deflate nativo. */
export async function encodePngRect(p: Pixels, r: { x: number; y: number; w: number; h: number }): Promise<Uint8Array> {
  const stride = r.w * p.channels;
  const raw = new Uint8Array((stride + 1) * r.h);
  for (let y = 0; y < r.h; y++) {
    const src = ((r.y + y) * p.width + r.x) * p.channels, dst = y * (stride + 1);
    raw[dst] = y === 0 ? 0 : 2;
    if (y === 0) raw.set(p.data.subarray(src, src + stride), dst + 1);
    else {
      const prev = src - p.width * p.channels;
      for (let x = 0; x < stride; x++) raw[dst + 1 + x] = (p.data[src + x]! - p.data[prev + x]!) & 0xff;
    }
  }
  const z = await pipe(raw, new CompressionStream('deflate'));
  const chunk = (type: string, body: Uint8Array) => {
    const c = new Uint8Array(12 + body.length);
    const dv = new DataView(c.buffer);
    dv.setUint32(0, body.length);
    for (let i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i);
    c.set(body, 8);
    dv.setUint32(8 + body.length, crc32(c, 4, 8 + body.length));
    return c;
  };
  const ihdr = new Uint8Array(13);
  const hv = new DataView(ihdr.buffer);
  hv.setUint32(0, r.w); hv.setUint32(4, r.h); ihdr[8] = 8; ihdr[9] = p.channels === 4 ? 6 : 2;
  const parts = [new Uint8Array(SIG), chunk('IHDR', ihdr), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, x) => s + x.length, 0));
  let o = 0;
  for (const x of parts) { out.set(x, o); o += x.length; }
  return out;
}

/**
 * Recorta a área transparente de uma camada RGBA (com folga de `pad` px). Devolve null quando não compensa
 * (formato não suportado, camada vazia ou recorte acima de `maxKeep` da área).
 */
export async function trimTransparent(png: Uint8Array, pad = 2, maxKeep = 0.95): Promise<{ bytes: Uint8Array; x: number; y: number; width: number; height: number } | null> {
  const p = await decodePng(png);
  if (!p || p.channels !== 4) return null;
  const b = alphaBounds(p);
  if (!b) return null;
  const x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad);
  const w = Math.min(p.width, b.x + b.w + pad) - x, h = Math.min(p.height, b.y + b.h + pad) - y;
  if (w * h > maxKeep * p.width * p.height) return null;
  return { bytes: await encodePngRect(p, { x, y, w, h }), x, y, width: w, height: h };
}
