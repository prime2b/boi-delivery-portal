#!/usr/bin/env python3
"""Gera os arquivos compartilhados do Marketing Studio (ADR-0009). Rodar após `npm ci`:

    python3 scripts/studio-vendor.py      # requer: pip install fonttools brotli

Saídas (versionadas no git; não editar à mão):
  supabase/functions/_shared/studio/metrics.ts   larguras de avanço por caractere (quebra de linha idêntica no navegador e no servidor)
  supabase/functions/_shared/vendor/fonts.ts     TTF (gzip+base64) Inter/Nunito estáticas, família "Studio Inter"/"Studio Nunito"
  supabase/functions/_shared/vendor/resvg_wasm.ts  @resvg/resvg-wasm 2.6.2 (MPL-2.0) em gzip+base64
  supabase/functions/_shared/vendor/resvg.js     glue ESM do resvg-wasm (MPL-2.0)
  supabase/functions/_shared/vendor/jpeg_encoder.js  encoder do jpeg-js 0.4.4 (BSD-3-Clause), convertido para ESM
  src/features/studio/fonts/*.ttf               as mesmas fontes, servidas ao editor (mesma métrica)
Fontes: Inter e Nunito, SIL Open Font License 1.1 (via @fontsource).
"""
import base64, gzip, io, json, os, re
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NM = os.path.join(ROOT, 'node_modules')
SHARED = os.path.join(ROOT, 'supabase/functions/_shared')
VENDOR = os.path.join(SHARED, 'vendor')
WEB_FONTS = os.path.join(ROOT, 'src/features/studio/fonts')
os.makedirs(VENDOR, exist_ok=True); os.makedirs(os.path.join(SHARED, 'studio'), exist_ok=True); os.makedirs(WEB_FONTS, exist_ok=True)

STYLES = {400: 'Regular', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black'}
FONTS = {'Inter': (400, 600, 700, 800), 'Nunito': (400, 700, 800, 900)}
# Latim básico + Latin-1 + pontuação tipográfica usada em peças (pt-BR).
CHARS = ''.join(chr(c) for c in range(32, 127)) + ''.join(chr(c) for c in range(160, 256)) + '–—‘’“”•…€™'

def b64gz(data: bytes) -> str:
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode='wb', mtime=0, compresslevel=9) as g: g.write(data)
    return base64.b64encode(buf.getvalue()).decode()

metrics, font_mod = {}, []
for fam, weights in FONTS.items():
    for w in weights:
        f = TTFont(os.path.join(NM, f'@fontsource/{fam.lower()}/files/{fam.lower()}-latin-{w}-normal.woff2'))
        f.flavor = None
        name, style, family = f['name'], STYLES[w], f'Studio {fam}'
        for rec in list(name.names):
            if rec.nameID in (1, 2, 4, 6, 16, 17): name.removeNames(nameID=rec.nameID)
        name.setName(family, 1, 3, 1, 0x409); name.setName('Regular', 2, 3, 1, 0x409)
        name.setName(f'{family} {style}', 4, 3, 1, 0x409); name.setName(f'Studio{fam}-{style}', 6, 3, 1, 0x409)
        name.setName(family, 16, 3, 1, 0x409); name.setName(style, 17, 3, 1, 0x409)
        f['OS/2'].usWeightClass = w
        out = io.BytesIO(); f.save(out); ttf = out.getvalue()
        with open(os.path.join(WEB_FONTS, f'{fam.lower()}-{w}.ttf'), 'wb') as fh: fh.write(ttf)
        cmap, hmtx, upm = f.getBestCmap(), f['hmtx'].metrics, f['head'].unitsPerEm
        fallback = hmtx[cmap[ord('n')]][0]
        widths = [hmtx[cmap[ord(c)]][0] if ord(c) in cmap else fallback for c in CHARS]
        metrics[f'{fam}:{w}'] = {'upm': upm, 'w': widths}
        font_mod.append(f"  '{fam}:{w}': '{b64gz(ttf)}',")

with open(os.path.join(SHARED, 'studio/metrics.ts'), 'w') as fh:
    fh.write('// GERADO por scripts/studio-vendor.py — não editar. Larguras de avanço (unidades da fonte) por caractere.\n')
    fh.write(f'export const CHARS = {json.dumps(CHARS, ensure_ascii=False)};\n')
    fh.write('export const METRICS: Record<string, { upm: number; w: number[] }> = ')
    fh.write(json.dumps(metrics, separators=(',', ':')) + ';\n')

with open(os.path.join(VENDOR, 'fonts.ts'), 'w') as fh:
    fh.write('// GERADO por scripts/studio-vendor.py — Inter e Nunito (SIL OFL 1.1), TTF gzip+base64, família "Studio <nome>".\n')
    fh.write('export const FONTS_GZ_B64: Record<string, string> = {\n' + '\n'.join(font_mod) + '\n};\n')

wasm = open(os.path.join(NM, '@resvg/resvg-wasm/index_bg.wasm'), 'rb').read()
with open(os.path.join(VENDOR, 'resvg_wasm.ts'), 'w') as fh:
    fh.write('// GERADO por scripts/studio-vendor.py — @resvg/resvg-wasm 2.6.2 (MPL-2.0, https://github.com/yisibl/resvg-js), wasm gzip+base64.\n')
    fh.write(f"export const RESVG_WASM_GZ_B64 = '{b64gz(wasm)}';\n")

glue = open(os.path.join(NM, '@resvg/resvg-wasm/index.mjs')).read()
with open(os.path.join(VENDOR, 'resvg.js'), 'w') as fh:
    fh.write('// @ts-nocheck\n// Vendorizado de @resvg/resvg-wasm 2.6.2 (index.mjs). Licença MPL-2.0: https://mozilla.org/MPL/2.0/ — código não modificado.\n')
    fh.write(glue)

enc = open(os.path.join(NM, 'jpeg-js/lib/encoder.js')).read()
enc = re.sub(r"if \(typeof module !== 'undefined'\) \{.*?\n\}\n", '', enc, flags=re.S)
lic = open(os.path.join(NM, 'jpeg-js/LICENSE')).read()
with open(os.path.join(VENDOR, 'jpeg_encoder.js'), 'w') as fh:
    fh.write('// @ts-nocheck\n/* Vendorizado de jpeg-js 0.4.4 (lib/encoder.js), convertido para ESM (apenas o bloco de export).\n' + lic + '*/\n')
    fh.write(enc + '\nexport { encode };\n')

print('ok', {k: len(v['w']) for k, v in metrics.items()}, 'wasm', len(wasm))
