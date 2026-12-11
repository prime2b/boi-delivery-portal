// Utilitários de bytes de imagem SEM dependências pesadas (o wasm e as fontes do render ficam fora): usados pelas
// funções que só leem, medem ou transportam imagens, para não carregar megabytes de vendor em memória à toa.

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

/** base64 → bytes sem arrays intermediários (Uint8Array.from(atob(s), fn) cria um array JS do tamanho da imagem). */
export function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
