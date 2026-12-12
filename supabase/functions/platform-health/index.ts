// Estado das integrações para Configurações (PRD §6 e §9: health checks reais e status por provedor).
// Permissão conferida pelo banco (platform_status exige settings.manage com MFA). Nunca devolve valores de segredos:
// só se existem, se apontam para provedor de teste e, com action "check", se o provedor respondeu a uma chamada
// gratuita de listagem de modelos (OpenAI e Gemini). O mapa não tem chamada gratuita: só "configurado".
import { corsHeaders, json } from '../_shared/http.ts';
import { context } from '../_shared/server.ts';

type Probe = { ok: boolean; status: number; latency_ms: number; error?: string };
async function probe(url: string, headers: Record<string, string>): Promise<Probe> {
  const started = Date.now();
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    await r.body?.cancel();
    return { ok: r.ok, status: r.status, latency_ms: Date.now() - started, ...(r.ok ? {} : { error: `HTTP ${r.status}` }) };
  } catch (e) {
    return { ok: false, status: 0, latency_ms: Date.now() - started, error: (e as Error).name === 'TimeoutError' ? 'Tempo esgotado' : 'Falha de rede' };
  }
}
const has = (n: string) => (Deno.env.get(n) ?? '').length > 0;

Deno.serve(async (req) => {
  const correlationId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método não permitido' }, correlationId);
  const ctx = await context(req);
  if (!ctx) return json(req, 401, { error: 'Sessão inválida' }, correlationId);
  const status = await ctx.rpc(ctx.asUser, 'platform_status', {});
  if (!status.ok) return json(req, status.code === '42501' ? 403 : 500, { error: status.code === '42501' ? 'Sem permissão' : 'Falha ao consultar o estado' }, correlationId);
  const body = (await req.json().catch(() => ({}))) as { action?: string };

  const openaiBase = (Deno.env.get('OPENAI_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  const geminiBase = (Deno.env.get('GEMINI_BASE_URL') ?? 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
  const providers: Record<string, Record<string, unknown>> = {
    openai: { configured: has('OPENAI_API_KEY'), test_provider: has('OPENAI_BASE_URL') },
    gemini: { configured: has('GEMINI_API_KEY'), test_provider: has('GEMINI_BASE_URL') },
    google_maps: { configured: has('GOOGLE_MAPS_API_KEY'), test_provider: has('GOOGLE_PLACES_BASE_URL') },
    editorial_worker: { configured: has('EDITORIAL_WORKER_SECRET') },
  };
  if (body.action === 'check') {
    const [o, g] = await Promise.all([
      providers.openai.configured ? probe(`${openaiBase}/models`, { Authorization: `Bearer ${Deno.env.get('OPENAI_API_KEY')}` }) : null,
      providers.gemini.configured ? probe(`${geminiBase}/v1beta/models?pageSize=1`, { 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY')! }) : null,
    ]);
    if (o) providers.openai.probe = o;
    if (g) providers.gemini.probe = g;
  }
  console.log(JSON.stringify({ fn: 'platform-health', user: ctx.userId, action: body.action ?? 'status', correlationId }));
  return json(req, 200, { platform: status.data, providers }, correlationId);
});
