// Rasterização no servidor (Deno): SVG do módulo compartilhado → PNG (resvg-wasm) → JPG opcional (jpeg-js).
// Fontes e wasm vêm vendorizados em gzip+base64 (scripts/studio-vendor.py) para não depender de rede nem de npm.
import { initWasm, Resvg } from './vendor/resvg.js';
import { RESVG_WASM_GZ_B64 } from './vendor/resvg_wasm.ts';
import { FONTS_GZ_B64 } from './vendor/fonts.ts';
import { encode as encodeJpeg } from './vendor/jpeg_encoder.js';
import { type Composition, toSvg, type Resolver } from './studio/compose.ts';
import { fromBase64 } from './image_bytes.ts';

async function gunzipB64(b64: string): Promise<Uint8Array> {
  const bin = fromBase64(b64);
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

export { fromBase64, imageSize, toBase64 } from './image_bytes.ts';
