// P8 · Automação editorial pela Edge Function `editorial-worker` (Supabase LOCAL). O provedor de texto é o FALSO de
// tests/fixtures/fake-openai.mjs (somente testes); palavras nas instruções controlam o cenário (falha, chave, proibido, repetido).
// Cobre: permissão e liga/desliga; rascunho em revisão (nunca publicado); validação de campos proibidos; falha transitória
// com nova tentativa; falha terminal com erro sanitizado; similaridade; orçamento; agendador (pg_cron → pg_net) com peças
// renderizadas a partir de template oficial; aprovação humana da campanha gerada antes de publicar.
// Requer o Vault local com editorial_worker_url/editorial_worker_secret (docs/desenvolvimento.md).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addMembership, admin, createUser, elevateToAal2, env, invoke, must, run, signIn } from './helpers';
import { png } from '../fixtures/png.mjs';

let fake: ChildProcess;
let superC: SupabaseClient, mkt: SupabaseClient, titular: SupabaseClient, fa: string, templateId: string;
type Job = { id: string; status: string; attempts: number; error: string | null; feed_post_id: string | null; campaign_id: string | null; cost_usd: number; phase: string };

const config = (kind: string, patch: Record<string, unknown>) => must(admin.from('editorial_configs').update(patch).eq('kind', kind));
const job = async (id: string) => must<Job>(admin.from('generation_jobs').select('id,status,attempts,error,feed_post_id,campaign_id,cost_usd,phase').eq('id', id).single());
async function settle(id: string, until: (j: Job) => boolean, ms = 30_000): Promise<Job> {
  const end = Date.now() + ms;
  for (;;) {
    const j = await job(id);
    if (until(j) || Date.now() > end) return j;
    await new Promise((r) => setTimeout(r, 500));
  }
}
const done = (j: Job) => ['succeeded', 'failed', 'cancelled'].includes(j.status);
const retrying = (j: Job) => done(j) || (j.status === 'queued' && j.attempts > 0);
const generate = (c: SupabaseClient | null, kind = 'feed_post') => invoke(c, 'editorial-worker', { action: 'generate', kind });
async function cancelAll() { await admin.from('generation_jobs').update({ status: 'cancelled', error: 'limpeza do teste' }).in('status', ['queued', 'running']); }

beforeAll(async () => {
  fake = spawn('node', ['tests/fixtures/fake-openai.mjs', '54399'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 600));
  await cancelAll();
  fa = (await must(admin.from('franchises').insert({ name: `P8 API A ${run}` }).select('id').single())).id;
  const [sa, mk, ta] = await Promise.all([createUser('p8-super'), createUser('p8-marketing'), createUser('p8-titular')]);
  await addMembership(sa.id, null, 'superadmin');
  await addMembership(mk.id, null, 'marketing');
  await addMembership(ta.id, fa, 'titular');
  [superC, mkt, titular] = await Promise.all([signIn(sa.email), signIn(mk.email), signIn(ta.email)]);
  await Promise.all([elevateToAal2(superC), elevateToAal2(mkt)]);
  await must(admin.from('ai_settings').update({ price_input_mtok: 0.25, price_output_mtok: 2 }).eq('id', true));
  // Template oficial sem imagens (fundo, faixa, título e chamada para ação) para as peças da campanha.
  const composition = { v: 1, width: 1080, height: 1080, background: '#7A1416', layers: [
    { id: 'faixa', type: 'shape', shape: 'rect', x: 0, y: 760, w: 1080, h: 320, fill: '#F2B705', locked: true },
    { id: 'titulo', type: 'text', x: 80, y: 200, w: 920, h: 300, text: 'Título', font: 'Nunito', weight: 900, size: 88, color: '#FFFFFF', align: 'center', lineHeight: 1.1 },
    { id: 'cta', type: 'text', x: 80, y: 860, w: 920, h: 120, text: 'Chamada', font: 'Inter', weight: 800, size: 56, color: '#7A1416', align: 'center', lineHeight: 1.1 },
  ] };
  if ((await must<unknown[]>(admin.from('brand_kit_versions').select('id').eq('status', 'published'))).length === 0) {
    await must(admin.storage.from('studio-brand').upload(`logos/${run}.png`, png(64, 64), { contentType: 'image/png' }));
    const logos = [{ key: 'principal', name: 'Logo principal', path: `logos/${run}.png` }];
    const draft = (await must<{ id: string }[]>(admin.from('brand_kit_versions').select('id').eq('status', 'draft')))[0];
    const kitId = draft
      ? (await must(superC.from('brand_kit_versions').update({ logos }).eq('id', draft.id).select('id').single())).id
      : (await must(superC.from('brand_kit_versions').insert({ logos, colors: ['#7A1416'] }).select('id').single())).id;
    await must(superC.rpc('publish_brand_kit', { p_id: kitId }));
  }
  templateId = (await must(superC.from('templates').insert({ title: `Automação ${run}`, draft_composition: composition,
    draft_editable: { titulo: { label: 'Título', maxChars: 40, maxLines: 2 }, cta: { label: 'Chamada para ação', maxChars: 24, maxLines: 1 } } }).select('id').single())).id;
  await must(superC.from('content_audiences').insert({ content_type: 'template', content_id: templateId, kind: 'all' }));
  await must(superC.rpc('publish_template', { p_id: templateId }));
  await config('feed_post', { enabled: false, instructions: null, monthly_budget_usd: 5, weekly_limit: 21, audience: [{ kind: 'franchise', target_id: fa }] });
  await config('marketing_campaign', { enabled: false, instructions: null, monthly_budget_usd: 5, weekly_limit: 21, audience: [{ kind: 'all' }], template_ids: [] });
}, 60_000);

afterAll(async () => {
  await cancelAll();
  await config('feed_post', { enabled: false, instructions: null, monthly_budget_usd: 5, weekly_limit: 3, audience: [], weekdays: [1, 3, 5], run_time: '09:00' }).catch(() => undefined);
  await config('marketing_campaign', { enabled: false, instructions: null, monthly_budget_usd: 5, weekly_limit: 2, audience: [], template_ids: [], weekdays: [2, 4], run_time: '09:00' }).catch(() => undefined);
  await admin.from('ai_settings').update({ price_input_mtok: 0, price_output_mtok: 0 }).eq('id', true);
  fake?.kill();
});

describe('automação editorial (editorial-worker)', { timeout: 90_000 }, () => {
  // Uma falha não deixa tarefa pendente bloqueando os testes seguintes (pedido manual único por vez).
  afterEach(cancelAll);

  it('sem sessão: 401; franqueado: 403; desligada: 409; agendador sem segredo válido não entra', async () => {
    expect((await generate(null)).status).toBe(401);
    expect((await generate(titular)).status).toBe(403);
    const off = await generate(mkt);
    expect(off.status).toBe(409);
    expect(off.body.code).toBe('disabled');
    const res = await fetch(`${env.url}/functions/v1/editorial-worker`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-editorial-secret': 'segredo-errado' }, body: '{"action":"work"}' });
    expect(res.status).toBe(401);
  });

  it('gerar agora: rascunho do feed em revisão, com audiência, custo e prompt com as regras; o portal não vê', async () => {
    await config('feed_post', { enabled: true, instructions: 'Fale da organização do balcão.' });
    const r = await generate(mkt);
    expect(r.status).toBe(202);
    const j = await settle(r.body.job_id as string, done);
    expect(j.status).toBe('succeeded');
    expect(Number(j.cost_usd)).toBeGreaterThan(0);
    const post = await must(admin.from('feed_posts').select('status,origin,published_version_id,current:feed_post_versions!feed_posts_current_fk(title,cta_route)').eq('id', j.feed_post_id!).single());
    expect(post).toMatchObject({ status: 'in_review', origin: 'ia', published_version_id: null });
    expect(post.current.cta_route).toBe('/portal/ensina');
    const aud = await must(admin.from('content_audiences').select('kind,target_id').eq('content_type', 'feed_post').eq('content_id', j.feed_post_id!));
    expect(aud).toEqual([{ kind: 'franchise', target_id: fa }]);
    expect(await must(titular.from('feed_posts').select('id').eq('id', j.feed_post_id!))).toHaveLength(0);
    const sent = (await (await fetch('http://127.0.0.1:54399/__ultima-requisicao')).json()) as { messages: { role: string; content: string }[]; response_format: { type: string } };
    expect(sent.response_format.type).toBe('json_schema');
    expect(sent.messages[0]!.content).toMatch(/Nunca invente preço/);
    expect(sent.messages[1]!.content).toMatch(/<instrucoes_da_franqueadora>\nFale da organização do balcão\.\n<\/instrucoes_da_franqueadora>/);
    const attempts = await must(admin.from('generation_attempts').select('status,model,input_tokens,output_tokens,provider_id').eq('job_id', j.id));
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ status: 'succeeded', model: expect.any(String), provider_id: expect.stringMatching(/^chatcmpl-falso-/) });
  });

  it('saída com preço é recusada pela validação: nova tentativa agendada, sem rascunho', async () => {
    await config('feed_post', { instructions: 'PROIBIDO_TESTE' });
    const r = await generate(mkt);
    const j = await settle(r.body.job_id as string, retrying);
    expect(j).toMatchObject({ status: 'queued', attempts: 1, feed_post_id: null });
    expect(j.error).toMatch(/preço ou percentual/);
    expect(await must(mkt.rpc('editorial_cancel_job', { p_job: j.id }))).toBe('cancelled');
  });

  it('falha transitória do provedor (500) volta para a fila; falha de chave (401) é terminal e sanitizada', async () => {
    await config('feed_post', { instructions: 'FALHA_PROVEDOR' });
    const a = await settle((await generate(mkt)).body.job_id as string, retrying);
    expect(a).toMatchObject({ status: 'queued', attempts: 1, feed_post_id: null });
    expect(a.error).toMatch(/500/);
    await must(mkt.rpc('editorial_cancel_job', { p_job: a.id }));
    await config('feed_post', { instructions: 'FALHA_CHAVE' });
    const b = await settle((await generate(mkt)).body.job_id as string, done);
    expect(b.status).toBe('failed');
    expect(b.error).toMatch(/401/);
    expect(b.error).not.toMatch(/sk-teste123/);
  });

  it('conteúdo parecido demais com o recente é recusado', async () => {
    await config('feed_post', { instructions: `REPETIDO_TESTE ${run}` });
    const first = await settle((await generate(mkt)).body.job_id as string, done);
    expect(first.status).toBe('succeeded');
    const second = await settle((await generate(mkt)).body.job_id as string, retrying);
    expect(second.status).toBe('queued');
    expect(second.error).toMatch(/Parecido demais/);
    await must(mkt.rpc('editorial_cancel_job', { p_job: second.id }));
  });

  it('orçamento: estimativa acima do orçamento recusa antes de chamar o provedor', async () => {
    await config('feed_post', { instructions: null, monthly_budget_usd: 1 });
    await must(admin.from('ai_settings').update({ price_output_mtok: 1000 }).eq('id', true));
    const before = (await (await fetch('http://127.0.0.1:54399/__ultima-requisicao')).json()) as unknown;
    const j = await settle((await generate(mkt)).body.job_id as string, done);
    expect(j.status).toBe('failed');
    expect(j.error).toMatch(/Orçamento mensal da automação/);
    expect(await (await fetch('http://127.0.0.1:54399/__ultima-requisicao')).json()).toEqual(before);
    await must(admin.from('ai_settings').update({ price_output_mtok: 2 }).eq('id', true));
    await config('feed_post', { enabled: false, monthly_budget_usd: 5 });
  });

  it('agendador (pg_cron → pg_net): campanha gerada com peça do template; publicar exige aprovação humana', async () => {
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const runTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    await config('marketing_campaign', { enabled: true, weekdays: [0, 1, 2, 3, 4, 5, 6], run_time: runTime, template_ids: [templateId], campaign_audience_type: 'B2C' });
    // O agendador roda a cada minuto: cria a tarefa da janela e acorda o worker.
    let id: string | undefined;
    for (let i = 0; i < 80 && !id; i++) {
      const rows = await must<{ id: string }[]>(admin.from('generation_jobs').select('id').eq('kind', 'marketing_campaign').eq('trigger', 'schedule').neq('status', 'cancelled').gte('created_at', new Date(Date.now() - 120_000).toISOString()));
      id = rows[0]?.id;
      if (!id) await new Promise((r) => setTimeout(r, 1000));
    }
    expect(id).toBeTruthy();
    const j = await settle(id!, done, 90_000);
    expect(j.status).toBe('succeeded');
    const c = await must(admin.from('campaigns').select('status,origin,review_status,captions,campaign_assets(storage_path,mime,format)').eq('id', j.campaign_id!).single());
    expect(c).toMatchObject({ status: 'draft', origin: 'ia', review_status: 'in_review' });
    expect(c.campaign_assets).toHaveLength(1);
    expect(c.campaign_assets[0]).toMatchObject({ mime: 'image/png', format: '1080x1080' });
    const file = await must<Blob>(admin.storage.from('campaigns').download(c.campaign_assets[0].storage_path));
    const head = new Uint8Array(await file.arrayBuffer()).slice(0, 2);
    expect([head[0], head[1]]).toEqual([0x89, 0x50]);
    // Mesmo disparo de novo na janela não cria outra tarefa.
    await new Promise((r) => setTimeout(r, 1000));
    expect(await must(admin.from('generation_jobs').select('id').eq('kind', 'marketing_campaign').eq('trigger', 'schedule').eq('window_key', (await must(admin.from('generation_jobs').select('window_key').eq('id', id!).single())).window_key))).toHaveLength(1);
    await config('marketing_campaign', { enabled: false });

    await expect(must(superC.rpc('publish_campaign', { p_campaign: j.campaign_id! }))).rejects.toThrow(/aprovação humana/);
    await expect(must(mkt.rpc('review_campaign', { p_campaign: j.campaign_id!, p_decision: 'approved' }))).rejects.toBeTruthy();
    await must(superC.rpc('review_campaign', { p_campaign: j.campaign_id!, p_decision: 'approved' }));
    await must(superC.rpc('publish_campaign', { p_campaign: j.campaign_id! }));
    expect(await must(titular.from('campaigns').select('id').eq('id', j.campaign_id!))).toHaveLength(1);
    await must(superC.from('campaigns').update({ captions: 'Legenda alterada depois de publicada.' }).eq('id', j.campaign_id!));
    expect(await must(titular.from('campaigns').select('id').eq('id', j.campaign_id!))).toHaveLength(0);
    await must(superC.rpc('archive_campaign', { p_campaign: j.campaign_id! }));
  }, 180_000);
});
