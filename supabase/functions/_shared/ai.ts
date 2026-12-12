// Adaptador de provedor de texto/embeddings (PRD §8: TextProvider desacoplado). Provedor inicial: OpenAI (HTTP, sem SDK).
// A chave vem do secret OPENAI_API_KEY; OPENAI_BASE_URL só é alterado em teste local (provedor falso).
// Sem fallback silencioso: qualquer falha vira erro explícito para quem chamou.

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type Usage = { input: number; output: number };

export class ProviderError extends Error {
  /** status: o que a função devolve ao cliente; upstream: o status HTTP real do provedor, quando houve resposta. */
  constructor(message: string, readonly status = 502, readonly upstream?: number) { super(message); }
}

function config() {
  const key = Deno.env.get('OPENAI_API_KEY') ?? '';
  const base = (Deno.env.get('OPENAI_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  return { key, base };
}

export function providerConfigured() {
  return config().key.length > 0;
}

async function failure(res: Response): Promise<ProviderError> {
  let detail = '';
  try { detail = String(((await res.json()) as { error?: { message?: string } }).error?.message ?? ''); } catch { /* corpo não JSON */ }
  // Mensagem sanitizada: nunca devolve cabeçalhos, chave ou corpo bruto.
  const safe = detail.replace(/sk-[A-Za-z0-9_-]+/g, '[chave]').slice(0, 200);
  return new ProviderError(`Provedor de IA respondeu ${res.status}${safe ? `: ${safe}` : ''}`, res.status === 429 ? 429 : 502, res.status);
}

export async function embed(texts: string[], model: string, signal?: AbortSignal): Promise<{ vectors: number[][]; tokens: number }> {
  const { key, base } = config();
  if (!key) throw new ProviderError('Provedor de IA não configurado', 503);
  const res = await fetch(`${base}/embeddings`, {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: texts, dimensions: 1536 }),
  });
  if (!res.ok) throw await failure(res);
  const data = (await res.json()) as { data: { index: number; embedding: number[] }[]; usage?: { prompt_tokens?: number; total_tokens?: number } };
  const vectors = [...data.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  if (vectors.length !== texts.length || vectors.some((v) => v.length !== 1536)) throw new ProviderError('Resposta de embeddings inválida');
  return { vectors, tokens: data.usage?.total_tokens ?? data.usage?.prompt_tokens ?? 0 };
}

// Streaming de chat (SSE do provedor). Gera deltas de texto e, ao final, o uso informado pelo provedor.
export async function* streamChat(messages: ChatMessage[], model: string, signal: AbortSignal): AsyncGenerator<{ delta?: string; usage?: Usage }> {
  const { key, base } = config();
  if (!key) throw new ProviderError('Provedor de IA não configurado', 503);
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: true, stream_options: { include_usage: true }, max_completion_tokens: 1500 }),
  });
  if (!res.ok || !res.body) throw await failure(res);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;
      let ev: { choices?: { delta?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      try { ev = JSON.parse(payload); } catch { continue; }
      const delta = ev.choices?.[0]?.delta?.content;
      if (delta) yield { delta };
      if (ev.usage) yield { usage: { input: ev.usage.prompt_tokens ?? 0, output: ev.usage.completion_tokens ?? 0 } };
    }
  }
}

// Resposta única em JSON com schema estrito (automação editorial). Devolve o texto JSON bruto, o uso e o ID do provedor.
export async function completeJson(messages: ChatMessage[], model: string, schemaName: string, schema: Record<string, unknown>, signal: AbortSignal):
  Promise<{ json: string; usage: Usage; providerId: string | null }> {
  const { key, base } = config();
  if (!key) throw new ProviderError('Provedor de IA não configurado', 503);
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, max_completion_tokens: 2500,
      response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } } }),
  });
  if (!res.ok) throw await failure(res);
  const data = (await res.json()) as { id?: string; choices?: { message?: { content?: string; refusal?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const msg = data.choices?.[0]?.message;
  if (msg?.refusal) throw new ProviderError(`O modelo recusou: ${msg.refusal.slice(0, 160)}`, 422);
  if (!msg?.content) throw new ProviderError('Resposta vazia do provedor');
  return { json: msg.content, usage: { input: data.usage?.prompt_tokens ?? 0, output: data.usage?.completion_tokens ?? 0 }, providerId: data.id ?? null };
}

// Divide texto em trechos com sobreposição, preservando a página de origem.
export function chunkPages(pages: { page: number | null; text: string }[], size = 1200, overlap = 200) {
  const out: { page: number | null; content: string }[] = [];
  for (const p of pages) {
    const text = p.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    let start = 0;
    while (start < text.length) {
      let end = Math.min(text.length, start + size);
      if (end < text.length) {
        const cut = text.lastIndexOf('. ', end);
        if (cut > start + size / 2) end = cut + 1;
      }
      out.push({ page: p.page, content: text.slice(start, end).trim() });
      if (end >= text.length) break;
      start = Math.max(end - overlap, start + 1);
    }
  }
  return out;
}

export const estimateTokens = (s: string) => Math.ceil(s.length / 4);
export const costUsd = (tokensIn: number, tokensOut: number, priceIn: number, priceOut: number) => (tokensIn * priceIn + tokensOut * priceOut) / 1_000_000;
