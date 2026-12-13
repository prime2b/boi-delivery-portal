import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { fmtDate, todaySP } from '../../../lib/format';
import { PageHead, QueryState } from '../../../components/ui';
import RequestThread from '../../galeria/RequestThread';
import { OPEN_STATUSES, REQUEST_KIND_LABEL, REQUEST_STATUS, RequestStatus } from '../../galeria/shared';
import '../../../styles/galeria.css';

type Row = { id: string; number: number; kind: string; title: string; status: string; deadline: string; created_at: string; franchises: { name: string } | null };
const FILTERS: [string, string][] = [['abertas', 'Abertas'], ['nova', 'Novas'], ['em_analise', 'Em análise'], ['aguardando_informacoes', 'Aguardando franquia'], ['em_producao', 'Em produção'], ['entregue', 'Entregues'], ['encerradas', 'Recusadas e canceladas'], ['', 'Todas']];

export function AdminSolicitacoes() {
  const [f, setF] = useState('abertas');
  const [term, setTerm] = useState('');
  const q = useQuery({
    queryKey: ['mreqs', 'admin'],
    queryFn: async () => {
      const { data, error } = await supabase.from('material_requests').select('id,number,kind,title,status,deadline,created_at,franchises(name)').order('created_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Row[];
    },
  });
  const today = todaySP();
  const all = useMemo(() => q.data ?? [], [q.data]);
  const late = (r: Row) => OPEN_STATUSES.includes(r.status) && r.deadline < today;
  const rows = useMemo(() => {
    const t = term.trim().toLowerCase();
    return all.filter((r) => (f === '' || (f === 'abertas' ? OPEN_STATUSES.includes(r.status) : f === 'encerradas' ? ['recusada', 'cancelada'].includes(r.status) : r.status === f))
      && (!t || `${r.title} ${r.number} ${r.franchises?.name ?? ''}`.toLowerCase().includes(t)))
      .sort((a, b) => (OPEN_STATUSES.includes(a.status) && OPEN_STATUSES.includes(b.status) ? a.deadline.localeCompare(b.deadline) : b.created_at.localeCompare(a.created_at)));
  }, [all, f, term]);
  const kpi: [string, number][] = [
    ['Novas', all.filter((r) => r.status === 'nova').length],
    ['Em produção', all.filter((r) => r.status === 'em_producao').length],
    ['Aguardando franquia', all.filter((r) => r.status === 'aguardando_informacoes').length],
    ['Prazo vencido', all.filter(late).length],
  ];
  return (
    <>
      <PageHead title="Solicitações de material" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Solicitações' }]} desc="Pedidos de arte, vídeo e material enviados pelas franquias. Os mais urgentes aparecem primeiro." />
      <div className="stack">
        <div className="req-kpis">{kpi.map(([l, n]) => <div key={l} className="card kpi"><span className="small muted">{l}</span><strong>{q.isPending ? '…' : n}</strong></div>)}</div>
        <div className="card">
          <div className="card-body stack-sm">
            <div className="search gal-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar solicitação" placeholder="Buscar por título, número ou franquia" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
            <div className="chips" role="group" aria-label="Filtrar por status">
              {FILTERS.map(([v, l]) => <button key={v} className="chip" aria-pressed={f === v} onClick={() => setF(v)}>{l}</button>)}
            </div>
          </div>
          <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={rows.length === 0} emptyTitle="Nenhuma solicitação aqui" emptyText="Nada encontrado com este filtro.">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Solicitações">
              <table>
                <caption className="sr-only">Solicitações de material</caption>
                <thead><tr><th scope="col">Pedido</th><th scope="col">Franquia</th><th scope="col">Tipo</th><th scope="col">Prazo</th><th scope="col">Status</th></tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link to={`/admin/solicitacoes/${r.id}`} style={{ fontWeight: 600 }}>#{r.number} · {r.title}</Link></td>
                    <td>{r.franchises?.name ?? '—'}</td>
                    <td>{REQUEST_KIND_LABEL[r.kind]}</td>
                    <td>{fmtDate(r.deadline)}{late(r) && <> <span className="badge badge-danger">Vencido</span></>}</td>
                    <td><RequestStatus s={r.status} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </QueryState>
        </div>
        <p className="xs muted">Legenda de status: {Object.values(REQUEST_STATUS).map((s) => s[0]).join(' · ')}.</p>
      </div>
    </>
  );
}

export function AdminSolicitacao() {
  const { id = '' } = useParams();
  return (
    <>
      <PageHead title="Solicitação de material" crumbs={[{ to: '/admin/solicitacoes', label: 'Solicitações' }, { label: 'Pedido' }]} />
      <RequestThread id={id} staff />
    </>
  );
}
