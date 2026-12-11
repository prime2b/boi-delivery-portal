import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Lock, Paperclip, Send } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { fmtDateTime } from '../../lib/format';
import { downloadPrivate, fmtSize, uploadPrivate } from '../../lib/storage';
import { Alert } from '../../components/ui';

export const SUGG_STATUS: Record<string, [string, string]> = {
  recebida: ['Recebida', 'badge-info'], em_analise: ['Em análise', 'badge-brand'], planejada: ['Planejada', 'badge-warning'],
  concluida: ['Concluída', 'badge-success'], nao_aprovada: ['Não aprovada', ''],
};
export const SUGG_PRIORITY: Record<string, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta' };
export const isClosed = (s: string) => s === 'concluida' || s === 'nao_aprovada';
export function SuggestionStatus({ s }: { s: string }) { const [l, t] = SUGG_STATUS[s] ?? [s, '']; return <span className={`badge ${t}`}>{l}</span>; }

type Msg = { id: string; body: string; internal: boolean; created_at: string; author_id: string | null };
type Att = { id: string; file_name: string; size_bytes: number; storage_path: string; internal: boolean; created_at: string };
type Ev = { id: number; event: string; data: Record<string, string | null>; internal: boolean; created_at: string; actor_id: string | null };
type Item = { kind: 'msg'; at: string; m: Msg } | { kind: 'status'; at: string; e: Ev };

export function useSuggestionThread(id: string) {
  return useQuery({
    queryKey: ['suggestion-thread', id],
    queryFn: async () => {
      // A RLS remove notas, anexos e eventos internos para o autor.
      const [m, a, e] = await Promise.all([
        supabase.from('suggestion_messages').select('id,body,internal,created_at,author_id').eq('suggestion_id', id).order('created_at'),
        supabase.from('suggestion_attachments').select('id,file_name,size_bytes,storage_path,internal,created_at').eq('suggestion_id', id).order('created_at'),
        supabase.from('suggestion_events').select('id,event,data,internal,created_at,actor_id').eq('suggestion_id', id).eq('event', 'status').order('created_at'),
      ]);
      if (m.error) throw m.error;
      if (a.error) throw a.error;
      if (e.error) throw e.error;
      const ids = [...new Set([...(m.data ?? []).map((x) => x.author_id), ...(e.data ?? []).map((x) => x.actor_id)].filter(Boolean))] as string[];
      const names = ids.length ? (await supabase.from('profiles').select('id,full_name').in('id', ids)).data ?? [] : [];
      const items: Item[] = [
        ...(m.data as Msg[]).map((x) => ({ kind: 'msg' as const, at: x.created_at, m: x })),
        ...(e.data as unknown as Ev[]).map((x) => ({ kind: 'status' as const, at: x.created_at, e: x })),
      ].sort((x, y) => x.at.localeCompare(y.at));
      return { items, attachments: a.data as Att[], names: Object.fromEntries(names.map((n) => [n.id, n.full_name])) as Record<string, string | null> };
    },
  });
}

// Histórico: mensagens e mudanças de status (com justificativa), em ordem.
export function SuggestionThread({ id, authorId }: { id: string; authorId: string }) {
  const t = useSuggestionThread(id);
  const dl = useMutation({ mutationFn: (a: Att) => downloadPrivate('suggestions', a.storage_path, a.file_name) });
  if (t.isPending) return <p className="muted small" aria-busy="true">Carregando histórico…</p>;
  if (t.error) return <Alert tone="danger">Não foi possível carregar o histórico.</Alert>;
  const name = (u: string | null) => (u ? (t.data!.names[u] ?? 'Usuário') : 'Sistema');
  return (
    <div className="stack">
      {t.data!.items.length === 0 ? <p className="small muted">Ainda não há respostas. Você será notificado quando a franqueadora responder.</p> : (
        <ol className="list-plain" aria-label="Histórico da sugestão">
          {t.data!.items.map((it) => it.kind === 'status' ? (
            <li key={`e${it.e.id}`} style={{ display: 'block', borderLeft: '3px solid var(--border-strong, var(--border))', paddingLeft: 12 }}>
              <div className="row" style={{ gap: 6 }}>
                <SuggestionStatus s={it.e.data.de ?? ''} /><ArrowRight size={14} aria-label="para" /><SuggestionStatus s={it.e.data.para ?? ''} />
                <span className="xs muted">{name(it.e.actor_id)} · {fmtDateTime(it.e.created_at)}</span>
              </div>
              {it.e.data.justificativa && <p className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}><span className="muted">Justificativa: </span>{it.e.data.justificativa}</p>}
            </li>
          ) : (
            <li key={it.m.id} style={{ display: 'block', background: it.m.internal ? 'var(--warning-bg)' : undefined, borderRadius: 8, padding: it.m.internal ? 12 : undefined }}>
              <div className="row" style={{ gap: 6 }}>
                <strong className="small">{name(it.m.author_id)}</strong>
                <span className="xs muted">{it.m.author_id === authorId ? 'autor' : 'franqueadora'} · {fmtDateTime(it.m.created_at)}</span>
                {it.m.internal && <span className="badge badge-warning"><Lock size={12} aria-hidden="true" />Nota interna — invisível ao autor</span>}
              </div>
              <p className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{it.m.body}</p>
            </li>
          ))}
        </ol>
      )}
      {t.data!.attachments.length > 0 && (
        <div className="stack-sm">
          <h3 className="small" style={{ fontFamily: 'var(--font-body)', fontWeight: 600 }}>Anexos</h3>
          {dl.error && <Alert tone="danger">{friendlyError(dl.error)}</Alert>}
          <ul className="list-plain">{t.data!.attachments.map((a) => (
            <li key={a.id}><Paperclip size={14} aria-hidden="true" style={{ marginTop: 3 }} /><span className="grow">{a.file_name} <span className="xs muted">· {fmtSize(a.size_bytes)}{a.internal ? ' · interno' : ''}</span></span>
              <button className="btn btn-ghost btn-sm" onClick={() => dl.mutate(a)}>Baixar</button></li>
          ))}</ul>
        </div>
      )}
    </div>
  );
}

export const SUGG_ALLOWED = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'];
export const SUGG_FILE_ERROR = 'O anexo deve ser PDF, imagem, texto, Word, Excel ou PowerPoint de até 20 MB.';
export const fileOk = (f: File) => SUGG_ALLOWED.includes(f.type) && f.size <= 20 * 1024 * 1024;

export async function attachSuggestionFile(id: string, file: File, internal = false) {
  const path = await uploadPrivate('suggestions', id, file);
  const { error } = await supabase.rpc('add_suggestion_attachment', { p_suggestion: id, p_path: path, p_file_name: file.name, p_mime: file.type, p_size: file.size, p_internal: internal });
  if (error) throw error;
}

export function SuggestionReply({ id, staff, closed }: { id: string; staff?: boolean; closed?: boolean }) {
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      if (body.trim()) { const { error } = await supabase.rpc('reply_suggestion', { p_suggestion: id, p_body: body.trim(), p_internal: staff ? internal : false }); if (error) throw error; }
      if (file) await attachSuggestionFile(id, file, staff ? internal : false);
    },
    onSuccess: async () => { setBody(''); setFile(null); setInternal(false); await qc.invalidateQueries({ queryKey: ['suggestion-thread', id] }); },
  });
  function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (!body.trim() && !file) return setErr('Escreva uma mensagem ou anexe um arquivo.');
    if (file && !fileOk(file)) return setErr(SUGG_FILE_ERROR);
    m.mutate();
  }
  if (closed && !staff) return <p className="small muted">Sugestão encerrada. Se tiver uma ideia nova, envie outra sugestão.</p>;
  const label = staff ? (internal ? 'Nota interna' : 'Responder ao autor') : 'Complementar sugestão';
  return (
    <form className="stack-sm" onSubmit={submit} noValidate>
      {(err || m.error) && <Alert tone="danger">{err || friendlyError(m.error)}</Alert>}
      <label htmlFor="sg-reply" className="small" style={{ fontWeight: 600 }}>{label}</label>
      <textarea id="sg-reply" className="textarea" value={body} onChange={(e) => setBody(e.target.value)} maxLength={8000} />
      <div className="row">
        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Paperclip size={14} aria-hidden="true" />{file ? file.name : 'Anexar arquivo'}
          <input type="file" className="sr-only" accept={SUGG_ALLOWED.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        {staff && <label className="toggle"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Nota interna (invisível ao autor)</label>}
        <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} disabled={m.isPending}><Send size={14} aria-hidden="true" />{m.isPending ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </form>
  );
}
