import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { fmtDateTime } from '../../lib/format';
import { PageHead, QueryState } from '../../components/ui';

const PAGE = 50;
const ENTITIES = ['', 'franchises', 'memberships', 'invitations', 'territories', 'franchise_territories', 'banners', 'content_audiences'];
const ACTIONS: Record<string, string> = { insert: 'Criação', update: 'Alteração', delete: 'Remoção' };

export default function Auditoria() {
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ['audit', entity, page],
    queryFn: async () => {
      let req = supabase.from('audit_logs').select('id,actor_id,action,entity,entity_id,summary,created_at', { count: 'exact' }).order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      if (entity) req = req.eq('entity', entity);
      const { data, error, count } = await req;
      if (error) throw error;
      const actors = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))] as string[];
      const names = actors.length ? (await supabase.from('profiles').select('id,full_name').in('id', actors)).data ?? [] : [];
      return { rows: data ?? [], count: count ?? 0, names: Object.fromEntries(names.map((n) => [n.id, n.full_name])) as Record<string, string | null> };
    },
  });
  const total = q.data?.count ?? 0;

  return (
    <>
      <PageHead title="Auditoria" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Auditoria' }]} desc="Trilha de ações sensíveis. Registros imutáveis, sem segredos." />
      <div className="card">
        <div className="card-body row">
          <label htmlFor="a-ent" className="small">Entidade</label>
          <select id="a-ent" className="select" style={{ width: 'auto' }} value={entity} onChange={(e) => { setEntity(e.target.value); setPage(0); }}>
            {ENTITIES.map((e) => <option key={e} value={e}>{e || 'Todas'}</option>)}
          </select>
          <span className="xs muted" style={{ marginLeft: 'auto' }}>{total} registro(s)</span>
        </div>
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data?.rows ?? []).length === 0} emptyTitle="Sem registros" emptyText="Nenhuma ação registrada para o filtro.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Registros de auditoria">
            <table>
              <caption className="sr-only">Registros de auditoria</caption>
              <thead><tr><th scope="col">Quando</th><th scope="col">Quem</th><th scope="col">Ação</th><th scope="col">Entidade</th><th scope="col">Detalhes</th></tr></thead>
              <tbody>{(q.data?.rows ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.created_at)}</td>
                  <td className="small">{r.actor_id ? (q.data!.names[r.actor_id] ?? 'Usuário') : 'Sistema'}</td>
                  <td><span className="badge">{ACTIONS[r.action] ?? r.action}</span></td>
                  <td className="small">{r.entity}</td>
                  <td><details><summary className="small" style={{ cursor: 'pointer' }}>ver</summary><pre className="xs" style={{ whiteSpace: 'pre-wrap', maxWidth: 520, margin: 0 }}>{JSON.stringify(r.summary, null, 2)}</pre></details></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="card-body row-between">
            <button className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Anterior</button>
            <span className="xs muted">Página {page + 1} de {Math.max(1, Math.ceil(total / PAGE))}</span>
            <button className="btn btn-secondary btn-sm" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>Próxima</button>
          </div>
        </QueryState>
      </div>
    </>
  );
}
