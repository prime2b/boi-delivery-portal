// P5 · módulo puro de composição do Studio (compartilhado entre editor e exportação no servidor).
import { describe, expect, it } from 'vitest';
import {
  type Composition, conformance, type Editable, explodeImageLayer, FORMATS, type ImageLayer, imageDraw, layerRef, RENDER_LIMIT, renderLoad, toSvg,
  validateComposition, wrapText, textWidth,
} from '../../supabase/functions/_shared/studio/compose.ts';
import { decodePng, trimTransparent } from '../../supabase/functions/_shared/png.ts';
import { png, pngRGBA } from '../fixtures/png.mjs';

const tpl = (): Composition => ({
  v: 1, width: 1080, height: 1350, background: '#781215', layers: [
    { id: 'img', type: 'image', x: 0, y: 0, w: 1080, h: 900, src: 'brand:fotos/a.jpg', crop: { x: 0.5, y: 0.5, zoom: 1 } },
    { id: 't1', type: 'text', x: 60, y: 1000, w: 960, h: 200, text: 'Dezembro chegou', font: 'Nunito', weight: 800, size: 64, color: '#FFFFFF', align: 'center', lineHeight: 1.15 },
    { id: 'logo', type: 'logo', x: 800, y: 40, w: 220, h: 220, logo: 'principal', locked: true },
  ],
});
const editable: Editable = { t1: { maxChars: 40, maxLines: 2, label: 'Título' }, img: { replace: true } };
const withText = (text: string, extra: Record<string, unknown> = {}): Composition => {
  const c = tpl();
  c.layers[1] = { ...c.layers[1]!, text, ...extra } as Composition['layers'][number];
  return c;
};

describe('validação', () => {
  it('aceita a composição de referência e os três formatos oficiais', () => {
    expect(validateComposition(tpl()).ok).toBe(true);
    expect(FORMATS.map((f) => `${f.width}x${f.height}`)).toEqual(['1080x1080', '1080x1350', '1080x1920']);
  });
  it('recusa fonte fora do Brand Kit, peso indisponível, cor inválida e id repetido', () => {
    expect(validateComposition(withText('x', { font: 'Arial' })).ok).toBe(false);
    expect(validateComposition(withText('x', { weight: 300 })).ok).toBe(false);
    expect(validateComposition(withText('x', { color: 'red' })).ok).toBe(false);
    const c = tpl(); c.layers[2] = { ...c.layers[2]!, id: 't1' } as Composition['layers'][number];
    expect(validateComposition(c).ok).toBe(false);
  });
  it('só aceita imagens do Brand Kit ou ativos por id (sem URL externa nem caminho com ..)', () => {
    const c = tpl();
    for (const src of ['https://exemplo.com/a.png', 'brand:../segredo.png', 'asset:nao-e-uuid', 'data:image/png;base64,AAAA']) {
      c.layers[0] = { ...c.layers[0]!, src } as Composition['layers'][number];
      expect(validateComposition(c).ok, src).toBe(false);
    }
    c.layers[0] = { ...c.layers[0]!, src: `asset:${crypto.randomUUID()}` } as Composition['layers'][number];
    expect(validateComposition(c).ok).toBe(true);
  });
});

describe('texto', () => {
  it('mede larguras pelas métricas da fonte (negrito mais largo que regular)', () => {
    expect(textWidth('Picanha', 'Inter', 800, 64)).toBeGreaterThan(textWidth('Picanha', 'Inter', 400, 64));
  });
  it('quebra por palavra dentro da largura e respeita quebras manuais', () => {
    const l = (tpl().layers[1] as Extract<Composition['layers'][number], { type: 'text' }>);
    expect(wrapText({ ...l, text: 'Dezembro chegou' })).toEqual(['Dezembro chegou']);
    const lines = wrapText({ ...l, text: 'Picanha maturada fatiada na hora para o seu churrasco de domingo' });
    expect(lines.length).toBeGreaterThan(1);
    for (const ln of lines) expect(textWidth(ln, 'Nunito', 800, 64)).toBeLessThanOrEqual(960);
    expect(wrapText({ ...l, text: 'Linha 1\nLinha 2' })).toEqual(['Linha 1', 'Linha 2']);
  });
});

describe('conformidade com o template', () => {
  it('texto editável dentro dos limites e troca de imagem liberada continuam conformes', () => {
    expect(conformance(tpl(), editable, withText('Dezembro chegou em Campinas'))).toBeNull();
    const c = tpl();
    c.layers[0] = { ...c.layers[0]!, src: `asset:${crypto.randomUUID()}`, crop: { x: 0.3, y: 0.6, zoom: 1.4 } } as Composition['layers'][number];
    expect(conformance(tpl(), editable, c)).toBeNull();
  });
  it('bloqueia texto vazio, acima do limite de caracteres e acima do limite de linhas após a quebra', () => {
    expect(conformance(tpl(), editable, withText('  '))).toMatch(/Preencha/);
    expect(conformance(tpl(), editable, withText('x'.repeat(41)))).toMatch(/40 caracteres/);
    expect(conformance(tpl(), { t1: { maxChars: 200, maxLines: 1 } }, withText('Picanha maturada fatiada na hora para o churrasco'))).toMatch(/1 linha/);
  });
  it('bloqueia alteração fora dos campos liberados: fonte, posição, logotipo, fundo e camadas', () => {
    expect(conformance(tpl(), editable, withText('Dezembro', { size: 90 }))).toMatch(/fora dos campos liberados/);
    const moved = tpl(); moved.layers[2] = { ...moved.layers[2]!, x: 10 } as Composition['layers'][number];
    expect(conformance(tpl(), editable, moved)).toMatch(/fora dos campos liberados/);
    expect(conformance(tpl(), editable, { ...tpl(), background: '#000000' })).toMatch(/fundo/);
    expect(conformance(tpl(), editable, { ...tpl(), layers: tpl().layers.slice(0, 2) })).toMatch(/removidas/);
    // imagem sem permissão de troca
    const c = tpl(); c.layers[0] = { ...c.layers[0]!, src: `asset:${crypto.randomUUID()}` } as Composition['layers'][number];
    expect(conformance(tpl(), { t1: editable.t1! }, c)).toMatch(/fora dos campos liberados/);
  });
});

describe('SVG', () => {
  const resolve = (ref: string) => (ref.startsWith('logo:') || ref.startsWith('brand:') ? { href: 'data:image/png;base64,AAAA', width: 100, height: 50 } : null);
  it('escapa texto do usuário (sem injeção de marcação) e usa as famílias do Studio', () => {
    const svg = toSvg(withText('<script>alert(1)</script> & "x"'), resolve);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('font-family="Studio Nunito"');
  });
  it('marca d’água RASCUNHO só quando pedida; referências de imagem detectadas', () => {
    expect(toSvg(tpl(), resolve, { watermark: true })).toContain('RASCUNHO');
    expect(toSvg(tpl(), resolve)).not.toContain('RASCUNHO');
    expect(tpl().layers.map(layerRef)).toEqual(['brand:fotos/a.jpg', null, 'logo:principal']);
  });
});

describe('separação em camadas', () => {
  const out = [0, 1, 2].map((index) => ({ ref: `brand:camadas/g/${index}.png`, width: 1024, height: 853, index }));
  it('troca a imagem pelas camadas no mesmo lugar e ordem (fundo embaixo), mantendo as demais camadas', () => {
    const c = explodeImageLayer(tpl(), 'img', out, ['boi', 'moto']);
    expect(c.layers.map((l) => l.id)).toEqual(['cam1', 'cam2', 'cam3', 't1', 'logo']);
    expect(c.layers.slice(0, 3).map((l) => l.name)).toEqual(['Fundo (IA)', 'boi (IA)', 'moto (IA)']);
    for (const l of c.layers.slice(0, 3)) {
      expect(l).toMatchObject({ type: 'image', x: 0, y: 0, w: 1080, h: 900, crop: { x: 0.5, y: 0.5, zoom: 1 } });
    }
    expect(c.layers.slice(0, 3).map((l) => (l as { src: string }).src)).toEqual(out.map((o) => o.ref));
    expect(validateComposition(c).ok).toBe(true);
  });
  it('sem nomes usa "Elemento N"; camada inexistente ou que não é imagem não muda nada', () => {
    expect(explodeImageLayer(tpl(), 'img', out).layers[2]!.name).toBe('Elemento 2 (IA)');
    const base = tpl();
    expect(explodeImageLayer(base, 't1', out)).toBe(base);
    expect(explodeImageLayer(base, 'nada', out)).toBe(base);
  });
});

describe('separação em camadas: camadas recortadas', () => {
  // Camada cheia 1024×853 desenhada na caixa 1080×900 da imagem original (cobrir).
  const full = { full_width: 1024, full_height: 853 };
  const piece = (o: { x: number; y: number; width: number; height: number }) => ({ ref: 'brand:camadas/g/1.png', index: 1, ...full, ...o });
  const bg = { ref: 'brand:camadas/g/0.png', width: 1024, height: 853, index: 0 };
  const base = tpl().layers[0] as ImageLayer;
  const fullDraw = imageDraw(base, { width: 1024, height: 853 });

  it('recorte dentro da caixa: mesma escala e posição do desenho da camada cheia, sem enquadramento extra', () => {
    const o = piece({ x: 100, y: 200, width: 300, height: 100 });
    const c = explodeImageLayer(tpl(), 'img', [bg, o]);
    const l = c.layers[1] as ImageLayer;
    const d = imageDraw(l, { width: 300, height: 100 });
    expect(d.scale).toBeCloseTo(fullDraw.scale, 3);
    expect(d.dx).toBeCloseTo(fullDraw.dx + 100 * fullDraw.scale, 1);
    expect(d.dy).toBeCloseTo(fullDraw.dy + 200 * fullDraw.scale, 1);
    expect(l.crop).toBeUndefined();
    expect(c.layers[0]).toMatchObject({ x: 0, y: 0, w: 1080, h: 900 }); // fundo (sem recorte) fica na caixa original
    expect(validateComposition(c).ok).toBe(true);
  });
  it('recorte que passa da caixa original: nova caixa = parte visível, com zoom/enquadramento que mantêm o desenho', () => {
    const o = piece({ x: 950, y: 700, width: 74, height: 153 }); // encosta na borda direita e embaixo, e passa da caixa
    const l = explodeImageLayer(tpl(), 'img', [bg, o]).layers[1] as ImageLayer;
    expect(l.x + l.w).toBeLessThanOrEqual(1080.01);
    expect(l.y + l.h).toBeLessThanOrEqual(900.01);
    const d = imageDraw(l, { width: 74, height: 153 });
    expect(d.scale).toBeCloseTo(fullDraw.scale, 2);
    expect(d.dx).toBeCloseTo(fullDraw.dx + 950 * fullDraw.scale, 0);
    expect(d.dy).toBeCloseTo(fullDraw.dy + 700 * fullDraw.scale, 0);
  });
  it('imagem girada: o centro do recorte gira em torno do centro da original e o ângulo se mantém', () => {
    const rot = tpl();
    (rot.layers[0] as ImageLayer).rotation = 90;
    const o = piece({ x: 0, y: 0, width: 512, height: 426 }); // quarto superior esquerdo
    const l = explodeImageLayer(rot, 'img', [bg, o]).layers[1] as ImageLayer;
    expect(l.rotation).toBe(90);
    // Centro do quarto superior esquerdo (≈270, 225) girado 90° em torno de (540, 450) → (≈765, 180).
    expect(l.x + l.w / 2).toBeCloseTo(765, -1);
    expect(l.y + l.h / 2).toBeCloseTo(180, -1);
  });
});

describe('carga do render no servidor', () => {
  const big = (w: number, h: number) => (ref: string) => (ref.startsWith('logo:') ? { href: 'data:x', width: 400, height: 400 } : { href: 'data:x', width: w, height: h });
  it('uma foto cobrindo a peça cabe; várias fotos de tela cheia passam do limite e apontam a mais pesada', () => {
    const one = renderLoad(tpl(), big(1024, 853));
    expect(one.ok).toBe(true);
    expect(one.images).toBe(2);
    const c = tpl();
    for (let i = 0; i < 4; i++) c.layers.push({ id: `f${i}`, name: `Foto ${i}`, type: 'image', x: 0, y: 0, w: 1080, h: 1350, src: 'brand:fotos/a.jpg' });
    const heavy = renderLoad(c, big(1024, 853));
    expect(heavy.ok).toBe(false);
    expect(heavy.cost).toBeGreaterThan(RENDER_LIMIT);
    expect(heavy.heaviest?.name).toMatch(/^Foto/);
  });
  it('zoom aumenta a carga; imagens não carregadas não contam', () => {
    const z = tpl();
    (z.layers[0] as ImageLayer).crop = { x: 0.5, y: 0.5, zoom: 3 };
    expect(renderLoad(z, big(1024, 853)).cost).toBeGreaterThan(renderLoad(tpl(), big(1024, 853)).cost);
    expect(renderLoad(tpl(), () => null)).toMatchObject({ cost: 0, images: 0, ok: true });
  });
  it('modo rápido só no render do servidor e só sem redução forte', () => {
    const r = big(1024, 853);
    expect(toSvg(tpl(), r)).not.toContain('optimizeSpeed');
    expect(toSvg(tpl(), r, { fast: true })).toContain('image-rendering="optimizeSpeed"');
    const small = tpl();
    Object.assign(small.layers[0]!, { w: 100, h: 90 }); // escala ≈ 0,1 → mantém o bicúbico
    small.layers.pop();
    expect(toSvg(small, r, { fast: true })).not.toContain('optimizeSpeed');
  });
});

describe('PNG no servidor: recorte da área transparente', () => {
  it('recorta o elemento com 2 px de folga e preserva os pixels', async () => {
    const src = pngRGBA(200, 100, 1); // retângulo opaco em x 20–79, y 10–29
    const t = await trimTransparent(new Uint8Array(src));
    expect(t).toMatchObject({ x: 18, y: 8, width: 64, height: 24 });
    const a = (await decodePng(new Uint8Array(src)))!, b = (await decodePng(t!.bytes))!;
    for (const [x, y] of [[0, 0], [2, 2], [63, 23], [30, 10]] as const) {
      const ia = ((t!.y + y) * a.width + t!.x + x) * 4, ib = (y * b.width + x) * 4;
      expect([...b.data.subarray(ib, ib + 4)]).toEqual([...a.data.subarray(ia, ia + 4)]);
    }
  });
  it('não recorta imagem sem transparência (RGB) nem formato desconhecido', async () => {
    expect(await trimTransparent(new Uint8Array(png(120, 80)))).toBeNull();
    expect(await trimTransparent(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
