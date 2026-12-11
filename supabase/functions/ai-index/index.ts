// Boi IA — indexação de uma fonte autorizada (contrato `indexDocumentVersion`).
// Documento: texto por página extraído no navegador do administrador (ADR-0008 §3), sempre da versão VIGENTE.
// Artigo e aula: texto lido pelo próprio servidor. Permissão revalidada com o JWT do solicitante (can_index_source).
import { corsHeaders, env, json } from '../_shared/http.ts';
import { chunkPages, costUsd, embed, ProviderError, providerConfigured } from '../_shared/ai.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CHARS = 1_500_000;
const MAX_CHUNKS = 400;

type Body = { source_type: 'document' | 'article' | 'lesson'; source_id: string; version_id?: string; pages?: { page: number; text: string }[] };

function parse(raw: unknown): Body | string {
  if (!raw || typeof raw !== 'object') return 'Corpo inválido';
  const b = raw as Record<string, unknown>;
  if (!['document', 'article', 'lesson'].includes(String(b.source_type))) return 'Tipo de fonte inválido';
  if (!UUID.test(String(b.source_id))) return 'Fonte inválida';
  const out: Body = { source_type: b.source_type as Body['source_type'], source_id: String(b.source_id) };
  if (out.source_type === 'document') {
    if (!UUID.test(String(b.version_id))) return 'Versão inválida';
    out.version_id = String(b.version_id);
    if (!Array.isArray(b.pages) || b.pages.length === 0 || b.pages.length > 2000) return 'Envie o texto das páginas do documento';
    let total = 0;
    out.pages = [];
    for (const p of b.pages as Record<string, unknown>[]) {
      const page = Number(p?.page);
      const text = typeof p?.text === 'string' ? p.text : '';
      if (!Number.isInteger(page) || page < 1) return 'Página inválida';
      total += text.length;
      out.pages.push({ page, text });
    }
    if (total > MAX_CHARS) return 'Documento grande demais para indexar (limite de 1,5 milhão de caracteres)';
    if (total < 20) return 'Não há texto extraível neste arquivo (PDF digitalizado sem OCR?)';
  }
  return out;
}

Deno.serve(async (req) => {
  const correlationId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método não permitido' }, correlationId);

  const url = env('SUPABASE_URL');
  const anonKey = env('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json(req, 401, { error: 'Não autenticado' }, correlationId);
  const asUser = { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const asService = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const rest = (h: Record<string, string>, path: string, init: RequestInit = {}) =>
    fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...h, ...(init.headers as Record<string, string> ?? {}) } });

  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
  if (!who.ok) return json(req, 401, { error: 'Sessão inválida' }, correlationId);
  const userId = ((await who.json()) as { id: string }).id;

  const body = parse(await req.json().catch(() => null));
  if (typeof body === 'string') return json(req, 400, { error: body }, correlationId);

  const perm = await rest(asUser, 'rpc/can_index_source', { method: 'POST', body: JSON.stringify({ p_type: body.source_type, p_source: body.source_id }) });
  if (!perm.ok || (await perm.json()) !== true) return json(req, 403, { error: 'Sem permissão para indexar esta fonte ou ela não está publicada' }, correlationId);
  if (!providerConfigured()) return json(req, 503, { error: 'O provedor de IA ainda não foi configurado.', code: 'provider_missing' }, correlationId);

  const settings = ((await (await rest(asService, 'ai_settings?select=embedding_model,price_embedding_mtok')).json()) as { embedding_model: string; price_embedding_mtok: number }[])[0]!;

  // Texto da fonte, com título como contexto do trecho.
  let title = '';
  let pages: { page: number | null; text: string }[] = [];
  let versionId: string | null = null;
  if (body.source_type === 'document') {
    const d = ((await (await rest(asService, `documents?id=eq.${body.source_id}&select=title,current_version_id`)).json()) as { title: string; current_version_id: string }[])[0];
    if (!d || d.current_version_id !== body.version_id) return json(req, 409, { error: 'A versão enviada não é a vigente. Atualize a página e tente de novo.' }, correlationId);
    title = d.title; versionId = d.current_version_id; pages = body.pages!;
  } else if (body.source_type === 'article') {
    const a = ((await (await rest(asService, `knowledge_articles?id=eq.${body.source_id}&select=title,body`)).json()) as { title: string; body: string }[])[0]!;
    title = a.title; pages = [{ page: null, text: a.body }];
  } else {
    const l = ((await (await rest(asService, `lessons?id=eq.${body.source_id}&select=title,content,courses(title)`)).json()) as { title: string; content: string | null; courses: { title: string } }[])[0]!;
    title = `${l.courses.title} · ${l.title}`; pages = [{ page: null, text: l.content ?? '' }];
  }
  const chunks = chunkPages(pages).slice(0, MAX_CHUNKS);
  if (chunks.length === 0) return json(req, 400, { error: 'A fonte não tem texto para indexar' }, correlationId);

  const run = ((await (await rest(asService, 'knowledge_index_runs', { method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ source_type: body.source_type, source_id: body.source_id, document_version_id: versionId, status: 'running', started_by: userId }) })).json()) as { id: string }[])[0]!;
  const finishRun = (patch: Record<string, unknown>) => rest(asService, `knowledge_index_runs?id=eq.${run.id}`, { method: 'PATCH', body: JSON.stringify({ ...patch, finished_at: new Date().toISOString() }) });

  try {
    const vectors: number[][] = [];
    let tokens = 0;
    for (let i = 0; i < chunks.length; i += 64) {
      const batch = chunks.slice(i, i + 64).map((c) => `${title}\n${c.content}`);
      const e = await embed(batch, settings.embedding_model);
      vectors.push(...e.vectors);
      tokens += e.tokens;
    }
    // Substitui o índice da fonte (mesma versão) de forma idempotente.
    const filter = `source_type=eq.${body.source_type}&source_id=eq.${body.source_id}`;
    const del = await rest(asService, `knowledge_chunks?${filter}`, { method: 'DELETE' });
    if (!del.ok) throw new Error(`limpeza do índice ${del.status}`);
    const rows = chunks.map((c, i) => ({ source_type: body.source_type, source_id: body.source_id, document_version_id: versionId, chunk_index: i, page: c.page,
      content: c.content.slice(0, 8000), tokens: Math.ceil(c.content.length / 4), embedding: `[${vectors[i]!.join(',')}]`, embedding_model: settings.embedding_model }));
    for (let i = 0; i < rows.length; i += 100) {
      const ins = await rest(asService, 'knowledge_chunks', { method: 'POST', body: JSON.stringify(rows.slice(i, i + 100)) });
      if (!ins.ok) throw new Error(`gravação do índice ${ins.status}`);
    }
    const cost = costUsd(tokens, 0, Number(settings.price_embedding_mtok), 0);
    await rest(asService, 'ai_usage_events', { method: 'POST', body: JSON.stringify({ user_id: userId, kind: 'index', status: 'succeeded', model: settings.embedding_model,
      input_tokens: tokens, cost_usd: cost, correlation_id: correlationId, finished_at: new Date().toISOString() }) });
    await finishRun({ status: 'succeeded', chunks: rows.length, tokens, cost_usd: cost });
    return json(req, 200, { chunks: rows.length, tokens }, correlationId);
  } catch (err) {
    const msg = err instanceof ProviderError ? err.message : 'Falha ao indexar a fonte';
    await finishRun({ status: 'failed', error: msg.slice(0, 500) });
    await rest(asService, 'ai_usage_events', { method: 'POST', body: JSON.stringify({ user_id: userId, kind: 'index', status: 'failed', model: settings.embedding_model,
      error: msg.slice(0, 500), correlation_id: correlationId, finished_at: new Date().toISOString() }) });
    return json(req, err instanceof ProviderError ? err.status : 500, { error: msg }, correlationId);
  }
});
