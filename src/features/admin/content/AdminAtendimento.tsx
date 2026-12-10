import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, LoadingRows, PageHead, QueryState, StateBox } from '../../../components/ui';
import { PRIORITY, ReplyBox, SlaBadge, STATUS, Thread, TicketStatus } from '../../atendimento/shared';

type Row = { id: string; number: number; subject: string; status: string; priority: string; created_at: string; first_response_due_at: string; resolution_due_at: string; first_responded_at: string | null;
  assignee_id: string | null; department_id: string; franchises: { name: string } | null; departments: { name: string } | null; ticket_categories: { name: string } | null };

function useStaff() {
  return useQuery({ queryKey: ['ticket-staff'], queryFn: async () => { const { data, error } = await supabase.rpc('list_ticket_staff'); if (error) throw error; return data ?? []; } });
}

function StaffDepartments() {
  const qc = useQueryClient();
  const deps = useQuery({ queryKey: ['departments'], queryFn: async () => (await supabase.from('departments').select('id,name').order('name')).data ?? [] });
  const staff = useStaff();
  const links = useQuery({ queryKey: ['staff-departments'], queryFn: async () => (await supabase.from('staff_departments').select('user_id,department_id')).data ?? [] });
  const toggle = useMutation({
    mutationFn: async ({ user_id, department_id, on }: { user_id: string; department_id: string; on: boolean }) => {
      const r = on ? await supabase.from('staff_departments').insert({ user_id, department_id }) : await supabase.from('staff_departments').delete().eq('user_id', user_id).eq('department_id', department_id);
      if (r.error) throw r.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['staff-departments'] }),
  });
  return (
    <section className="card" aria-labelledby="eq-t">
      <div className="card-head"><h2 id="eq-t" style={{ fontSize: 'var(--text-md)' }}>Equipe por departamento</h2><span className="xs muted">quem recebe e atende cada fila</span></div>
      {toggle.error && <div className="card-body"><Alert tone="danger">{friendlyError(toggle.error)}</Alert></div>}
      {(staff.data ?? []).length === 0 ? <StateBox kind="empty" title="Sem equipe de atendimento" text="Convide usuários com o papel Atendimento em Usuários e convites." /> : (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Equipe por departamento">
          <table>
            <caption className="sr-only">Equipe por departamento</caption>
            <thead><tr><th scope="col">Pessoa</th>{(deps.data ?? []).map((d) => <th key={d.id} scope="col">{d.name}</th>)}</tr></thead>
            <tbody>{(staff.data ?? []).map((s) => (
              <tr key={s.user_id}><td>{s.full_name ?? '—'}</td>
                {(deps.data ?? []).map((d) => {
                  const on = (links.data ?? []).some((l) => l.user_id === s.user_id && l.department_id === d.id);
                  return <td key={d.id}><input type="checkbox" aria-label={`${s.full_name ?? 'Pessoa'} em ${d.name}`} checked={on} disabled={toggle.isPending} onChange={(e) => toggle.mutate({ user_id: s.user_id, department_id: d.id, on: e.target.checked })} /></td>;
                })}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function AdminAtendimentoFila() {
  const auth = useAuth();
  const [status, setStatus] = useState('abertos');
  const [dep, setDep] = useState('');
  const [onlyLate, setOnlyLate] = useState(false);
  const [now] = useState(() => Date.now());
  const q = useQuery({
    queryKey: ['admin-tickets'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('tickets').select('id,number,subject,status,priority,created_at,first_response_due_at,resolution_due_at,first_responded_at,assignee_id,department_id,franchises(name),departments(name),ticket_categories(name)')
        .order('resolution_due_at');
      if (error) throw error;
      return data as unknown as Row[];
    },
  });
  const deps = useQuery({ queryKey: ['departments'], queryFn: async () => (await supabase.from('departments').select('id,name').order('name')).data ?? [] });
  const rows = useMemo(() => (q.data ?? []).filter((t) =>
    (status === 'todos' || (status === 'abertos' ? !['resolvido', 'encerrado'].includes(t.status) : t.status === status)) &&
    (!dep || t.department_id === dep) && (!onlyLate || (!['resolvido', 'encerrado'].includes(t.status) && new Date(t.resolution_due_at).getTime() < now))), [q.data, status, dep, onlyLate, now]);
  const late = (q.data ?? []).filter((t) => !['resolvido', 'encerrado'].includes(t.status) && new Date(t.resolution_due_at).getTime() < now).length;
  return (
    <>
      <PageHead title="Atendimento" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Atendimento' }]} desc="Fila de chamados por departamento, com prazos de SLA (horas corridas)." />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        {late > 0 && <Alert tone="warning" title={`${late} chamado(s) com prazo de resolução vencido.`} />}
        <div className="card">
          <div className="card-body row">
            <label htmlFor="q-s" className="sr-only">Status</label>
            <select id="q-s" className="select" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="abertos">Em andamento</option><option value="todos">Todos</option>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <label htmlFor="q-d" className="sr-only">Departamento</label>
            <select id="q-d" className="select" style={{ width: 'auto' }} value={dep} onChange={(e) => setDep(e.target.value)}><option value="">Todos os departamentos</option>{(deps.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <button className="chip" aria-pressed={onlyLate} onClick={() => setOnlyLate((v) => !v)}>Somente atrasados</button>
          </div>
          <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={rows.length === 0} emptyTitle="Fila vazia" emptyText="Nenhum chamado para os filtros, ou você não está vinculado a um departamento.">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Fila de chamados">
              <table>
                <caption className="sr-only">Fila de chamados</caption>
                <thead><tr><th scope="col">Nº</th><th scope="col">Assunto</th><th scope="col">Franquia</th><th scope="col">Status</th><th scope="col">1ª resposta</th><th scope="col">Resolução</th></tr></thead>
                <tbody>{rows.map((t) => {
                  const done = ['resolvido', 'encerrado'].includes(t.status);
                  return (
                    <tr key={t.id}>
                      <td>#{t.number}</td>
                      <td><Link to={`/admin/atendimento/${t.id}`} style={{ fontWeight: 600 }}>{t.subject}</Link><div className="xs muted">{t.departments?.name} · {t.ticket_categories?.name} · {PRIORITY[t.priority]}</div></td>
                      <td>{t.franchises?.name}</td>
                      <td><TicketStatus s={t.status} /></td>
                      <td>{t.first_responded_at ? <span className="badge">Respondido</span> : <SlaBadge due={t.first_response_due_at} done={done} />}</td>
                      <td><SlaBadge due={t.resolution_due_at} done={done} /></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          </QueryState>
        </div>
        {auth.can('settings.manage') && <StaffDepartments />}
      </div>
    </>
  );
}

export function AdminChamado() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const staff = useStaff();
  const t = useQuery({
    queryKey: ['ticket', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('tickets').select('*,franchises(name),departments(name),ticket_categories(name),satisfaction_reviews(rating,comment)').eq('id', id).maybeSingle();
      if (error) throw error;
      return data as unknown as (Row & { requester_id: string; resolved_at: string | null; satisfaction_reviews: { rating: number; comment: string | null } | null }) | null;
    },
  });
  const requester = useQuery({
    queryKey: ['profile-name', t.data?.requester_id], enabled: !!t.data,
    queryFn: async () => (await supabase.from('profiles').select('full_name').eq('id', t.data!.requester_id).maybeSingle()).data?.full_name ?? null,
  });
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['ticket', id] }); await qc.invalidateQueries({ queryKey: ['ticket-thread', id] }); await qc.invalidateQueries({ queryKey: ['admin-tickets'] }); };
  const status = useMutation({ mutationFn: async (s: string) => { const { error } = await supabase.rpc('change_ticket_status', { p_ticket: id, p_status: s }); if (error) throw error; }, onSuccess: inv });
  const assign = useMutation({ mutationFn: async (u: string) => { const { error } = await supabase.rpc('assign_ticket', { p_ticket: id, p_assignee: (u || null) as unknown as string }); if (error) throw error; }, onSuccess: inv });

  if (t.isPending) return <div className="card"><LoadingRows /></div>;
  if (!t.data) return <div className="card"><StateBox kind="forbidden" title="Chamado indisponível" text="Ele não existe ou não pertence a um departamento seu." /></div>;
  const tk = t.data;
  const done = ['resolvido', 'encerrado'].includes(tk.status);
  return (
    <>
      <PageHead title={`#${tk.number} · ${tk.subject}`} crumbs={[{ to: '/admin/atendimento', label: 'Atendimento' }, { label: `#${tk.number}` }]} />
      <div className="layout-main-aside">
        <section className="card card-pad stack" aria-label="Conversa">
          <Thread ticketId={tk.id} requesterId={tk.requester_id} />
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <ReplyBox ticketId={tk.id} staff disabled={tk.status === 'encerrado'} />
        </section>
        <aside className="stack">
          <section className="card card-pad stack-sm">
            <div className="row-between"><TicketStatus s={tk.status} /><span className="badge">{PRIORITY[tk.priority]}</span></div>
            <p className="small"><strong>{tk.franchises?.name}</strong> · {requester.data ?? 'solicitante'}</p>
            <p className="small">{tk.departments?.name} · {tk.ticket_categories?.name}</p>
            <p className="xs muted">Aberto em {fmtDateTime(tk.created_at)}</p>
            <div className="stack-sm">
              <span className="xs muted">1ª resposta: {tk.first_responded_at ? `feita em ${fmtDateTime(tk.first_responded_at)}` : <SlaBadge due={tk.first_response_due_at} />}</span>
              <span className="xs muted">Resolução: <SlaBadge due={tk.resolution_due_at} done={done} /></span>
            </div>
          </section>
          <section className="card card-pad stack-sm">
            {(status.error || assign.error) && <Alert tone="danger">{friendlyError(status.error ?? assign.error)}</Alert>}
            <div className="field"><label htmlFor="ch-a">Responsável</label>
              <select id="ch-a" className="select" value={tk.assignee_id ?? ''} onChange={(e) => assign.mutate(e.target.value)} disabled={tk.status === 'encerrado'}>
                <option value="">Sem responsável</option>{(staff.data ?? []).map((s) => <option key={s.user_id} value={s.user_id}>{s.full_name ?? 'Sem nome'}</option>)}
              </select></div>
            <div className="field"><label htmlFor="ch-s">Status</label>
              <select id="ch-s" className="select" value={tk.status} onChange={(e) => status.mutate(e.target.value)} disabled={tk.status === 'encerrado'}>
                {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
          </section>
          {tk.satisfaction_reviews && <section className="card card-pad"><p className="small">Satisfação: <strong>{tk.satisfaction_reviews.rating}/5</strong>{tk.satisfaction_reviews.comment ? ` · “${tk.satisfaction_reviews.comment}”` : ''}</p></section>}
        </aside>
      </div>
    </>
  );
}
