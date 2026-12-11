import { functionsUrl, supabase } from '../../lib/supabase';

export type Citation = { n: number; source_type: string; source_id: string; title: string; version: number | null; page: number | null; link: string | null };
export type Scope = { type: 'document' | 'course'; id: string };
export type ChatDone = { message_id: string | null; status: 'complete' | 'stopped' | 'error' | 'no_source' | 'limited'; citations: Citation[] };

export class AiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

async function authHeaders() {
  const { data: s } = await supabase.auth.getSession();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${s.session?.access_token ?? ''}`,
    apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
    'x-correlation-id': crypto.randomUUID(),
  };
}

// Aceita somente links internos do portal vindos das citações (nunca URLs externas).
export function safeInternalLink(link: string | null | undefined) {
  return link && /^\/portal\/[a-z0-9/_-]+$/i.test(link) ? link : null;
}

// Conversa por SSE (fetch + ReadableStream). Abortar o sinal interrompe também a chamada ao provedor.
export async function chatStream(
  body: { message: string; conversation_id?: string; scope?: Scope | null },
  handlers: { onMeta?: (m: { conversation_id: string }) => void; onDelta: (t: string) => void; onError?: (e: string) => void },
  signal: AbortSignal,
): Promise<ChatDone> {
  const res = await fetch(`${functionsUrl}/ai-chat`, { method: 'POST', headers: await authHeaders(), body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) {
    const j = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new AiError(j.error ?? 'O Boi IA não respondeu. Tente novamente.', res.status, j.code);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  let done: ChatDone | null = null;
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    buf += value;
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = /^event: (.+)$/m.exec(block)?.[1];
      const raw = /^data: (.+)$/m.exec(block)?.[1];
      if (!ev || !raw) continue;
      const data = JSON.parse(raw) as Record<string, unknown>;
      if (ev === 'meta') handlers.onMeta?.(data as { conversation_id: string });
      else if (ev === 'delta') handlers.onDelta(String(data.t ?? ''));
      else if (ev === 'error') handlers.onError?.(String(data.error ?? 'Falha ao gerar a resposta.'));
      else if (ev === 'done') done = data as unknown as ChatDone;
    }
  }
  if (!done) throw new AiError('A resposta foi interrompida antes do fim.', 0);
  return done;
}

// Execução de caso de teste (somente administrador; não grava conversa).
export async function evalQuestion(message: string) {
  const res = await fetch(`${functionsUrl}/ai-chat`, { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ message, mode: 'eval' }) });
  const j = (await res.json().catch(() => ({}))) as { answer?: string; citations?: Citation[]; status?: string; error?: string; code?: string };
  if (!res.ok) throw new AiError(j.error ?? 'Falha ao executar o teste.', res.status, j.code);
  return j as { answer: string; citations: Citation[]; status: string };
}

export async function indexSource(body: { source_type: 'document' | 'article' | 'lesson'; source_id: string; version_id?: string; pages?: { page: number; text: string }[] }) {
  const res = await fetch(`${functionsUrl}/ai-index`, { method: 'POST', headers: await authHeaders(), body: JSON.stringify(body) });
  const j = (await res.json().catch(() => ({}))) as { error?: string; chunks?: number };
  if (!res.ok) throw new AiError(j.error ?? 'Falha ao indexar.', res.status);
  return j;
}

export function aiErrorText(e: unknown) {
  if (e instanceof AiError) {
    if (e.code === 'disabled') return 'O Boi IA está desligado pela franqueadora no momento.';
    if (e.code === 'provider_missing') return 'O Boi IA ainda não foi configurado pela franqueadora.';
    if (e.code === 'daily_limit') return 'Você atingiu o limite diário de perguntas. Tente novamente amanhã.';
    if (e.code === 'budget') return 'O limite mensal de uso do Boi IA foi atingido. Avise a franqueadora pelo Atendimento.';
    return e.message;
  }
  if (e instanceof DOMException && e.name === 'AbortError') return 'Resposta interrompida.';
  return 'Não foi possível falar com o Boi IA. Verifique sua conexão.';
}
