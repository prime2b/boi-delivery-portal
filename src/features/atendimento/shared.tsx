import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Paperclip, Send } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { fmtDateTime } from '../../lib/format';
import { downloadPrivate, fmtSize, uploadPrivate } from '../../lib/storage';
import { Alert } from '../../components/ui';

export const STATUS: Record<string, [string, string]> = {
  aberto: ['Aberto', 'badge-info'], em_atendimento: ['Em atendimento', 'badge-brand'], aguardando_franqueado: ['Aguardando franqueado', 'badge-warning'],
  resolvido: ['Resolvido', 'badge-success'], encerrado: ['Encerrado', ''],
};
export const PRIORITY: Record<string, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };
export function TicketStatus({ s }: { s: string }) { const [l, t] = STATUS[s] ?? [s, '']; return <span className={`badge ${t}`}>{l}</span>; }

// Indicador de SLA: sem depender só de cor (texto explícito).
export function SlaBadge({ due, done }: { due: string; done?: boolean }) {
  const [now] = useState(() => Date.now());
  if (done) return <span className="badge">Concluído</span>;
  const ms = new Date(due).getTime() - now;
  if (ms < 0) return <span className="badge badge-danger">Atrasado</span>;
  if (ms < 4 * 3600_000) return <span className="badge badge-warning">Vence em {Math.max(1, Math.round(ms / 3600_000))} h</span>;
  return <span className="badge">Até {fmtDateTime(due)}</span>;
}

type Msg = { id: string; body: string; internal: boolean; created_at: string; author_id: string | null };
type Att = { id: string; file_name: string; size_bytes: number; storage_path: string; internal: boolean; created_at: string };

export function useTicketThread(ticketId: string) {
  return useQuery({
    queryKey: ['ticket-thread', ticketId],
    queryFn: async () => {
      // RLS remove notas e anexos internos para o solicitante.
      const [m, a] = await Promise.all([
        supabase.from('ticket_messages').select('id,body,internal,created_at,author_id').eq('ticket_id', ticketId).order('created_at'),
        supabase.from('ticket_attachments').select('id,file_name,size_bytes,storage_path,internal,created_at').eq('ticket_id', ticketId).order('created_at'),
      ]);
      if (m.error) throw m.error;
      if (a.error) throw a.error;
      const ids = [...new Set((m.data ?? []).map((x) => x.author_id).filter(Boolean))] as string[];
      const names = ids.length ? (await supabase.from('profiles').select('id,full_name').in('id', ids)).data ?? [] : [];
      return { messages: m.data as Msg[], attachments: a.data as Att[], names: Object.fromEntries(names.map((n) => [n.id, n.full_name])) as Record<string, string | null> };
    },
  });
}

export function Thread({ ticketId, requesterId }: { ticketId: string; requesterId: string }) {
  const t = useTicketThread(ticketId);
  const dl = useMutation({ mutationFn: (a: Att) => downloadPrivate('tickets', a.storage_path, a.file_name) });
  if (t.isPending) return <p className="muted small" aria-busy="true">Carregando conversa…</p>;
  if (t.error) return <Alert tone="danger">Não foi possível carregar a conversa.</Alert>;
  return (
    <div className="stack">
      <ol className="list-plain" aria-label="Mensagens">
        {t.data!.messages.map((m) => {
          const mine = m.author_id === requesterId;
          return (
            <li key={m.id} style={{ display: 'block', background: m.internal ? 'var(--warning-bg)' : undefined, borderRadius: 8, padding: m.internal ? 12 : undefined }}>
              <div className="row" style={{ gap: 6 }}>
                <strong className="small">{m.author_id ? (t.data!.names[m.author_id] ?? 'Usuário') : 'Sistema'}</strong>
                <span className="xs muted">{mine ? 'solicitante' : 'franqueadora'} · {fmtDateTime(m.created_at)}</span>
                {m.internal && <span className="badge badge-warning"><Lock size={12} aria-hidden="true" />Nota interna — invisível ao franqueado</span>}
              </div>
              <p className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{m.body}</p>
            </li>
          );
        })}
      </ol>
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

const ALLOWED = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

export function ReplyBox({ ticketId, staff, disabled }: { ticketId: string; staff?: boolean; disabled?: boolean }) {
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      if (body.trim()) { const { error } = await supabase.rpc('reply_ticket', { p_ticket: ticketId, p_body: body.trim(), p_internal: staff ? internal : false }); if (error) throw error; }
      if (file) {
        const path = await uploadPrivate('tickets', ticketId, file);
        const { error } = await supabase.rpc('add_ticket_attachment', { p_ticket: ticketId, p_path: path, p_file_name: file.name, p_mime: file.type, p_size: file.size, p_internal: staff ? internal : false });
        if (error) throw error;
      }
    },
    onSuccess: async () => { setBody(''); setFile(null); setInternal(false); await qc.invalidateQueries({ queryKey: ['ticket-thread', ticketId] }); await qc.invalidateQueries({ queryKey: ['ticket', ticketId] }); },
  });
  function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (!body.trim() && !file) return setErr('Escreva uma mensagem ou anexe um arquivo.');
    if (file && (!ALLOWED.includes(file.type) || file.size > 20 * 1024 * 1024)) return setErr('Anexo deve ser PDF, imagem, texto, Word ou Excel de até 20 MB.');
    m.mutate();
  }
  if (disabled) return <p className="small muted">Chamado encerrado: não aceita novas mensagens.</p>;
  return (
    <form className="stack-sm" onSubmit={submit} noValidate>
      {(err || m.error) && <Alert tone="danger">{err || friendlyError(m.error)}</Alert>}
      <label htmlFor="reply" className="small" style={{ fontWeight: 600 }}>{staff && internal ? 'Nota interna' : 'Responder'}</label>
      <textarea id="reply" className="textarea" value={body} onChange={(e) => setBody(e.target.value)} maxLength={8000} />
      <div className="row">
        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Paperclip size={14} aria-hidden="true" />{file ? file.name : 'Anexar arquivo'}
          <input type="file" className="sr-only" accept={ALLOWED.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        {staff && <label className="toggle"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Nota interna (invisível ao franqueado)</label>}
        <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} disabled={m.isPending}><Send size={14} aria-hidden="true" />{m.isPending ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </form>
  );
}
