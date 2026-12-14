import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Star } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDateTime } from '../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, QueryState, StateBox } from '../../components/ui';
import { PRIORITY, ReplyBox, SlaBadge, Thread, TicketStatus } from './shared';

type Ticket = { id: string; number: number; subject: string; status: string; priority: string; created_at: string; updated_at: string; resolution_due_at: string; resolved_at: string | null;
  requester_id: string; ticket_categories: { name: string } | null; departments: { name: string } | null };

function NewTicket() {
  const auth = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const franchises = auth.active.filter((m) => m.role_scope === 'franchise');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ franchise: franchises[0]?.franchise_id ?? '', category: '', priority: 'media', subject: '', body: '' });
  const cats = useQuery({ queryKey: ['ticket-categories'], queryFn: async () => (await supabase.from('ticket_categories').select('id,name,departments(name)').eq('active', true).order('name')).data ?? [] });
  const m = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc('create_ticket', { p_franchise: f.franchise, p_category: f.category, p_subject: f.subject, p_body: f.body, p_priority: f.priority }); if (error) throw error; return data as string; },
    onSuccess: async (id) => { await qc.invalidateQueries({ queryKey: ['my-tickets'] }); setOpen(false); nav(`/portal/atendimento/${id}`); },
  });
  const valid = f.franchise && f.category && f.subject.trim().length >= 4 && f.body.trim().length >= 3;
  if (franchises.length === 0) {
    // Só membros de uma franquia abrem chamado (o servidor exige vínculo ativo). Em vez de esconder o botão, explica o motivo.
    return (
      <div className="stack" style={{ alignItems: 'flex-end', gap: 4 }}>
        <button className="btn btn-primary" disabled aria-describedby="t-sem-franquia"><Plus size={16} aria-hidden="true" />Abrir chamado</button>
        <span id="t-sem-franquia" className="xs muted" style={{ maxWidth: '34ch', textAlign: 'right' }}>Seu acesso não está vinculado a uma franquia. Chamados são abertos por membros de uma franquia; peça o vínculo à franqueadora.</span>
      </div>
    );
  }
  return (
    <>
      <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Abrir chamado</button>
      <Modal open={open} onOpenChange={setOpen} title="Novo chamado" description="A equipe da franqueadora responde pelo portal. O atendimento humano está sempre disponível.">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) m.mutate(); }}>
          {m.error && <Alert tone="danger">{friendlyError(m.error)}</Alert>}
          {franchises.length > 1 && <div className="field"><label htmlFor="t-fr">Franquia</label><select id="t-fr" className="select" value={f.franchise} onChange={(e) => setF({ ...f, franchise: e.target.value })}>{franchises.map((x) => <option key={x.franchise_id} value={x.franchise_id!}>{x.franchise_name}</option>)}</select></div>}
          <div className="form-grid">
            <div className="field"><label htmlFor="t-cat">Categoria</label><select id="t-cat" className="select" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">Selecione…</option>
              {(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({(c.departments as unknown as { name: string } | null)?.name})</option>)}</select></div>
            <div className="field"><label htmlFor="t-pri">Prioridade</label><select id="t-pri" className="select" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{Object.entries(PRIORITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          </div>
          <div className="field"><label htmlFor="t-assunto">Assunto</label><input id="t-assunto" className="input" maxLength={140} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></div>
          <div className="field"><label htmlFor="t-desc">Descrição</label><textarea id="t-desc" className="textarea" maxLength={8000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /><span className="hint">Anexos podem ser enviados na página do chamado.</span></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={!valid || m.isPending}>{m.isPending ? 'Abrindo…' : 'Abrir chamado'}</button></div>
        </form>
      </Modal>
    </>
  );
}

export function AtendimentoLista() {
  const uid = useAuth().session?.user.id;
  const q = useQuery({
    queryKey: ['my-tickets', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('tickets').select('id,number,subject,status,priority,created_at,updated_at,resolution_due_at,resolved_at,requester_id,ticket_categories(name),departments(name)')
        .eq('requester_id', uid!).order('updated_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Ticket[];
    },
  });
  return (
    <>
      <PageHead title="Atendimento" desc="Seus chamados com a equipe da franqueadora." actions={<NewTicket />} />
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhum chamado" emptyText="Abra um chamado quando precisar de ajuda da franqueadora.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Meus chamados">
            <table>
              <caption className="sr-only">Meus chamados</caption>
              <thead><tr><th scope="col">Nº</th><th scope="col">Assunto</th><th scope="col">Departamento</th><th scope="col">Status</th><th scope="col">Prazo</th><th scope="col">Atualizado</th></tr></thead>
              <tbody>{(q.data ?? []).map((t) => (
                <tr key={t.id}>
                  <td>#{t.number}</td>
                  <td><Link to={`/portal/atendimento/${t.id}`} style={{ fontWeight: 600 }}>{t.subject}</Link><div className="xs muted">{t.ticket_categories?.name} · {PRIORITY[t.priority]}</div></td>
                  <td>{t.departments?.name}</td>
                  <td><TicketStatus s={t.status} /></td>
                  <td><SlaBadge due={t.resolution_due_at} done={['resolvido', 'encerrado'].includes(t.status)} /></td>
                  <td className="small">{fmtDateTime(t.updated_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
    </>
  );
}

export function ChamadoDetalhe() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const t = useQuery({
    queryKey: ['ticket', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('tickets').select('id,number,subject,status,priority,created_at,updated_at,resolution_due_at,resolved_at,requester_id,ticket_categories(name),departments(name),satisfaction_reviews(rating,comment)').eq('id', id).maybeSingle();
      if (error) throw error;
      return data as unknown as (Ticket & { satisfaction_reviews: { rating: number; comment: string | null } | null }) | null;
    },
  });
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['ticket', id] }); await qc.invalidateQueries({ queryKey: ['ticket-thread', id] }); };
  const status = useMutation({ mutationFn: async (s: string) => { const { error } = await supabase.rpc('change_ticket_status', { p_ticket: id, p_status: s }); if (error) throw error; }, onSuccess: inv });
  const rate = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc('rate_ticket', { p_ticket: id, p_rating: rating, p_comment: comment }); if (error) throw error; }, onSuccess: inv });

  if (t.isPending) return <div className="card"><LoadingRows /></div>;
  if (!t.data) return <div className="card"><StateBox kind="forbidden" title="Chamado indisponível" text="Este chamado não existe ou não pertence a você." /></div>;
  const tk = t.data;
  const done = ['resolvido', 'encerrado'].includes(tk.status);
  return (
    <>
      <PageHead title={`#${tk.number} · ${tk.subject}`} crumbs={[{ to: '/portal/atendimento', label: 'Atendimento' }, { label: `#${tk.number}` }]} />
      <div className="layout-main-aside">
        <section className="card card-pad stack" aria-label="Conversa">
          <Thread ticketId={tk.id} requesterId={tk.requester_id} />
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <ReplyBox ticketId={tk.id} disabled={tk.status === 'encerrado'} />
        </section>
        <aside className="stack">
          <section className="card card-pad stack-sm">
            <div className="row-between"><TicketStatus s={tk.status} /><SlaBadge due={tk.resolution_due_at} done={done} /></div>
            <p className="small">{tk.departments?.name} · {tk.ticket_categories?.name} · prioridade {PRIORITY[tk.priority]}</p>
            <p className="xs muted">Aberto em {fmtDateTime(tk.created_at)}</p>
            {status.error && <Alert tone="danger">{friendlyError(status.error)}</Alert>}
            {tk.status === 'resolvido' && <div className="row"><button className="btn btn-secondary btn-sm" onClick={() => status.mutate('aberto')}>Reabrir</button><button className="btn btn-primary btn-sm" onClick={() => status.mutate('encerrado')}>Confirmar e encerrar</button></div>}
          </section>
          {done && (
            <section className="card card-pad stack-sm" aria-labelledby="aval-t">
              <h2 id="aval-t" style={{ fontSize: 'var(--text-md)' }}>Avalie o atendimento</h2>
              {tk.satisfaction_reviews ? <p className="small">Sua nota: <strong>{tk.satisfaction_reviews.rating}/5</strong>{tk.satisfaction_reviews.comment ? ` · “${tk.satisfaction_reviews.comment}”` : ''}</p> : (
                <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); if (rating) rate.mutate(); }}>
                  {rate.error && <Alert tone="danger">{friendlyError(rate.error)}</Alert>}
                  <div className="row" role="radiogroup" aria-label="Nota de 1 a 5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n} className="icon-btn" style={{ cursor: 'pointer' }} title={`${n}`}>
                        <input type="radio" name="nota" className="sr-only" checked={rating === n} onChange={() => setRating(n)} />
                        <Star size={22} aria-hidden="true" fill={n <= rating ? 'var(--brand-accent)' : 'none'} /><span className="sr-only">{n} de 5</span>
                      </label>
                    ))}
                  </div>
                  <label htmlFor="aval-c" className="sr-only">Comentário</label>
                  <textarea id="aval-c" className="textarea" placeholder="Comentário (opcional)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
                  <button className="btn btn-primary btn-sm" disabled={!rating || rate.isPending} style={{ alignSelf: 'flex-start' }}>Enviar avaliação</button>
                </form>
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
