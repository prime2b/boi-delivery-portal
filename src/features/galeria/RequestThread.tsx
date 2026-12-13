import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Lock, Paperclip, Send, Upload } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { downloadPrivate, fmtSize, uploadPrivate } from '../../lib/storage';
import { Alert, LoadingRows, StateBox } from '../../components/ui';
import { MATERIAL_MIMES, MAX_BYTES, ACCEPT_GALLERY, REQUEST_KIND_LABEL, REQUEST_STATUS, RequestStatus } from './shared';
import '../../styles/galeria.css';

type Req = {
  id: string; number: number; franchise_id: string; requester_id: string; kind: string; title: string; description: string; format_notes: string | null;
  deadline: string; status: string; status_changed_at: string; delivered_at: string | null; created_at: string; franchises: { name: string } | null;
};
type Msg = { id: string; author_id: string | null; body: string; internal: boolean; status_to: string | null; created_at: string };
type FileRow = { id: string; role: string; storage_path: string; file_name: string; mime: string; size_bytes: number; created_at: string };

export async function attachRequestFiles(requestId: string, role: 'reference' | 'deliverable', files: File[]) {
  for (const file of files) {
    if (!MATERIAL_MIMES.includes(file.type)) throw new Error(`“${file.name}”: tipo não permitido (imagem, vídeo, PDF, Word, PowerPoint ou ZIP).`);
    if (file.size > MAX_BYTES) throw new Error(`“${file.name}” passa de 100 MB.`);
  }
  for (const file of files) {
    const path = await uploadPrivate('material-requests', requestId, file);
    const { error } = await supabase.rpc('add_material_request_file', { p_request: requestId, p_role: role, p_path: path, p_file_name: file.name, p_mime: file.type, p_size: file.size });
    if (error) throw error;
  }
}

const STEPS: [string, string[]][] = [['Recebida', ['nova']], ['Em análise', ['em_analise', 'aguardando_informacoes']], ['Em produção', ['em_producao']], ['Entregue', ['entregue']]];

export function Steps({ status }: { status: string }) {
  const at = STEPS.findIndex(([, s]) => s.includes(status));
  return (
    <ol className="req-steps" aria-label="Andamento do pedido">
      {STEPS.map(([l], i) => (
        <li key={l} className={i < at || status === 'entregue' ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>{l}</li>
      ))}
    </ol>
  );
}

export function useRequest(id: string) {
  return useQuery({
    queryKey: ['mreq', id],
    queryFn: async () => {
      const [r, m, f] = await Promise.all([
        supabase.from('material_requests').select('*,franchises(name)').eq('id', id).maybeSingle(),
        supabase.from('material_request_messages').select('id,author_id,body,internal,status_to,created_at').eq('request_id', id).order('created_at'),
        supabase.from('material_request_files').select('id,role,storage_path,file_name,mime,size_bytes,created_at').eq('request_id', id).order('created_at'),
      ]);
      if (r.error) throw r.error;
      if (m.error) throw m.error;
      if (f.error) throw f.error;
      const ids = [...new Set([r.data?.requester_id, ...(m.data ?? []).map((x) => x.author_id)].filter(Boolean))] as string[];
      const names = ids.length ? (await supabase.from('profiles').select('id,full_name').in('id', ids)).data ?? [] : [];
      return { req: r.data as Req | null, messages: m.data as Msg[], files: f.data as FileRow[], names: Object.fromEntries(names.map((n) => [n.id, n.full_name])) as Record<string, string | null> };
    },
  });
}

function Files({ title, files, empty }: { title: string; files: FileRow[]; empty?: string }) {
  const dl = useMutation({ mutationFn: (f: FileRow) => downloadPrivate('material-requests', f.storage_path, f.file_name) });
  return (
    <section className="card card-pad stack-sm" aria-label={title}>
      <h2 style={{ fontSize: 'var(--text-md)' }}>{title}</h2>
      {dl.error && <Alert tone="danger">{friendlyError(dl.error)}</Alert>}
      {files.length === 0 ? <p className="small muted">{empty ?? 'Nenhum arquivo.'}</p> : files.map((f) => (
        <div key={f.id} className="file-row">
          <Paperclip size={16} aria-hidden="true" />
          <span className="grow small" style={{ overflowWrap: 'anywhere' }}>{f.file_name}<span className="xs muted"> · {fmtSize(f.size_bytes)}</span></span>
          <button className="btn btn-secondary btn-sm" onClick={() => dl.mutate(f)} disabled={dl.isPending}><Download size={14} aria-hidden="true" />Baixar</button>
        </div>
      ))}
    </section>
  );
}

function Uploader({ requestId, role, label, onDone }: { requestId: string; role: 'reference' | 'deliverable'; label: string; onDone: () => Promise<void> | void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const up = useMutation({
    mutationFn: async (files: File[]) => { await attachRequestFiles(requestId, role, files); },
    onSuccess: async () => { if (input.current) input.current.value = ''; await onDone(); },
  });
  const pick = (list: FileList | null) => { if (list?.length) up.mutate(Array.from(list)); };
  return (
    <div className="stack-sm">
      <div className={`drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}>
        <Upload size={20} aria-hidden="true" />
        <p className="small" style={{ margin: '6px 0' }}>{up.isPending ? 'Enviando…' : 'Arraste arquivos aqui ou'}</p>
        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
          {label}
          <input ref={input} type="file" multiple accept={ACCEPT_GALLERY + ',.docx'} className="sr-only" disabled={up.isPending} onChange={(e) => pick(e.target.files)} />
        </label>
        <p className="xs muted" style={{ margin: '6px 0 0' }}>Imagens, vídeos, PDF, Word, PowerPoint ou ZIP, até 100 MB cada.</p>
      </div>
      {up.error && <Alert tone="danger">{friendlyError(up.error)}</Alert>}
    </div>
  );
}

const STAFF_NEXT: [string, string][] = [['em_analise', 'Em análise'], ['aguardando_informacoes', 'Aguardando informações da franquia'], ['em_producao', 'Em produção'], ['entregue', 'Entregue'], ['recusada', 'Recusada']];

export default function RequestThread({ id, staff }: { id: string; staff: boolean }) {
  const uid = useAuth().session?.user.id;
  const qc = useQueryClient();
  const q = useRequest(id);
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [next, setNext] = useState('');
  const [note, setNote] = useState('');
  const [ok, setOk] = useState('');
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['mreq', id] });
    await qc.invalidateQueries({ queryKey: ['mreqs'] });
  };
  const send = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('post_material_message', { p_request: id, p_body: body, p_internal: staff && internal }); if (error) throw error; },
    onSuccess: async () => { setBody(''); setInternal(false); setOk(''); await refresh(); },
  });
  const change = useMutation({
    mutationFn: async (to: string) => { const { error } = await supabase.rpc('change_material_request_status', { p_request: id, p_status: to, p_note: note.trim() || undefined }); if (error) throw error; return to; },
    onSuccess: async (to) => { setNext(''); setNote(''); setOk(`Status atualizado para “${REQUEST_STATUS[to]?.[0] ?? to}”.`); await refresh(); },
  });

  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (q.error) return <StateBox kind="error" title="Não foi possível carregar" text="Tente novamente em instantes." />;
  const r = q.data.req;
  if (!r) return <div className="card"><StateBox kind="forbidden" title="Solicitação indisponível" text="Ela não existe ou não pertence à sua franquia." /></div>;
  const { messages, files, names } = q.data;
  const name = (u: string | null) => (u ? (names[u] ?? 'Usuário') : 'Sistema');
  const closed = r.status === 'recusada' || r.status === 'cancelada';
  const canWrite = staff || !closed;
  const canUpload = staff ? r.status !== 'cancelada' && r.status !== 'recusada' : !closed && r.status !== 'entregue';
  const canCancel = !staff && ['nova', 'em_analise', 'aguardando_informacoes'].includes(r.status);
  const deliverables = files.filter((f) => f.role === 'deliverable');
  const refs = files.filter((f) => f.role === 'reference');
  const err = send.error ?? change.error;
  const needsNote = next === 'recusada' || next === 'aguardando_informacoes';

  return (
    <div className="layout-main-aside">
      <div className="stack">
        <section className="card card-pad stack" aria-labelledby="req-resumo">
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div>
              <h2 id="req-resumo" style={{ fontSize: 'var(--text-lg)' }}>Pedido #{r.number}</h2>
              <p className="small muted" style={{ margin: 0 }}>{REQUEST_KIND_LABEL[r.kind]} · aberto em {fmtDateTime(r.created_at)} por {name(r.requester_id)}{staff && r.franchises ? ` · ${r.franchises.name}` : ''}</p>
            </div>
            <RequestStatus s={r.status} />
          </div>
          {closed ? <Alert tone={r.status === 'recusada' ? 'danger' : 'info'} title={REQUEST_STATUS[r.status]![0] + '.'}>{REQUEST_STATUS[r.status]![2]}</Alert> : <Steps status={r.status} />}
          {!closed && !staff && <p className="small" style={{ margin: 0 }}>{REQUEST_STATUS[r.status]?.[2]}</p>}
          <div>
            <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{r.description}</p>
            <dl className="gal-meta" style={{ marginTop: 'var(--sp-3)' }}>
              <div><dt>Prazo desejado</dt><dd>{fmtDate(r.deadline)}</dd></div>
              {r.format_notes && <div><dt>Formato / canal</dt><dd>{r.format_notes}</dd></div>}
              {r.delivered_at && <div><dt>Entregue em</dt><dd>{fmtDateTime(r.delivered_at)}</dd></div>}
            </dl>
          </div>
        </section>

        {(deliverables.length > 0 || r.status === 'entregue') && <Files title="Material entregue" files={deliverables} empty="Nenhum arquivo de entrega ainda." />}

        <section className="card card-pad stack" aria-labelledby="req-conversa">
          <h2 id="req-conversa" style={{ fontSize: 'var(--text-md)' }}>Conversa</h2>
          <div className="rq-chat" role="log" aria-label="Conversa do pedido">
            {messages.map((m) => m.status_to ? (
              <div key={m.id} className="sys-line"><span>{REQUEST_STATUS[m.status_to]?.[0]} · {fmtDateTime(m.created_at)}{m.body !== 'Status atualizado.' && m.body !== 'Solicitação enviada.' ? ` — ${m.body}` : ''}</span></div>
            ) : (
              <div key={m.id} className={`rq-bubble ${m.internal ? 'note' : m.author_id === uid ? 'mine' : 'theirs'}`}>
                <span className="who">{m.internal && <Lock size={11} aria-hidden="true" />} {m.internal ? 'Nota interna · ' : ''}{m.author_id === uid ? 'Você' : name(m.author_id)}</span>
                {m.body}<time dateTime={m.created_at}>{fmtDateTime(m.created_at)}</time>
              </div>
            ))}
          </div>
          {err && <Alert tone="danger">{friendlyError(err)}</Alert>}
          {canWrite ? (
            <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); if (body.trim()) send.mutate(); }}>
              <label className="sr-only" htmlFor="req-msg">Mensagem</label>
              <textarea id="req-msg" className="textarea" rows={3} maxLength={8000} placeholder="Escreva uma mensagem" value={body} onChange={(e) => setBody(e.target.value)} />
              <div className="row-between">
                {staff ? <label className="toggle"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Nota interna (a franquia não vê)</label> : <span />}
                <button className="btn btn-primary" disabled={send.isPending || !body.trim()}><Send size={16} aria-hidden="true" />Enviar</button>
              </div>
            </form>
          ) : <p className="small muted">Este pedido foi encerrado. Para algo novo, abra outra solicitação.</p>}
        </section>
      </div>

      <aside className="stack">
        {staff && !closed && (
          <section className="card card-pad stack-sm" aria-labelledby="req-acao">
            <h2 id="req-acao" style={{ fontSize: 'var(--text-md)' }}>Atender pedido</h2>
            {ok && <Alert tone="success">{ok}</Alert>}
            <div className="field"><label htmlFor="req-next">Mudar status para</label>
              <select id="req-next" className="select" value={next} onChange={(e) => setNext(e.target.value)}>
                <option value="">Escolha…</option>
                {STAFF_NEXT.filter(([v]) => v !== r.status).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            {next && <div className="field"><label htmlFor="req-note">{needsNote ? 'Motivo ou o que falta (obrigatório)' : 'Observação para a franquia (opcional)'}</label>
              <textarea id="req-note" className="textarea" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></div>}
            <button className="btn btn-primary" disabled={!next || change.isPending || (needsNote && note.trim().length < 5)} onClick={() => { setOk(''); change.mutate(next); }}>Aplicar</button>
            {next === 'entregue' && deliverables.length === 0 && <p className="xs muted">Anexe antes ao menos um arquivo de entrega.</p>}
          </section>
        )}
        {staff && r.status !== 'cancelada' && r.status !== 'recusada' && (
          <section className="card card-pad stack-sm" aria-labelledby="req-ent">
            <h2 id="req-ent" style={{ fontSize: 'var(--text-md)' }}>Arquivos de entrega</h2>
            <Uploader requestId={id} role="deliverable" label="Escolher arquivos" onDone={refresh} />
          </section>
        )}
        <Files title="Referências da franquia" files={refs} empty="Nenhuma referência enviada." />
        {canUpload && <section className="card card-pad stack-sm"><h2 style={{ fontSize: 'var(--text-md)' }}>Enviar mais referências</h2><Uploader requestId={id} role="reference" label="Escolher arquivos" onDone={refresh} /></section>}
        {canCancel && (
          <section className="card card-pad stack-sm">
            <h2 style={{ fontSize: 'var(--text-md)' }}>Mudou de ideia?</h2>
            <p className="small muted">Você pode cancelar enquanto o pedido não entrou em produção.</p>
            <button className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} disabled={change.isPending}
              onClick={() => { if (window.confirm('Cancelar esta solicitação?')) change.mutate('cancelada'); }}>Cancelar solicitação</button>
          </section>
        )}
      </aside>
    </div>
  );
}
