import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, QueryState, StateBox } from '../../../components/ui';
import { isClosed, SUGG_PRIORITY, SUGG_STATUS, SuggestionReply, SuggestionStatus, SuggestionThread } from '../../sugestoes/shared';

type Row = { id: string; number: number; franchise_id: string; franchise_name: string; author_id: string; author_name: string | null; category_id: string;
  title: string; status: string; priority: string | null; assignee_id: string | null; assignee_name: string | null; status_changed_at: string; created_at: string; updated_at: string };

function useStaff() {
  return useQuery({ queryKey: ['suggestion-staff'], queryFn: async () => { const { data, error } = await supabase.rpc('list_suggestion_staff'); if (error) throw error; return data ?? []; } });
}
function useCategories(all = false) {
  return useQuery({
    queryKey: ['suggestion-categories', all ? 'all' : 'active'],
    queryFn: async () => {
      let q = supabase.from('suggestion_categories').select('id,name,active,position').order('position').order('name');
      if (!all) q = q.eq('active', true);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

function Categories() {
  const qc = useQueryClient();
  const cats = useCategories(true);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const inv = () => qc.invalidateQueries({ queryKey: ['suggestion-categories'] });
  const add = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('suggestion_categories').insert({ name: name.trim(), position: 80 }); if (error) throw error; },
    onSuccess: async () => { setName(''); setOpen(false); await inv(); },
  });
  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => { const { error } = await supabase.from('suggestion_categories').update({ active }).eq('id', id); if (error) throw error; },
    onSuccess: inv,
  });
  return (
    <section className="card" aria-labelledby="cat-t">
      <div className="card-head"><h2 id="cat-t" style={{ fontSize: 'var(--text-md)' }}>Categorias</h2>
        <button className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}><Plus size={14} aria-hidden="true" />Nova categoria</button></div>
      {toggle.error && <div className="card-body"><Alert tone="danger">{friendlyError(toggle.error)}</Alert></div>}
      <QueryState isPending={cats.isPending} error={cats.error} onRetry={() => cats.refetch()} empty={(cats.data ?? []).length === 0} emptyTitle="Sem categorias" emptyText="Crie a primeira categoria.">
        <ul className="list-plain card-body">{(cats.data ?? []).map((c) => (
          <li key={c.id}><span className="grow">{c.name}{!c.active && <span className="badge" style={{ marginLeft: 8 }}>Inativa</span>}</span>
            <button className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: c.id, active: !c.active })}>{c.active ? 'Desativar' : 'Reativar'}</button></li>
        ))}</ul>
      </QueryState>
      <Modal open={open} onOpenChange={setOpen} title="Nova categoria" description="Categorias inativas somem do formulário, mas continuam nas sugestões antigas.">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) add.mutate(); }}>
          {add.error && <Alert tone="danger">{friendlyError(add.error)}</Alert>}
          <div className="field"><label htmlFor="cat-n">Nome</label><input id="cat-n" className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={name.trim().length < 2 || add.isPending}>Criar</button></div>
        </form>
      </Modal>
    </section>
  );
}

export function AdminSugestoesFila() {
  const [status, setStatus] = useState('abertas');
  const [cat, setCat] = useState('');
  const [who, setWho] = useState('');
  const [text, setText] = useState('');
  const q = useQuery({
    queryKey: ['admin-suggestions'],
    refetchInterval: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc('admin_suggestions'); if (error) throw error; return (data ?? []) as Row[]; },
  });
  const cats = useCategories(true);
  const staff = useStaff();
  const catName = Object.fromEntries((cats.data ?? []).map((c) => [c.id, c.name]));
  const rows = useMemo(() => {
    const t = text.trim().toLowerCase();
    return (q.data ?? []).filter((s) =>
      (status === 'todas' || (status === 'abertas' ? !isClosed(s.status) : s.status === status)) &&
      (!cat || s.category_id === cat) &&
      (!who || (who === 'none' ? !s.assignee_id : s.assignee_id === who)) &&
      (!t || `${s.number} ${s.title} ${s.franchise_name} ${s.author_name ?? ''}`.toLowerCase().includes(t)));
  }, [q.data, status, cat, who, text]);
  const fresh = (q.data ?? []).filter((s) => s.status === 'recebida').length;
  return (
    <>
      <PageHead title="Sugestões" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Sugestões' }]}
        desc="Triagem privada das sugestões da rede. Sem votação, ranking ou visibilidade entre franqueados." />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        {fresh > 0 && <Alert tone="info" title={`${fresh} sugestão(ões) aguardando triagem.`} />}
        <div className="card">
          <div className="card-body row">
            <label htmlFor="sg-t" className="sr-only">Buscar</label>
            <input id="sg-t" className="input" style={{ width: 'auto', minWidth: 180 }} placeholder="Buscar nº, título, franquia…" value={text} onChange={(e) => setText(e.target.value)} />
            <label htmlFor="sg-s" className="sr-only">Status</label>
            <select id="sg-s" className="select" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="abertas">Em aberto</option><option value="todas">Todas</option>{Object.entries(SUGG_STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <label htmlFor="sg-c" className="sr-only">Categoria</label>
            <select id="sg-c" className="select" style={{ width: 'auto' }} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas as categorias</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <label htmlFor="sg-w" className="sr-only">Responsável</label>
            <select id="sg-w" className="select" style={{ width: 'auto' }} value={who} onChange={(e) => setWho(e.target.value)}><option value="">Qualquer responsável</option><option value="none">Sem responsável</option>{(staff.data ?? []).map((s) => <option key={s.user_id} value={s.user_id}>{s.full_name ?? 'Sem nome'}</option>)}</select>
          </div>
          <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={rows.length === 0} emptyTitle="Nenhuma sugestão" emptyText="Nenhuma sugestão para os filtros escolhidos.">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Fila de sugestões">
              <table>
                <caption className="sr-only">Fila de sugestões</caption>
                <thead><tr><th scope="col">Nº</th><th scope="col">Título</th><th scope="col">Franquia</th><th scope="col">Status</th><th scope="col">Prioridade</th><th scope="col">Responsável</th><th scope="col">Atualizada</th></tr></thead>
                <tbody>{rows.map((s) => (
                  <tr key={s.id}>
                    <td>#{s.number}</td>
                    <td><Link to={`/admin/sugestoes/${s.id}`} style={{ fontWeight: 600 }}>{s.title}</Link><div className="xs muted">{catName[s.category_id] ?? ''}</div></td>
                    <td>{s.franchise_name}<div className="xs muted">{s.author_name ?? '—'}</div></td>
                    <td><SuggestionStatus s={s.status} /></td>
                    <td>{s.priority ? SUGG_PRIORITY[s.priority] : <span className="muted">—</span>}</td>
                    <td>{s.assignee_name ?? <span className="muted">—</span>}</td>
                    <td className="small">{fmtDateTime(s.updated_at)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </QueryState>
        </div>
        <Categories />
      </div>
    </>
  );
}

function StatusChange({ id, current }: { id: string; current: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('change_suggestion_status', { p_suggestion: id, p_status: to, p_reason: reason.trim() }); if (error) throw error; },
    onSuccess: async () => {
      setOpen(false); setReason(''); setTo('');
      await Promise.all([qc.invalidateQueries({ queryKey: ['suggestion', id] }), qc.invalidateQueries({ queryKey: ['suggestion-thread', id] }), qc.invalidateQueries({ queryKey: ['admin-suggestions'] })]);
    },
  });
  const valid = to && to !== current && reason.trim().length >= 5;
  return (
    <>
      <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>Alterar status</button>
      <Modal open={open} onOpenChange={setOpen} title="Alterar status" description="A justificativa é enviada ao autor junto com o novo status.">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) m.mutate(); }}>
          {m.error && <Alert tone="danger">{friendlyError(m.error)}</Alert>}
          <div className="field"><label htmlFor="st-to">Novo status</label>
            <select id="st-to" className="select" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Selecione…</option>
              {Object.entries(SUGG_STATUS).filter(([k]) => k !== current).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="st-r">Justificativa</label><textarea id="st-r" className="textarea" maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} /><span className="hint">Mínimo de 5 caracteres. O autor vê este texto.</span></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={!valid || m.isPending}>{m.isPending ? 'Salvando…' : 'Salvar status'}</button></div>
        </form>
      </Modal>
    </>
  );
}

export function AdminSugestao() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const staff = useStaff();
  const s = useQuery({
    queryKey: ['suggestion', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('suggestions').select('id,number,title,description,status,created_at,updated_at,status_changed_at,author_id,franchise_id,suggestion_categories(name),franchises(name)').eq('id', id).maybeSingle();
      if (error) throw error;
      return data as unknown as { id: string; number: number; title: string; description: string; status: string; created_at: string; status_changed_at: string; author_id: string;
        suggestion_categories: { name: string } | null; franchises: { name: string } | null } | null;
    },
  });
  const internal = useQuery({
    queryKey: ['suggestion-internal', id], enabled: !!s.data,
    queryFn: async () => { const { data, error } = await supabase.rpc('admin_suggestion_internal', { p_suggestion: id }); if (error) throw error; return data?.[0] ?? { priority: null, assignee_id: null }; },
  });
  const author = useQuery({
    queryKey: ['profile-name', s.data?.author_id], enabled: !!s.data,
    queryFn: async () => (await supabase.from('profiles').select('full_name').eq('id', s.data!.author_id).maybeSingle()).data?.full_name ?? null,
  });
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['suggestion-internal', id] }); await qc.invalidateQueries({ queryKey: ['admin-suggestions'] }); };
  const assign = useMutation({ mutationFn: async (u: string) => { const { error } = await supabase.rpc('assign_suggestion', { p_suggestion: id, p_assignee: (u || null) as unknown as string }); if (error) throw error; }, onSuccess: inv });
  const prio = useMutation({ mutationFn: async (p: string) => { const { error } = await supabase.rpc('set_suggestion_priority', { p_suggestion: id, p_priority: (p || null) as unknown as string }); if (error) throw error; }, onSuccess: inv });

  if (s.isPending) return <div className="card"><LoadingRows /></div>;
  if (!s.data) return <div className="card"><StateBox kind="forbidden" title="Sugestão indisponível" text="Ela não existe ou você não tem permissão para triar sugestões." /></div>;
  const d = s.data;
  return (
    <>
      <PageHead title={`#${d.number} · ${d.title}`} crumbs={[{ to: '/admin/sugestoes', label: 'Sugestões' }, { label: `#${d.number}` }]} />
      <div className="layout-main-aside">
        <section className="card card-pad stack" aria-label="Sugestão e histórico">
          <div className="stack-sm"><h2 style={{ fontSize: 'var(--text-md)' }}>Sugestão</h2><p className="small" style={{ whiteSpace: 'pre-wrap' }}>{d.description}</p></div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <SuggestionThread id={d.id} authorId={d.author_id} />
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <SuggestionReply id={d.id} staff />
        </section>
        <aside className="stack">
          <section className="card card-pad stack-sm">
            <div className="row-between"><SuggestionStatus s={d.status} /><StatusChange id={d.id} current={d.status} /></div>
            <p className="small"><strong>{d.franchises?.name}</strong> · {author.data ?? 'autor'}</p>
            <p className="small">{d.suggestion_categories?.name}</p>
            <p className="xs muted">Enviada em {fmtDateTime(d.created_at)} · status desde {fmtDateTime(d.status_changed_at)}</p>
          </section>
          <section className="card card-pad stack-sm" aria-labelledby="int-t">
            <h2 id="int-t" className="small" style={{ fontFamily: 'var(--font-body)', fontWeight: 600 }}>Triagem interna <span className="xs muted">(o autor não vê)</span></h2>
            {(assign.error || prio.error) && <Alert tone="danger">{friendlyError(assign.error ?? prio.error)}</Alert>}
            <div className="field"><label htmlFor="sg-a">Responsável</label>
              <select id="sg-a" className="select" value={internal.data?.assignee_id ?? ''} disabled={internal.isPending || assign.isPending} onChange={(e) => assign.mutate(e.target.value)}>
                <option value="">Sem responsável</option>{(staff.data ?? []).map((x) => <option key={x.user_id} value={x.user_id}>{x.full_name ?? 'Sem nome'}</option>)}
              </select></div>
            <div className="field"><label htmlFor="sg-p">Prioridade</label>
              <select id="sg-p" className="select" value={internal.data?.priority ?? ''} disabled={internal.isPending || prio.isPending} onChange={(e) => prio.mutate(e.target.value)}>
                <option value="">Não definida</option>{Object.entries(SUGG_PRIORITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
          </section>
        </aside>
      </div>
    </>
  );
}
