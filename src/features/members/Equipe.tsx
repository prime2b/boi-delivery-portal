import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../lib/auth';
import { PageHead, QueryState, StateBox } from '../../components/ui';
import { listMembers } from './api';
import MembersTable from './MembersTable';
import InviteDialog from './InviteDialog';

// Titular administra a equipe local (somente colaboradores, sem elevar privilégios).
export default function Equipe() {
  const auth = useAuth();
  const mine = auth.active.find((m) => m.role_scope === 'franchise' && m.permissions.includes('team.manage'));
  const q = useQuery({ queryKey: ['members', mine?.franchise_id], enabled: !!mine, queryFn: () => listMembers(mine!.franchise_id) });

  if (!mine) return <><PageHead title="Equipe" /><div className="card"><StateBox kind="forbidden" title="Sem permissão" text="Somente o titular da franquia administra a equipe local." /></div></>;
  return (
    <>
      <PageHead title="Equipe da franquia" desc={`${mine.franchise_name} · convide colaboradores e controle os acessos.`}
        actions={<InviteDialog roles={[{ key: 'equipe', name: 'Colaborador local', scope: 'franchise' }]} fixedFranchise={{ id: mine.franchise_id!, name: mine.franchise_name ?? '' }} label="Convidar colaborador" />} />
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhum membro" emptyText="Convide colaboradores da sua equipe local.">
          <MembersTable rows={q.data ?? []} />
        </QueryState>
      </div>
    </>
  );
}
