// Utilitários HTTP compartilhados das Edge Functions: CORS restrito, respostas JSON e correlation ID.
const allowed = (Deno.env.get('APP_ALLOWED_ORIGINS') ?? 'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173')
  .split(',').map((s) => s.trim()).filter(Boolean);

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] ?? '',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-correlation-id',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function json(req: Request, status: number, body: Record<string, unknown>, correlationId: string) {
  return new Response(JSON.stringify({ ...body, correlation_id: correlationId }), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json', 'x-correlation-id': correlationId },
  });
}

export function env(...names: string[]): string {
  for (const n of names) {
    const v = Deno.env.get(n);
    if (v) return v;
  }
  throw new Error(`Variável de ambiente ausente: ${names.join(' | ')}`);
}
