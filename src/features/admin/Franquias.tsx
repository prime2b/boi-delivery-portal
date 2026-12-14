import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight, Plus, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { useAuth } from '../../lib/auth';
import { fmtDate } from '../../lib/format';
import { Alert, PageHead, QueryState, StatusBadge } from '../../components/ui';
import { listMembers } from '../members/api';
import { FranchiseAvatar } from './franquias/logo';

type Row = { id: string; name: string; logo_path: string | null; city: string | null; state: string | null; status: string; region_id: string | null; activated_on: string | null; regions: { name: string } | null; franchise_territories: { territory_id: string }[] };
const FILTERS = [['all', 'Todas'], ['active', 'Ativas'], ['no-titular', 'Sem titular'], ['inactive', 'Suspensas e encerradas']] as const;
type Filter = (typeof FILTERS)[number][0];
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export default function Franquias() {
  const auth = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [regionName, setRegionName] = useState('');
  const canCreate = auth.can('network.manage');
  const list = useQuery({ queryKey: ['franchises', 'list'], queryFn: async () => { const { data, error } = await supabase.from('franchises').select('id,name,logo_path,city,state,status,region_id,activated_on,regions(name),franchise_territories(territory_id)').order('name'); if (error) throw error; return data as unknown as Row[]; } });
  const members = useQuery({ queryKey: ['members', 'all'], queryFn: () => listMembers() });
  const regions = useQuery({ queryKey: ['regions'], queryFn: async () => { const { data, error } = await supabase.from('regions').select('id,name').order('name'); if (error) throw error; return data; } });
  const addRegion = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('regions').insert({ name: regionName.trim() }); if (error) throw error; },
    onSuccess: async () => { setRegionName(''); await qc.invalidateQueries({ queryKey: ['regions'] }); },
  });

  const titular = useMemo(() => {
    const m = new Map<string, { label: string; pending: boolean }>();
    for (const x of members.data ?? []) {
      if (x.role_key !== 'titular' || !x.franchise_id) continue;
      if (x.status === 'active') m.set(x.franchise_id, { label: x.full_name ?? x.email, pending: false });
      else if (x.invitation_status === 'pending' && !m.has(x.franchise_id)) m.set(x.franchise_id, { label: x.full_name ?? x.email, pending: true });
    }
    return m;
  }, [members.data]);
  const all = list.data ?? [];
  const hasTitular = (f: Row) => titular.has(f.id);
  const counts = {
    all: all.length, active: all.filter((f) => f.status === 'active').length,
    'no-titular': members.data ? all.filter((f) => f.status === 'active' && !hasTitular(f)).length : 0,
    inactive: all.filter((f) => f.status !== 'active').length,
  };
  const rows = all.filter((f) => {
    if (filter === 'active' && f.status !== 'active') return false;
    if (filter === 'inactive' && f.status === 'active') return false;
    if (filter === 'no-titular' && !(f.status === 'active' && !hasTitular(f))) return false;
    const nq = fold(q.trim());
    return !nq || fold(`${f.name} ${f.city ?? ''} ${f.state ?? ''} ${f.regions?.name ?? ''}`).includes(nq);
  });
  const withoutTerritory = all.filter((f) => f.status === 'active' && f.franchise_territories.length === 0).length;

  return (
    <>
      <PageHead title="Franquias" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Franquias' }]} desc="Cadastro da rede: dados, território, equipe e situação de cada franquia."
        actions={canCreate ? <Link to="/admin/franquias/nova" className="btn btn-primary"><Plus size={16} aria-hidden="true" />Nova franquia</Link> : undefined} />

      <div className="fl-kpis" aria-label="Resumo da rede">
        <div className="card fl-kpi"><span>Franquias</span><strong>{counts.all}</strong><small>{counts.active} ativa{counts.active === 1 ? '' : 's'}</small></div>
        <div className={`card fl-kpi${counts['no-titular'] ? ' warn' : ''}`}><span>Sem titular</span><strong>{counts['no-titular']}</strong><small>ativas sem ninguém com acesso</small></div>
        <div className={`card fl-kpi${withoutTerritory ? ' warn' : ''}`}><span>Sem território</span><strong>{withoutTerritory}</strong><small>ativas sem área de atuação</small></div>
        <div className="card fl-kpi"><span>Regiões</span><strong>{(regions.data ?? []).length}</strong><small>na rede</small></div>
      </div>

      <div className="layout-main-aside">
        <div className="card">
          <div className="fl-toolbar">
            <div className="fl-search"><Search size={16} aria-hidden="true" /><label htmlFor="fl-busca" className="sr-only">Buscar franquia</label>
              <input id="fl-busca" className="input" placeholder="Buscar por nome, cidade ou região" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="fl-filter" role="group" aria-label="Filtrar por situação">
              {FILTERS.map(([k, label]) => <button key={k} type="button" className="fl-chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}<b>{counts[k]}</b></button>)}
            </div>
          </div>
          <QueryState isPending={list.isPending} error={list.error} onRetry={() => void list.refetch()} empty={all.length === 0} emptyTitle="Nenhuma franquia cadastrada" emptyText={canCreate ? 'Use “Nova franquia” para cadastrar a primeira.' : 'Ainda não há franquias na rede.'}>
            {rows.length === 0 ? <div className="card-body"><p className="muted small" role="status">Nenhuma franquia encontrada com esse filtro.</p></div> : (
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Franquias">
                <table>
                  <caption className="sr-only">Franquias da rede</caption>
                  <thead><tr><th scope="col">Franquia</th><th scope="col">Região</th><th scope="col">Titular</th><th scope="col">Territórios</th><th scope="col">Status</th><th scope="col">Ativação</th><th scope="col"><span className="sr-only">Abrir</span></th></tr></thead>
                  <tbody>{rows.map((f) => {
                    const t = titular.get(f.id);
                    return (
                      <tr key={f.id} className="fl-row">
                        <td><div className="fl-name"><FranchiseAvatar name={f.name} logoPath={f.logo_path} size="sm" /><div><Link to={`/admin/franquias/${f.id}`}>{f.name}</Link><div className="xs muted">{[f.city, f.state].filter(Boolean).join('/') || '—'}</div></div></div></td>
                        <td>{f.regions?.name ?? '—'}</td>
                        <td>{!members.data ? '…' : t ? <span className="small">{t.label}{t.pending && <span className="badge badge-info" style={{ marginLeft: 6 }}>Convite pendente</span>}</span> : f.status === 'active' ? <span className="fl-warn"><AlertTriangle size={13} aria-hidden="true" />Sem titular</span> : '—'}</td>
                        <td>{f.franchise_territories.length || <span className="muted">0</span>}</td>
                        <td><StatusBadge status={f.status} /></td>
                        <td>{fmtDate(f.activated_on)}</td>
                        <td aria-hidden="true"><Link to={`/admin/franquias/${f.id}`} className="icon-btn" tabIndex={-1}><ChevronRight size={18} /></Link></td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
            )}
          </QueryState>
        </div>
        {canCreate && (
          <aside className="card card-pad stack-sm" aria-labelledby="regioes">
            <h2 id="regioes" style={{ fontSize: 'var(--text-md)' }}>Regiões</h2>
            {addRegion.error && <Alert tone="danger">{friendlyError(addRegion.error)}</Alert>}
            <ul className="list-plain">{(regions.data ?? []).map((r) => <li key={r.id}>{r.name}</li>)}{regions.data?.length === 0 && <li className="muted">Nenhuma região.</li>}</ul>
            <form className="row" onSubmit={(e) => { e.preventDefault(); if (regionName.trim().length >= 2) addRegion.mutate(); }}>
              <label htmlFor="nova-regiao" className="sr-only">Nova região</label>
              <input id="nova-regiao" className="input grow" placeholder="Nova região" value={regionName} onChange={(e) => setRegionName(e.target.value)} />
              <button className="btn btn-secondary" disabled={addRegion.isPending || regionName.trim().length < 2}>Adicionar</button>
            </form>
          </aside>
        )}
      </div>
    </>
  );
}
