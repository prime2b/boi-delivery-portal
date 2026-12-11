// P5 · Marketing Studio via API real (Edge Functions studio-export e studio-generate) contra o stack LOCAL.
// O provedor de imagem é o FALSO de tests/fixtures/fake-gemini.mjs (somente testes; nenhuma chamada paga).
// Cobre: exportação de template conforme renderizada no servidor; quebra de conformidade → criação livre bloqueada
// até aprovação humana; prévia RASCUNHO; o autor não aprova a própria criação; aprovação só vale para o mesmo hash;
// acesso cruzado entre franquias; IA visual com liga/desliga, limite diário, falha do provedor sem ativo criado.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import type { SupabaseClient } from '@supabase/supabase-js';
import { png } from '../fixtures/png.mjs';
import { addMembership, admin, createUser, elevateToAal2, env, invoke, must, run, signIn } from './helpers';

let fake: ChildProcess;
let fa: string, fb: string;
let superC: SupabaseClient, titularA: SupabaseClient, titularB: SupabaseClient, equipeA: SupabaseClient;
let templateId: string, projectId: string, freeId: string, submittedVersion: string, assetA: string;

const comp = (text = 'Dezembro chegou') => ({
  v: 1, width: 1080, height: 1350, background: '#7A1416', layers: [
    { id: 'img', type: 'image', x: 0, y: 0, w: 1080, h: 900, src: `brand:fotos/${run}.png`, crop: { x: 0.5, y: 0.5, zoom: 1 } },
    { id: 't1', type: 'text', x: 60, y: 1000, w: 960, h: 200, text, font: 'Nunito', weight: 800, size: 64, color: '#FFFFFF', align: 'center', lineHeight: 1.15 },
    { id: 'logo', type: 'logo', x: 800, y: 40, w: 220, h: 220, logo: 'principal', locked: true },
  ],
});
const settings = (patch: Record<string, unknown>) => must(admin.from('studio_settings').update(patch).eq('id', true));
const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50;
const isJpg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8;

beforeAll(async () => {
  fake = spawn('node', ['tests/fixtures/fake-gemini.mjs', '54398'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 600));
  const r = (await must(admin.from('regions').insert({ name: `P5 API R ${run}` }).select('id').single())).id;
  fa = (await must(admin.from('franchises').insert({ name: `P5 API A ${run}`, region_id: r }).select('id').single())).id;
  fb = (await must(admin.from('franchises').insert({ name: `P5 API B ${run}`, region_id: r }).select('id').single())).id;
  const [sa, ta, tb, ea] = await Promise.all([createUser('p5-super'), createUser('p5-titular-a'), createUser('p5-titular-b'), createUser('p5-equipe-a')]);
  await addMembership(sa.id, null, 'superadmin');
  await addMembership(ta.id, fa, 'titular');
  await addMembership(tb.id, fb, 'titular');
  await addMembership(ea.id, fa, 'equipe');
  [superC, titularA, titularB, equipeA] = await Promise.all([signIn(sa.email), signIn(ta.email), signIn(tb.email), signIn(ea.email)]);
  await elevateToAal2(superC);

  // Brand Kit publicado (foto e logo oficiais no bucket privado studio-brand) e template oficial para a franquia A.
  await must(admin.storage.from('studio-brand').upload(`fotos/${run}.png`, png(120, 100), { contentType: 'image/png' }));
  await must(admin.storage.from('studio-brand').upload(`logos/${run}.png`, png(64, 64), { contentType: 'image/png' }));
  const logos = [{ key: 'principal', name: 'Logo principal', path: `logos/${run}.png` }];
  const draft = (await must(admin.from('brand_kit_versions').select('id').eq('status', 'draft')))[0] as { id: string } | undefined;
  const kitId = draft
    ? (await must(superC.from('brand_kit_versions').update({ logos }).eq('id', draft.id).select('id').single())).id
    : (await must(superC.from('brand_kit_versions').insert({ logos, colors: ['#7A1416'] }).select('id').single())).id;
  await must(superC.rpc('publish_brand_kit', { p_id: kitId }));
  templateId = (await must(superC.from('templates').insert({ title: `Dezembro ${run}`, draft_composition: comp(), draft_editable: { t1: { maxChars: 30, maxLines: 2 } } }).select('id').single())).id;
  await must(superC.from('content_audiences').insert({ content_type: 'template', content_id: templateId, kind: 'franchise', target_id: fa }));
  await must(superC.rpc('publish_template', { p_id: templateId }));
  await settings({ enabled: false });
});
afterAll(async () => {
  await settings({ enabled: false, price_per_image_usd: 0, user_daily_generations: 20 }).catch(() => undefined);
  fake?.kill();
});

describe('template oficial', () => {
  it('titular A cria a partir do template; franquia B não vê o template', async () => {
    projectId = await must(titularA.rpc('studio_create_from_template', { p_template: templateId, p_franchise: fa }));
    await expect(must(titularB.rpc('studio_create_from_template', { p_template: templateId, p_franchise: fb }))).rejects.toBeTruthy();
  });
  it('texto editável dentro do limite exporta sem aprovação (PNG e JPG renderizados no servidor)', async () => {
    await must(titularA.from('studio_projects').update({ composition: comp('Picanha em promoção') }).eq('id', projectId));
    for (const format of ['png', 'jpg'] as const) {
      const r = await invoke(titularA, 'studio-export', { action: 'export', project_id: projectId, format });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toMatchObject({ width: 1080, height: 1350, kind: 'template' });
      const bytes = new Uint8Array(await (await fetch(`${env.url}${String(r.body.download_path)}`)).arrayBuffer());
      expect(format === 'png' ? isPng(bytes) : isJpg(bytes)).toBe(true);
      expect(bytes.length).toBe(r.body.size_bytes);
    }
    const ex = await must(titularA.from('studio_exports').select('kind,format').eq('project_id', projectId));
    expect(ex).toHaveLength(2);
  });
  it('titular B e a equipe da própria franquia não exportam o projeto de A', async () => {
    expect((await invoke(titularB, 'studio-export', { action: 'export', project_id: projectId, format: 'png' })).status).toBe(404);
    expect((await invoke(equipeA, 'studio-export', { action: 'export', project_id: projectId, format: 'png' })).status).toBe(404);
    expect((await invoke(null, 'studio-export', { action: 'export', project_id: projectId, format: 'png' })).status).toBe(401);
  });
  it('alterar propriedade fora dos campos permitidos (tamanho da fonte) converte em criação livre', async () => {
    const long = 'Picanha maturada fatiada hoje';
    await must(titularA.from('studio_projects').update({ composition: { ...comp(long), layers: comp(long).layers.map((l) => (l.id === 't1' ? { ...l, size: 160 } : l)) } }).eq('id', projectId));
    const p = await must(titularA.from('studio_projects').select('kind').eq('id', projectId).single());
    expect(p.kind).toBe('free'); // tamanho de fonte não é campo editável: o projeto vira criação livre
  });
});

describe('criação livre e aprovação', () => {
  it('criação livre não exporta sem aprovação', async () => {
    freeId = projectId;
    const r = await invoke(titularA, 'studio-export', { action: 'export', project_id: freeId, format: 'png' });
    expect(r.status).toBe(403);
    expect(String(r.body.error)).toContain('após aprovação');
  });
  it('envio para revisão gera prévia com RASCUNHO, visível ao revisor e não a outra franquia', async () => {
    submittedVersion = await must(titularA.rpc('studio_submit', { p_project: freeId }));
    const r = await invoke(titularA, 'studio-export', { action: 'preview', project_id: freeId, version_id: submittedVersion });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const v = await must(superC.from('studio_versions').select('preview_path').eq('id', submittedVersion).single());
    expect(v.preview_path).toBe(r.body.preview_path);
    const signed = await must(superC.storage.from('studio-out').createSignedUrl(v.preview_path, 60));
    expect(isPng(new Uint8Array(await (await fetch(signed.signedUrl)).arrayBuffer()))).toBe(true);
    expect((await titularB.storage.from('studio-out').createSignedUrl(v.preview_path, 60)).error).toBeTruthy();
    expect((await invoke(titularB, 'studio-export', { action: 'preview', project_id: freeId, version_id: submittedVersion })).status).toBe(404);
  });
  it('o autor não aprova a própria criação; revisor humano aprova e a exportação libera', async () => {
    expect((await titularA.rpc('studio_review', { p_project: freeId, p_version: submittedVersion, p_decision: 'approved' })).error).toBeTruthy();
    await must(superC.rpc('studio_review', { p_project: freeId, p_version: submittedVersion, p_decision: 'approved' }));
    const r = await invoke(titularA, 'studio-export', { action: 'export', project_id: freeId, format: 'jpg' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.kind).toBe('free');
  });
  it('alterar a peça aprovada invalida a aprovação; revogação bloqueia novas exportações', async () => {
    const c = (await must(titularA.from('studio_projects').select('composition').eq('id', freeId).single())).composition;
    c.background = '#211B19';
    await must(titularA.from('studio_projects').update({ composition: c }).eq('id', freeId));
    expect((await invoke(titularA, 'studio-export', { action: 'export', project_id: freeId, format: 'png' })).status).toBe(403);
    const v2 = await must(titularA.rpc('studio_submit', { p_project: freeId }));
    await must(superC.rpc('studio_review', { p_project: freeId, p_version: v2, p_decision: 'approved' }));
    expect((await invoke(titularA, 'studio-export', { action: 'export', project_id: freeId, format: 'png' })).status).toBe(200);
    await must(superC.rpc('studio_revoke', { p_project: freeId, p_note: 'Teste de revogação' }));
    expect((await invoke(titularA, 'studio-export', { action: 'export', project_id: freeId, format: 'png' })).status).toBe(403);
  });
});

describe('limite de carga do render no servidor', () => {
  it('peça com imagens demais: prévia e exportação recusadas com 422 render_limit, antes de renderizar', async () => {
    const heavy = { v: 1, width: 1080, height: 1350, background: '#FFFFFF', layers: [0, 1, 2, 3].map((i) => (
      { id: `f${i}`, name: `Foto ${i}`, type: 'image', x: 0, y: 0, w: 1080, h: 1350, src: `brand:fotos/${run}.png` })) };
    const id = await must(titularA.rpc('studio_create_project', { p_title: `Pesada ${run}`, p_franchise: fa, p_composition: heavy }));
    const v = await must(titularA.rpc('studio_submit', { p_project: id }));
    const pv = await invoke(titularA, 'studio-export', { action: 'preview', project_id: id, version_id: v });
    expect(pv.status, JSON.stringify(pv.body)).toBe(422);
    expect(pv.body.code).toBe('render_limit');
    expect(String(pv.body.error)).toContain('imagens demais');
    await must(superC.rpc('studio_review', { p_project: id, p_version: v, p_decision: 'approved' }));
    const ex = await invoke(titularA, 'studio-export', { action: 'export', project_id: id, format: 'jpg' });
    expect(ex.status).toBe(422);
    expect(ex.body.code).toBe('render_limit');
    expect((await must(admin.from('studio_exports').select('id').eq('project_id', id))).length).toBe(0);
  });
});

describe('IA visual (provedor falso)', () => {
  const gen = (c: SupabaseClient | null, body: Record<string, unknown>) => invoke(c, 'studio-generate', { mode: 'generate', width: 1080, height: 1350, prompt: 'Picanha na tábua com fundo escuro', ...body });
  it('desligada por padrão: recusa sem chamar o provedor', async () => {
    const r = await gen(titularA, {});
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('disabled');
  });
  it('ligada: gera imagem 4:5 no storage privado do usuário, com custo registrado e preâmbulo de segurança', async () => {
    await settings({ enabled: true, price_per_image_usd: 0.0336, user_daily_generations: 2, monthly_budget_usd: 30 });
    const r = await gen(titularA, {});
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    assetA = String(r.body.asset_id);
    const a = await must(titularA.from('studio_assets').select('source,mime,width,height').eq('id', assetA).single());
    expect(a).toMatchObject({ source: 'generated', mime: 'image/png', width: 256, height: 320 });
    const g = await must(titularA.from('studio_generations').select('status,cost_usd,output_asset_id').eq('id', String(r.body.generation_id)).single());
    expect(g).toMatchObject({ status: 'succeeded', output_asset_id: assetA });
    expect(Number(g.cost_usd)).toBeCloseTo(0.0336);
    const last = await (await fetch('http://127.0.0.1:54398/__ultima-requisicao')).json();
    expect(last.response_format.aspect_ratio).toBe('4:5');
    expect(last.text).toContain('Não escreva textos, preços');
    expect((await titularB.from('studio_assets').select('id').eq('id', assetA)).data).toHaveLength(0);
  });
  it('falha do provedor não cria ativo e não cobra', async () => {
    const before = (await must(titularA.from('studio_assets').select('id'))).length;
    const r = await gen(titularA, { prompt: 'FALHA-PROVEDOR picanha' });
    expect(r.status).toBe(502);
    expect((await must(titularA.from('studio_assets').select('id'))).length).toBe(before);
    const g = await must(titularA.from('studio_generations').select('status,cost_usd').eq('status', 'failed'));
    expect(g.length).toBeGreaterThan(0);
    expect(Number(g[0].cost_usd)).toBe(0);
  });
  it('cota esgotada no provedor (chave sem faturamento): mensagem em português, sem link nem custo', async () => {
    const r = await gen(titularA, { prompt: 'COTA-ESGOTADA picanha na brasa' });
    expect(r.status).toBe(502);
    expect(String(r.body.error)).toContain('sem cota ou sem faturamento');
    expect(String(r.body.error)).not.toMatch(/https?:|Free Tier/);
    const g = await must(titularA.from('studio_generations').select('error,cost_usd').eq('status', 'failed').ilike('error', '%faturamento%'));
    expect(g.length).toBeGreaterThan(0);
    expect(Number(g[0].cost_usd)).toBe(0);
  });
  it('edição só aceita imagem do próprio usuário', async () => {
    const ok = await gen(titularA, { mode: 'edit', input_asset_id: assetA, prompt: 'Deixe o fundo mais escuro' });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await gen(titularB, { mode: 'edit', input_asset_id: assetA, prompt: 'Deixe o fundo mais escuro' })).status).toBe(404);
  });
  it('limite diário atingido devolve 429; sem permissão studio.create devolve 403', async () => {
    const r = await gen(titularA, {});
    expect(r.status).toBe(429);
    expect(r.body.code).toBe('daily_limit');
    expect((await gen(equipeA, {})).status).toBe(403);
  });
});

describe('separação em camadas com IA (provedor falso)', () => {
  const layersFn = (c: SupabaseClient, b: Record<string, unknown>) =>
    invoke(c, 'studio-layers', { source: `brand:fotos/${run}.png`, layers: 4, hint: '', target: 'user', ...b });
  async function waitGen(c: SupabaseClient, id: string) {
    for (let i = 0; i < 60; i++) {
      const g = await must(c.from('studio_generations').select('status,cost_usd,estimated_cost_usd,output_layers,error,images,mode').eq('id', id).single());
      if (g.status !== 'reserved') return g;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error('Separação não terminou');
  }
  beforeAll(() => settings({ enabled: true, price_per_image_usd: 0.0336, user_daily_generations: 20, monthly_budget_usd: 30 }));

  it('foto oficial vira 4 camadas privadas do usuário (fundo + elementos), custo de 4 imagens', async () => {
    const r = await layersFn(titularA, { hint: 'boi, moto, faixa de texto' });
    expect(r.status, JSON.stringify(r.body)).toBe(202);
    expect(Number(r.body.estimated_cost_usd)).toBeCloseTo(0.1344);
    const g = await waitGen(titularA, String(r.body.generation_id));
    expect(g, JSON.stringify(g)).toMatchObject({ status: 'succeeded', mode: 'decompose', images: 4 });
    expect(Number(g.cost_usd)).toBeCloseTo(0.1344);
    const layers = g.output_layers as { ref: string; width: number; height: number; index: number }[];
    expect(layers.map((l) => l.index)).toEqual([0, 1, 2, 3]); // a imagem do passo de raciocínio foi ignorada
    // Elementos recortados na área opaca (retângulo do provedor falso), com a posição na camada cheia; o fundo não.
    const all = g.output_layers as { width: number; height: number; x?: number; y?: number; full_width?: number; full_height?: number }[];
    expect(all[0]!.x).toBeUndefined();
    for (const l of all.slice(1)) {
      expect(l.full_width).toBe(256);
      expect(l.width).toBeLessThan(l.full_width!);
      expect(l.x).toBeGreaterThanOrEqual(0);
    }
    expect(layers.every((l) => l.ref.startsWith('asset:'))).toBe(true);
    const ids = layers.map((l) => l.ref.slice(6));
    const assets = await must(titularA.from('studio_assets').select('id,source,mime').in('id', ids));
    expect(assets).toHaveLength(4);
    expect(assets.every((a: { source: string; mime: string }) => a.source === 'layer' && a.mime === 'image/png')).toBe(true);
    expect((await titularB.from('studio_assets').select('id').in('id', ids)).data).toHaveLength(0);
    const last = await (await fetch('http://127.0.0.1:54398/__ultima-requisicao')).json();
    expect(last.text).toContain('Decompose this image into 4 separate full-canvas registered layers');
    expect(last.text).toContain('text, typography, price, badge or logo in its own separate layer');
    expect(last.text).toContain('boi, moto, faixa de texto');
    expect(last.images).toHaveLength(1);
    expect(last.response_format.aspect_ratio).toBe('5:4'); // foto 120×100
    assetA = ids[1]!;
  });
  it('outro usuário não separa ativo privado de A; franqueado não grava camadas oficiais', async () => {
    expect((await layersFn(titularB, { source: `asset:${assetA}` })).status).toBe(404);
    expect((await layersFn(titularA, { target: 'brand' })).status).toBe(403);
    expect((await layersFn(equipeA, {})).status).toBe(403);
    expect((await layersFn(titularA, { layers: 7 })).status).toBe(400);
    expect((await layersFn(titularA, { source: 'brand:../studio/x.png' })).status).toBe(400);
  });
  it('franqueadora separa a foto oficial em camadas oficiais (bucket studio-brand), legíveis pelo franqueado', async () => {
    const r = await layersFn(superC, { target: 'brand', layers: 3 });
    expect(r.status, JSON.stringify(r.body)).toBe(202);
    const g = await waitGen(superC, String(r.body.generation_id));
    expect(g.status).toBe('succeeded');
    const layers = g.output_layers as { ref: string }[];
    expect(layers).toHaveLength(3);
    expect(layers[0]!.ref).toBe(`brand:camadas/${String(r.body.generation_id)}/0.png`);
    const dl = await titularA.storage.from('studio-brand').download(layers[2]!.ref.slice(6));
    expect(dl.error).toBeNull();
    expect(isPng(new Uint8Array(await dl.data!.arrayBuffer()))).toBe(true);
  });
  it('provedor que não separa: falha registrada, sem ativos e sem custo', async () => {
    const before = (await must(titularA.from('studio_assets').select('id'))).length;
    const r = await layersFn(titularA, { hint: 'CAMADA-UNICA' });
    expect(r.status).toBe(202);
    const g = await waitGen(titularA, String(r.body.generation_id));
    expect(g.status).toBe('failed');
    expect(Number(g.cost_usd)).toBe(0);
    expect(g.error).toContain('sem separar');
    expect((await must(titularA.from('studio_assets').select('id'))).length).toBe(before);
  });
  it('6 camadas grandes (~5 MB cada, mais o rascunho do raciocínio) cabem na memória da função', async () => {
    // Na homologação, a 1ª versão estourou a memória ("Memory limit exceeded") e a geração ficou presa em 'reserved'.
    const r = await layersFn(titularA, { layers: 6, hint: 'CAMADAS-GRANDES' });
    expect(r.status, JSON.stringify(r.body)).toBe(202);
    let g: Record<string, unknown> = {};
    for (let i = 0; i < 240; i++) {
      g = await must(titularA.from('studio_generations').select('status,error,output_layers').eq('id', String(r.body.generation_id)).single());
      if (g.status !== 'reserved') break;
      await new Promise((res) => setTimeout(res, 250));
    }
    expect(g, JSON.stringify(g)).toMatchObject({ status: 'succeeded' });
    const layers = g.output_layers as { width: number; height: number }[];
    expect(layers).toHaveLength(6);
    expect(layers.every((l) => l.width === 1024 && l.height === 1280)).toBe(true);
  }, 90_000);
  it('orçamento reserva o custo de todas as camadas', async () => {
    await settings({ price_per_image_usd: 10 });
    const r = await layersFn(titularA, { layers: 4 });
    expect(r.status).toBe(429);
    expect(r.body.code).toBe('budget');
    await settings({ price_per_image_usd: 0.0336 });
  });
});
