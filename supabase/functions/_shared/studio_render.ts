// Rasterização no servidor (Deno): SVG do módulo compartilhado → PNG (resvg-wasm) → JPG opcional (jpeg-js).
// Fontes e wasm vêm vendorizados em gzip+base64 (scripts/studio-vendor.py) para não depender de rede nem de npm.
import { initWasm, Resvg } from './vendor/resvg.js';
import { RESVG_WASM_GZ_B64 } from './vendor/resvg_wasm.ts';
import { FONTS_GZ_B64 } from './vendor/fonts.ts';
import { encode as encodeJpeg } from './vendor/jpeg_encoder.js';
import { type Composition, toSvg, type Resolver } from './studio/compose.ts';

async function gunzipB64(b64: string): Promise<Uint8Array> {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

let ready: Promise<Uint8Array[]> | null = null;
function init(): Promise<Uint8Array[]> {
  ready ??= (async () => {
    await initWasm(await gunzipB64(RESVG_WASM_GZ_B64));
    return await Promise.all(Object.values(FONTS_GZ_B64).map(gunzipB64));
  })();
  return ready;
}

export type Rendered = { bytes: Uint8Array; mime: 'image/png' | 'image/jpeg'; width: number; height: number; ms: number };

export async function render(c: Composition, resolve: Resolver, format: 'png' | 'jpg', opts: { watermark?: boolean; maxWidth?: number } = {}): Promise<Rendered> {
  const fonts = await init();
  const t0 = Date.now();
  const svg = toSvg(c, resolve, { watermark: opts.watermark });
  const r = new Resvg(svg, {
    font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: 'Studio Inter' },
    fitTo: opts.maxWidth && opts.maxWidth < c.width ? { mode: 'width', value: opts.maxWidth } : { mode: 'original' },
    imageRendering: 0, shapeRendering: 2, textRendering: 1,
  });
  const img = r.render();
  const width = img.width, height = img.height;
  let bytes: Uint8Array;
  if (format === 'jpg') {
    bytes = encodeJpeg({ data: img.pixels, width, height }, 90).data as Uint8Array;
  } else {
    bytes = img.asPng();
  }
  img.free?.(); r.free?.();
  return { bytes, mime: format === 'jpg' ? 'image/jpeg' : 'image/png', width, height, ms: Date.now() - t0 };
}

/** Dimensões de PNG/JPEG/WebP a partir dos bytes (para enquadrar imagens sem decodificá-las). */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  if (b[0] === 0x89 && b[1] === 0x50) return { width: (b[16]! << 24 | b[17]! << 16 | b[18]! << 8 | b[19]!) >>> 0, height: (b[20]! << 24 | b[21]! << 16 | b[22]! << 8 | b[23]!) >>> 0 };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1]!;
      const len = (b[i + 2]! << 8) | b[i + 3]!;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! };
      i += 2 + len;
    }
    return null;
  }
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) {
    const tag = String.fromCharCode(b[12]!, b[13]!, b[14]!, b[15]!);
    if (tag === 'VP8X') return { width: 1 + (b[24]! | b[25]! << 8 | b[26]! << 16), height: 1 + (b[27]! | b[28]! << 8 | b[29]! << 16) };
    if (tag === 'VP8 ') return { width: (b[26]! | b[27]! << 8) & 0x3fff, height: (b[28]! | b[29]! << 8) & 0x3fff };
    if (tag === 'VP8L') { const v = b[21]! | b[22]! << 8 | b[23]! << 16 | b[24]! << 24; return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
  }
  return null;
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
