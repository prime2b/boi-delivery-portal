import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { PageHead, QueryState } from '../../components/ui';
import { listMembers } from './api';
import MembersTable from './MembersTable';
import InviteDialog, { type RoleOption } from './InviteDialog';

export default function Usuarios() {
  const [franchise, setFranchise] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const members = useQuery({ queryKey: ['members', 'all'], queryFn: () => listMembers(null) });
  const franchises = useQuery({ queryKey: ['franchises-options'], queryFn: async () => { const { data, error } = await supabase.from('franchises').select('id,name').eq('status', 'active').order('name'); if (error) throw error; return data; } });
  const roles = useQuery({ queryKey: ['roles'], queryFn: async () => { const { data, error } = await supabase.from('roles').select('key,name,scope').order('rank'); if (error) throw error; return data as RoleOption[]; } });
  // A interface lista todos; o servidor (can_manage_role) recusa papéis acima do permitido.
  const rows = useMemo(() => (members.data ?? []).filter((m) =>
    (!franchise || (franchise === 'rede' ? m.franchise_id === null : m.franchise_id === franchise)) &&
    (!status || m.status === status) &&
    (!q || `${m.full_name ?? ''} ${m.email}`.toLowerCase().includes(q.toLowerCase()))), [members.data, franchise, status, q]);

  return (
    <>
      <PageHead title="Usuários e convites" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Usuários' }]} desc="Vínculos com a franqueadora e com as franquias. Revogação tem efeito imediato."
        actions={roles.data && <InviteDialog roles={roles.data} franchises={franchises.data ?? []} />} />
      <div className="card">
        <div className="card-body row">
          <div className="field grow" style={{ maxWidth: 320 }}><label htmlFor="u-q" className="sr-only">Buscar</label><input id="u-q" className="input" type="search" placeholder="Buscar por nome ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="field"><label htmlFor="u-f" className="sr-only">Franquia</label>
            <select id="u-f" className="select" value={franchise} onChange={(e) => setFranchise(e.target.value)} style={{ width: 'auto' }}>
              <option value="">Todas as franquias</option><option value="rede">Franqueadora</option>
              {(franchises.data ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select></div>
          <div className="field"><label htmlFor="u-s" className="sr-only">Status</label>
            <select id="u-s" className="select" value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }}>
              <option value="">Todos os status</option><option value="active">Ativos</option><option value="pending">Convite pendente</option><option value="suspended">Suspensos</option><option value="revoked">Revogados</option>
            </select></div>
        </div>
        <QueryState isPending={members.isPending} error={members.error} onRetry={() => members.refetch()} empty={rows.length === 0} emptyTitle="Nenhum usuário encontrado" emptyText="Ajuste os filtros ou convide alguém.">
          <MembersTable rows={rows} showFranchise />
        </QueryState>
      </div>
    </>
  );
}
