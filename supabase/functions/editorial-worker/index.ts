// Automação editorial (PRD §7, ADR-0011): worker de tarefas persistentes. NUNCA publica: a saída vira rascunho em revisão.
// Acionamento:
//  - agendador (pg_cron → pg_net) com o cabeçalho x-editorial-secret = EDITORIAL_WORKER_SECRET: processa a fila;
//  - "Gerar rascunho agora" com JWT (content.edit): cria a tarefa pela RPC (permissão, liga/desliga, limite) e processa
//    em segundo plano.
// Cada chamada: claim atômico com lease → (texto) reserva de orçamento → OpenAI JSON → validação → rascunho;
// (peças) uma peça por chamada, render determinístico do template oficial (limite de 2 s de CPU, ADR-0009).
import { completeJson, costUsd, estimateTokens, ProviderError, providerConfigured } from '../_shared/ai.ts';
import { buildMessages, type CampaignOutput, type ConfigSnapshot, fillTemplate, PROMPT_VERSION, schemaFor, tooSimilar, validateOutput } from '../_shared/editorial.ts';
import { corsHeaders, env, json } from '../_shared/http.ts';
import { type Composition, type Editable, renderLoad } from '../_shared/studio/compose.ts';
import { render } from '../_shared/studio_render.ts';
import { context, type Ctx, resolveAll, upload } from '../_shared/studio_server.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

type Job = { id: string; kind: 'feed_post' | 'marketing_campaign'; phase: 'text' | 'pieces'; attempts: number; max_attempts: number;
  config_snapshot: ConfigSnapshot; output: CampaignOutput | null; campaign_id: string | null; requested_by: string | null };

const LEASE_SECONDS = 180;
const BUDGET_MS = 110_000;

function serviceCtx(): Ctx {
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');
  const asService = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const rest = (h: Record<string, string>, path: string, init: RequestInit = {}) =>
    fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...h, ...(init.headers as Record<string, string> ?? {}) } });
  const rpc = async (h: Record<string, string>, fn: string, args: Record<string, unknown>) => {
    const r = await rest(h, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
    const data = await r.json().catch(() => null);
    if (r.ok) return { ok: true, status: r.status, data };
    const e = (data ?? {}) as { code?: string; message?: string; hint?: string };
    return { ok: false, status: r.status, data, code: e.code, message: e.message, hint: e.hint };
  };
  return { url, userId: '', asUser: asService, asService, rest, rpc };
}

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const log = (o: Record<string, unknown>) => console.log(JSON.stringify({ fn: 'editorial-worker', ...o }));

async function fail(ctx: Ctx, job: Job, attempt: string | null, error: string, transient: boolean, extra: { in?: number; out?: number; cost?: number; latency?: number } = {}) {
  const r = await ctx.rpc(ctx.asService, 'editorial_fail', { p_job: job.id, p_attempt: attempt, p_error: error.slice(0, 500), p_transient: transient,
    p_in: extra.in ?? 0, p_out: extra.out ?? 0, p_cost: extra.cost ?? 0, p_latency: extra.latency ?? null });
  log({ job: job.id, phase: job.phase, attempt: job.attempts, outcome: r.data ?? 'erro', error: error.slice(0, 200) });
}

async function recentContent(ctx: Ctx, kind: Job['kind']): Promise<{ title: string; text: string }[]> {
  const since = new Date(Date.now() - 60 * 86400_000).toISOString();
  if (kind === 'feed_post') {
    const rows = (await (await ctx.rest(ctx.asService, `feed_post_versions?select=title,body&created_at=gte.${since}&order=created_at.desc&limit=60`)).json()) as { title: string; body: string }[];
    return rows.map((r) => ({ title: r.title, text: `${r.title}\n${r.body}` }));
  }
  const rows = (await (await ctx.rest(ctx.asService, `campaigns?select=title,description,captions&created_at=gte.${since}&order=created_at.desc&limit=60`)).json()) as
    { title: string; description: string | null; captions: string | null }[];
  return rows.map((r) => ({ title: r.title, text: `${r.title}\n${r.description ?? ''}\n${r.captions ?? ''}` }));
}

async function runText(ctx: Ctx, job: Job) {
  const ai = ((await (await ctx.rest(ctx.asService, 'ai_settings?select=chat_model,price_input_mtok,price_output_mtok')).json()) as
    { chat_model: string; price_input_mtok: number; price_output_mtok: number }[])[0];
  if (!ai || Number(ai.price_input_mtok) <= 0 || Number(ai.price_output_mtok) <= 0) {
    return fail(ctx, job, null, 'Informe os preços do modelo de texto no painel do Boi IA antes de usar a automação', false);
  }
  if (!providerConfigured()) return fail(ctx, job, null, 'Provedor de IA não configurado (OPENAI_API_KEY)', false);
  const cfg = job.config_snapshot;
  const recent = await recentContent(ctx, job.kind);
  const messages = buildMessages(cfg, recent.map((r) => r.title), new Date());
  const estimated = costUsd(messages.reduce((n, m) => n + estimateTokens(m.content), 0), 2500, Number(ai.price_input_mtok), Number(ai.price_output_mtok));
  const rsv = await ctx.rpc(ctx.asService, 'editorial_reserve', { p_job: job.id, p_estimated: estimated, p_model: ai.chat_model });
  if (!rsv.ok) return fail(ctx, job, null, rsv.message ?? 'Reserva recusada', false);
  const attempt = rsv.data as string;
  const started = Date.now();
  let usage = { input: 0, output: 0 }, cost = 0;
  try {
    const res = await completeJson(messages, ai.chat_model, job.kind, schemaFor(cfg), AbortSignal.timeout(60_000));
    usage = res.usage;
    cost = costUsd(usage.input, usage.output, Number(ai.price_input_mtok), Number(ai.price_output_mtok));
    const latency = Date.now() - started;
    const v = validateOutput(cfg, res.json);
    if (!v.ok) return fail(ctx, job, attempt, v.error, true, { in: usage.input, out: usage.output, cost, latency });
    const o = v.value as Record<string, string>;
    const similar = tooSimilar(job.kind === 'feed_post' ? `${o.title}\n${o.body}` : `${o.title}\n${o.concept}\n${o.caption}`, o.title!, recent);
    if (similar) return fail(ctx, job, attempt, `Parecido demais com "${similar.slice(0, 80)}"`, true, { in: usage.input, out: usage.output, cost, latency });
    const done = await ctx.rpc(ctx.asService, 'editorial_complete_text', { p_job: job.id, p_attempt: attempt, p_payload: v.value, p_in: usage.input, p_out: usage.output,
      p_cost: cost, p_model: ai.chat_model, p_latency: latency, p_provider_id: res.providerId, p_prompt_version: PROMPT_VERSION });
    if (!done.ok) return fail(ctx, job, attempt, `Falha ao gravar o rascunho: ${done.message ?? done.status}`, true, { in: usage.input, out: usage.output, cost, latency });
    log({ job: job.id, phase: 'text', attempt: job.attempts, outcome: 'ok', draft: done.data, cost, latency });
  } catch (e) {
    const latency = Date.now() - started;
    const err = e as Error;
    const timeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    // 429, 5xx do provedor, resposta vazia, timeout e rede: transitórios. 400/401/403 do provedor, recusa (422) e
    // provedor não configurado (503 local, sem resposta do provedor): terminais.
    let transient = timeout;
    if (e instanceof ProviderError) transient ||= e.upstream !== undefined ? e.upstream === 429 || e.upstream >= 500 : e.status === 502;
    else transient = true;
    await fail(ctx, job, attempt, timeout ? 'Tempo esgotado no provedor de IA' : err.message, transient, { in: usage.input, out: usage.output, cost, latency });
  }
}

async function runPieces(ctx: Ctx, job: Job) {
  const cfg = job.config_snapshot;
  if (!job.campaign_id || !job.output) return fail(ctx, job, null, 'Tarefa sem campanha ou sem textos para as peças', false);
  const assets = (await (await ctx.rest(ctx.asService, `campaign_assets?campaign_id=eq.${job.campaign_id}&select=storage_path`)).json()) as { storage_path: string }[];
  const have = new Set(assets.map((a) => a.storage_path));
  const pathOf = (tid: string) => `${job.campaign_id}/editorial-${job.id}/${tid}.png`;
  const pending = cfg.template_ids.filter((t) => !have.has(pathOf(t)));
  const tid = pending[0];
  if (!tid) {
    const r = await ctx.rpc(ctx.asService, 'editorial_complete_pieces', { p_job: job.id, p_assets: [], p_done: true });
    if (!r.ok) await fail(ctx, job, null, r.message ?? 'Falha ao concluir as peças', true);
    return;
  }
  const tpl = ((await (await ctx.rest(ctx.asService, `templates?id=eq.${tid}&status=eq.published&select=title,template_versions!templates_current_version_fk(composition,editable,brand_kit_version_id)`)).json()) as
    { title: string; template_versions: { composition: Composition; editable: Editable; brand_kit_version_id: string | null } | null }[])[0];
  const started = Date.now();
  const skip = async (why: string) => {
    // Template indisponível ou texto que não coube: segue para as demais peças e registra o motivo; sem peça nenhuma, falha.
    log({ job: job.id, phase: 'pieces', template: tid, skipped: why });
    const rest = pending.slice(1);
    if (rest.length === 0 && have.size === 0) return fail(ctx, job, null, `Nenhuma peça gerada: ${why}`, false);
    // Marca o template como pulado gravando a lista restante na configuração da tarefa (sem peça para ele).
    await ctx.rest(ctx.asService, `generation_jobs?id=eq.${job.id}`, { method: 'PATCH', body: JSON.stringify({ config_snapshot: { ...cfg, template_ids: cfg.template_ids.filter((t) => t !== tid) }, error: `Peça "${tpl?.title ?? tid}" pulada: ${why}`.slice(0, 500) }) });
    const r = await ctx.rpc(ctx.asService, 'editorial_complete_pieces', { p_job: job.id, p_assets: [], p_done: rest.length === 0 });
    if (!r.ok) await fail(ctx, job, null, r.message ?? 'Falha ao registrar as peças', true);
  };
  if (!tpl?.template_versions) return skip('template não está publicado');
  const tv = tpl.template_versions;
  const filled = fillTemplate(tv.composition, tv.editable, job.output);
  if (!filled.ok) return skip(filled.error);
  const res = await resolveAll(ctx, filled.composition, job.requested_by ?? '00000000-0000-0000-0000-000000000000', tv.brand_kit_version_id);
  if ('error' in res) return skip(res.error);
  const load = renderLoad(filled.composition, res.resolve);
  if (!load.ok) return skip('imagens pesadas demais para renderizar no servidor');
  try {
    const out = await render(filled.composition, res.resolve, 'png');
    const path = pathOf(tid);
    if (!(await upload(ctx, 'campaigns', path, out.bytes, out.mime, true))) return fail(ctx, job, null, 'Falha ao gravar a peça no armazenamento', true);
    const safe = tpl.title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'peca';
    const asset = { title: tpl.title.slice(0, 120), format: `${out.width}x${out.height}`, storage_path: path, file_name: `${safe}.png`, mime: out.mime,
      size_bytes: out.bytes.length, position: cfg.template_ids.indexOf(tid) + 1 };
    const r = await ctx.rpc(ctx.asService, 'editorial_complete_pieces', { p_job: job.id, p_assets: [asset], p_done: pending.length === 1 });
    if (!r.ok) return fail(ctx, job, null, r.message ?? 'Falha ao registrar a peça', true);
    log({ job: job.id, phase: 'pieces', template: tid, outcome: 'ok', render_ms: out.ms, latency: Date.now() - started });
  } catch (e) {
    await fail(ctx, job, null, `Falha ao renderizar a peça: ${String((e as Error).message ?? e).slice(0, 200)}`, true);
  }
}

/** Processa a fila até acabar o tempo. Para depois de uma peça renderizada (CPU) e se reacorda se ainda houver trabalho. */
async function work(ctx: Ctx, selfWake: boolean) {
  const until = Date.now() + BUDGET_MS;
  let rendered = false;
  for (let i = 0; i < 6 && Date.now() < until && !rendered; i++) {
    const c = await ctx.rpc(ctx.asService, 'editorial_claim', { p_lease_seconds: LEASE_SECONDS });
    const job = (c.data as Job[] | null)?.[0];
    if (!c.ok || !job) return;
    if (job.phase === 'text') await runText(ctx, job);
    else { await runPieces(ctx, job); rendered = true; }
  }
  // Ainda pode haver peças: acorda outra chamada (CPU nova). O agendador cobre falhas deste disparo a cada minuto.
  const secret = Deno.env.get('EDITORIAL_WORKER_SECRET') ?? '';
  if (selfWake && rendered && secret) {
    await fetch(`${ctx.url}/functions/v1/editorial-worker`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-editorial-secret': secret },
      body: '{"action":"work"}', signal: AbortSignal.timeout(3000) }).catch(() => undefined);
  }
}

Deno.serve(async (req) => {
  const correlationId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método não permitido' }, correlationId);
  const body = (await req.json().catch(() => null)) as { action?: string; kind?: string } | null;

  const secret = Deno.env.get('EDITORIAL_WORKER_SECRET') ?? '';
  if (sameSecret(req.headers.get('x-editorial-secret') ?? '', secret)) {
    const ctx = serviceCtx();
    const p = work(ctx, true).catch((e) => log({ correlationId, error: String((e as Error).message ?? e).slice(0, 300) }));
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(p); else await p;
    return json(req, 202, { accepted: true }, correlationId);
  }

  const ctx = await context(req);
  if (!ctx) return json(req, 401, { error: 'Sessão inválida' }, correlationId);
  if (body?.action !== 'generate' || (body.kind !== 'feed_post' && body.kind !== 'marketing_campaign')) {
    return json(req, 400, { error: 'Ação inválida' }, correlationId);
  }
  // Permissão, liga/desliga, pedido pendente e limite semanal são conferidos pela RPC com o JWT do usuário.
  const r = await ctx.rpc(ctx.asUser, 'editorial_request_job', { p_kind: body.kind });
  if (!r.ok) {
    const status = r.code === '42501' ? 403 : r.code === 'P0001' ? (r.hint === 'disabled' ? 409 : 429) : r.code === '22023' ? 422 : 500;
    return json(req, status, { error: r.message ?? 'Pedido recusado', code: r.hint ?? r.code }, correlationId);
  }
  const svc = serviceCtx();
  const p = work(svc, true).catch((e) => log({ correlationId, error: String((e as Error).message ?? e).slice(0, 300) }));
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(p); else await p;
  return json(req, 202, { job_id: r.data }, correlationId);
});
