import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Copy, MessageSquarePlus, Send, Square, ThumbsDown, ThumbsUp, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDate } from '../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, StateBox } from '../../components/ui';
import { aiErrorText, chatStream, safeInternalLink, type ChatDone, type Citation, type Scope } from './api';
import { AnswerText } from './AnswerText';

type Msg = { id: string; role: 'user' | 'assistant'; content: string; citations: Citation[]; status: string; feedback: number | null; created_at: string };
type Live = { question: string; answer: string; status: 'streaming' | ChatDone['status']; citations: Citation[]; error?: string };

function parseScope(v: string | null): Scope | null {
  const m = /^(document|course):([0-9a-f-]{36})$/i.exec(v ?? '');
  return m ? { type: m[1] as Scope['type'], id: m[2]! } : null;
}

const kindLabel: Record<string, string> = { document: 'Documento', article: 'Base de conhecimento', lesson: 'Aula' };

function Sources({ citations }: { citations: Citation[] }) {
  if (citations.length === 0) return null;
  return (
    <div className="stack-sm">
      <span className="xs muted" style={{ fontWeight: 600 }}>Fontes</span>
      <ul className="list-plain" style={{ marginTop: -4 }}>
        {citations.map((c) => {
          const link = safeInternalLink(c.link);
          return (
            <li key={c.n} style={{ padding: '6px 0' }}>
              <span className="cite" aria-hidden="true">{c.n}</span>
              <span className="grow">{link ? <Link to={link}>{c.title}</Link> : c.title}
                <span className="xs muted"> · {kindLabel[c.source_type] ?? c.source_type}{c.version ? ` · v${c.version}` : ''}{c.page ? ` · p. ${c.page}` : ''}</span></span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const statusNote: Record<string, [string, string]> = {
  stopped: ['Resposta interrompida', 'badge-warning'], error: ['Falha ao responder', 'badge-danger'],
  no_source: ['Sem fonte oficial', 'badge-info'], limited: ['Limite atingido', 'badge-warning'],
};

function AssistantMsg({ m, onFeedback, feedbackBusy }: { m: Msg; onFeedback?: (v: 1 | -1) => void; feedbackBusy?: boolean }) {
  const [copied, setCopied] = useState(false);
  const note = statusNote[m.status];
  return (
    <div className="msg msg-ai">
      <div className="msg-bubble"><AnswerText text={m.content} citations={m.citations} /></div>
      <Sources citations={m.citations} />
      <div className="row" style={{ gap: 4 }}>
        {note && <span className={`badge ${note[1]}`}>{note[0]}</span>}
        <button className="icon-btn" aria-label="Copiar resposta" title="Copiar" onClick={() => { void navigator.clipboard.writeText(m.content).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>
          <Copy size={16} aria-hidden="true" /></button>
        {copied && <span className="xs muted" role="status">Copiado</span>}
        {onFeedback && <>
          <button className="icon-btn" aria-label="Resposta útil" aria-pressed={m.feedback === 1} disabled={feedbackBusy} onClick={() => onFeedback(1)}
            style={m.feedback === 1 ? { color: 'var(--success)' } : undefined}><ThumbsUp size={16} aria-hidden="true" /></button>
          <button className="icon-btn" aria-label="Resposta não ajudou" aria-pressed={m.feedback === -1} disabled={feedbackBusy} onClick={() => onFeedback(-1)}
            style={m.feedback === -1 ? { color: 'var(--danger)' } : undefined}><ThumbsDown size={16} aria-hidden="true" /></button>
        </>}
      </div>
    </div>
  );
}

// Pergunta e resposta são gravadas juntas; em empate de horário a pergunta vem antes.
async function fetchMessages(id: string) {
  const { data, error } = await supabase.from('ai_messages').select('id,role,content,citations,status,feedback,created_at').eq('conversation_id', id).order('created_at').order('role', { ascending: false });
  if (error) throw error;
  return data as unknown as Msg[];
}

export default function BoiIA() {
  const auth = useAuth();
  const uid = auth.session?.user.id;
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const convId = params.get('c');
  const urlScope = parseScope(params.get('escopo'));
  const [draft, setDraft] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [announce, setAnnounce] = useState('');
  const [toDelete, setToDelete] = useState<{ id: string; title: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const leaving = useRef(false); // usuário trocou de conversa durante a resposta
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const status = useQuery({
    queryKey: ['ai-status', uid],
    queryFn: async () => { const { data, error } = await supabase.rpc('ai_status'); if (error) throw error; return data[0] ?? { enabled: false, daily_limit: 0, used_today: 0 }; },
  });
  const convs = useQuery({
    queryKey: ['ai-conversations', uid],
    queryFn: async () => { const { data, error } = await supabase.from('ai_conversations').select('id,title,updated_at,scope_type,scope_id').order('updated_at', { ascending: false }).limit(50); if (error) throw error; return data; },
  });
  const current = convs.data?.find((c) => c.id === convId);
  const scope: Scope | null = convId ? (current?.scope_type && current.scope_id ? { type: current.scope_type as Scope['type'], id: current.scope_id } : null) : urlScope;

  const scopeTitle = useQuery({
    queryKey: ['ai-scope', scope?.type, scope?.id],
    enabled: !!scope,
    queryFn: async () => {
      const r = scope!.type === 'document' ? await supabase.from('documents').select('title').eq('id', scope!.id).maybeSingle()
        : await supabase.from('courses').select('title').eq('id', scope!.id).maybeSingle();
      return r.data?.title ?? null;
    },
  });

  const msgs = useQuery({ queryKey: ['ai-messages', convId], enabled: !!convId, queryFn: () => fetchMessages(convId!) });

  const feedback = useMutation({
    mutationFn: async ({ id, v }: { id: string; v: 1 | -1 }) => { const { error } = await supabase.rpc('ai_set_feedback', { p_message: id, p_value: v }); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-messages', convId] }),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from('ai_conversations').delete().eq('id', id); if (error) throw error; return id; },
    onSuccess: (id) => {
      setToDelete(null);
      void qc.invalidateQueries({ queryKey: ['ai-conversations', uid] });
      if (id === convId) setParams({});
    },
  });

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [msgs.data, live?.answer]);
  useEffect(() => () => abort.current?.abort(), []);

  const busy = live?.status === 'streaming';
  const ask = async () => {
    const question = draft.trim();
    if (question.length < 2 || busy) return;
    setDraft('');
    setAnnounce('');
    setLive({ question, answer: '', status: 'streaming', citations: [] });
    leaving.current = false;
    const ctrl = new AbortController();
    abort.current = ctrl;
    let newConv = convId;
    try {
      const done = await chatStream({ message: question, conversation_id: convId ?? undefined, scope: convId ? null : urlScope },
        { onMeta: (m) => { newConv = m.conversation_id; }, onDelta: (t) => setLive((l) => (l ? { ...l, answer: l.answer + t } : l)), onError: (e) => setLive((l) => (l ? { ...l, error: e } : l)) },
        ctrl.signal);
      setLive((l) => (l ? { ...l, status: done.status, citations: done.citations } : l));
      setAnnounce(done.status === 'complete' ? 'Resposta pronta.' : done.status === 'no_source' ? 'Sem fonte oficial para essa pergunta.' : 'A resposta não foi concluída.');
    } catch (e) {
      const stopped = e instanceof DOMException && e.name === 'AbortError';
      setLive((l) => (l ? { ...l, status: stopped ? 'stopped' : 'error', error: stopped ? undefined : aiErrorText(e) } : l));
      setAnnounce(stopped ? 'Resposta interrompida.' : aiErrorText(e));
      if (!stopped) setDraft(question);
    } finally {
      abort.current = null;
      void qc.invalidateQueries({ queryKey: ['ai-status', uid] });
      await qc.invalidateQueries({ queryKey: ['ai-conversations', uid] });
      if (!leaving.current) {
        if (newConv) await qc.fetchQuery({ queryKey: ['ai-messages', newConv], queryFn: () => fetchMessages(newConv!), staleTime: 0 }).catch(() => null);
        if (newConv && newConv !== convId) setParams({ c: newConv });
        setLive((l) => (l && l.error ? l : null));
        inputRef.current?.focus();
      }
    }
  };

  const newChat = () => { leaving.current = true; abort.current?.abort(); setLive(null); setParams({}); inputRef.current?.focus(); };
  const openConv = () => { leaving.current = true; abort.current?.abort(); setLive(null); };
  const st = status.data;
  const limitReached = !!st && st.used_today >= st.daily_limit;

  if (status.isPending) return <><PageHead title="Boi IA" /><div className="card"><LoadingRows /></div></>;
  if (status.error) return <><PageHead title="Boi IA" /><div className="card"><StateBox kind="error" title="Não foi possível carregar" text="O servidor não respondeu como esperado." action={<button className="btn btn-secondary" onClick={() => status.refetch()}>Tentar novamente</button>} /></div></>;
  if (!st?.enabled) return (
    <><PageHead title="Boi IA" desc="Assistente com respostas baseadas nas fontes oficiais da rede." />
      <div className="card"><StateBox kind="unavailable" title="Boi IA indisponível no momento" text="A franqueadora ainda não liberou o assistente ou ele está temporariamente desligado. Para dúvidas, use o Atendimento." action={<Link to="/portal/atendimento" className="btn btn-secondary">Abrir Atendimento</Link>} /></div></>
  );

  const list = msgs.data ?? [];
  return (
    <>
      <PageHead title="Boi IA" desc="Respostas geradas por IA somente a partir de documentos, aulas e artigos oficiais que você pode acessar. Confira a fonte citada antes de decidir."
        actions={<button className="btn btn-secondary" onClick={newChat}><MessageSquarePlus size={16} aria-hidden="true" />Nova conversa</button>} />
      <div className="layout-main-aside">
        <section className="card chat" aria-label="Conversa com o Boi IA">
          <div className="chat-log" ref={logRef}>
            {convId && msgs.isPending && <LoadingRows rows={2} />}
            {msgs.error && <Alert tone="danger">Não foi possível carregar a conversa.</Alert>}
            {!convId && !live && (
              <StateBox kind="empty" title="Pergunte sobre padrões, processos e cursos da rede" text="O Boi IA responde citando o documento, a versão e a página. Quando não houver fonte oficial, ele avisa e sugere o Atendimento." />
            )}
            {list.map((m) => m.role === 'user'
              ? <div key={m.id} className="msg msg-user"><div className="msg-bubble">{m.content}</div></div>
              : <AssistantMsg key={m.id} m={m} feedbackBusy={feedback.isPending} onFeedback={(v) => feedback.mutate({ id: m.id, v })} />)}
            {live && <>
              <div className="msg msg-user"><div className="msg-bubble">{live.question}</div></div>
              {live.status === 'streaming' && !live.answer
                ? <div className="msg msg-ai"><div className="msg-bubble muted" aria-busy="true"><Bot size={16} aria-hidden="true" style={{ verticalAlign: -3 }} /> Consultando as fontes oficiais…</div></div>
                : live.answer && <AssistantMsg m={{ id: 'live', role: 'assistant', content: live.answer, citations: live.citations, status: live.status === 'streaming' ? 'complete' : live.status, feedback: null, created_at: '' }} />}
              {live.error && <Alert tone="danger">{live.error}</Alert>}
            </>}
            {feedback.error && <Alert tone="danger">{friendlyError(feedback.error)}</Alert>}
          </div>
          <form className="chat-compose" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
            {scope && (
              <div className="row" style={{ gap: 6 }}>
                <span className="badge badge-brand" style={{ whiteSpace: 'normal' }}>Contexto: {scope.type === 'document' ? 'documento' : 'curso'} · {scopeTitle.data ?? '…'}</span>
                {!convId && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setParams({})}><X size={14} aria-hidden="true" />Perguntar sobre toda a base</button>}
              </div>
            )}
            {limitReached && <Alert tone="warning">Você atingiu o limite de {st.daily_limit} perguntas de hoje. Tente novamente amanhã.</Alert>}
            <label htmlFor="ia-q" className="sr-only">Sua pergunta</label>
            <textarea id="ia-q" ref={inputRef} className="textarea" rows={2} maxLength={2000} placeholder="Escreva sua pergunta…" value={draft} disabled={limitReached}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(); } }} />
            <div className="row-between">
              <span className="xs muted" style={{ flex: '1 1 180px', minWidth: 0 }}>{st.used_today} de {st.daily_limit} perguntas hoje<span className="hide-mobile"> · Enter envia, Shift+Enter quebra linha</span></span>
              {busy
                ? <button type="button" className="btn btn-secondary" onClick={() => abort.current?.abort()}><Square size={14} aria-hidden="true" />Parar</button>
                : <button className="btn btn-primary" disabled={draft.trim().length < 2 || limitReached}><Send size={16} aria-hidden="true" />Enviar</button>}
            </div>
            <div className="sr-only" role="status" aria-live="polite">{announce}</div>
          </form>
        </section>
        <aside className="card" aria-labelledby="hist-t">
          <div className="card-head"><h2 id="hist-t" style={{ fontSize: 'var(--text-md)' }}>Suas conversas</h2></div>
          <div className="card-body" style={{ padding: 'var(--sp-2)' }}>
            {convs.isPending ? <LoadingRows rows={3} /> : (convs.data ?? []).length === 0
              ? <p className="small muted" style={{ padding: 'var(--sp-3)' }}>Nenhuma conversa ainda. Elas ficam visíveis só para você.</p>
              : (
                <ul className="list-plain" aria-label="Histórico">
                  {(convs.data ?? []).map((c) => (
                    <li key={c.id} style={{ padding: 0, alignItems: 'center', gap: 0 }}>
                      <Link className="conv-link grow" to={`/portal/ia?c=${c.id}`} onClick={openConv} aria-current={c.id === convId ? 'page' : undefined}>
                        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</span>
                        <span className="xs muted">{fmtDate(c.updated_at)}{c.scope_type ? ` · ${c.scope_type === 'document' ? 'documento' : 'curso'}` : ''}</span>
                      </Link>
                      <button className="icon-btn" aria-label={`Excluir conversa ${c.title}`} onClick={() => setToDelete({ id: c.id, title: c.title })}><Trash2 size={16} aria-hidden="true" /></button>
                    </li>
                  ))}
                </ul>
              )}
            <p className="xs muted" style={{ padding: 'var(--sp-3)' }}>Conversas são privadas e apagadas automaticamente após o período de retenção definido pela franqueadora.</p>
          </div>
        </aside>
      </div>
      <Modal open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)} title="Excluir conversa?" description="A conversa e suas mensagens serão apagadas definitivamente.">
        {del.error && <Alert tone="danger">{friendlyError(del.error)}</Alert>}
        <p className="small" style={{ fontWeight: 600 }}>{toDelete?.title}</p>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="btn btn-secondary" onClick={() => setToDelete(null)}>Cancelar</button>
          <button className="btn btn-danger" disabled={del.isPending} onClick={() => toDelete && del.mutate(toDelete.id)}>Excluir</button>
        </div>
      </Modal>
    </>
  );
}
