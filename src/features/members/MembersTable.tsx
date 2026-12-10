import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '../../lib/errors';
import { fmtDate } from '../../lib/format';
import { Alert, Modal, StatusBadge } from '../../components/ui';
import { setMembershipStatus, type Member } from './api';

type Action = { member: Member; status: 'active' | 'suspended' | 'revoked' };
const verb = { active: 'Reativar', suspended: 'Suspender', revoked: 'Revogar' };

export default function MembersTable({ rows, showFranchise }: { rows: Member[]; showFranchise?: boolean }) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<Action | null>(null);
  const m = useMutation({
    mutationFn: (a: Action) => setMembershipStatus(a.member.membership_id, a.status),
    onSuccess: async () => { setPending(null); await qc.invalidateQueries({ queryKey: ['members'] }); },
  });

  return (
    <>
      {m.error && <div className="card-body"><Alert tone="danger">{friendlyError(m.error)}</Alert></div>}
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Membros">
        <table>
          <caption className="sr-only">Membros e convites</caption>
          <thead><tr><th scope="col">Pessoa</th>{showFranchise && <th scope="col">Franquia</th>}<th scope="col">Papel</th><th scope="col">Status</th><th scope="col">Desde</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.membership_id}>
                <td><div style={{ fontWeight: 600 }}>{r.full_name || '—'}</div><div className="xs muted">{r.email}</div></td>
                {showFranchise && <td>{r.franchise_name ?? 'Franqueadora'}</td>}
                <td>{r.role_name}</td>
                <td><StatusBadge status={r.status} />{r.status === 'pending' && r.invitation_expires_at && <div className="xs muted">expira {fmtDate(r.invitation_expires_at)}</div>}</td>
                <td>{fmtDate(r.activated_at ?? r.created_at)}</td>
                <td>
                  {r.can_manage && r.status !== 'revoked' && (
                    <div className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
                      {r.status === 'active' && <button className="btn btn-ghost btn-sm" onClick={() => setPending({ member: r, status: 'suspended' })}>Suspender</button>}
                      {r.status === 'suspended' && <button className="btn btn-ghost btn-sm" onClick={() => setPending({ member: r, status: 'active' })}>Reativar</button>}
                      <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setPending({ member: r, status: 'revoked' })}>Revogar</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={!!pending} onOpenChange={(o) => !o && setPending(null)} title={pending ? `${verb[pending.status]} acesso` : ''}
        description={pending ? `${pending.member.full_name || pending.member.email} · ${pending.member.role_name}${pending.member.franchise_name ? ` · ${pending.member.franchise_name}` : ''}` : undefined}>
        {pending && (
          <div className="stack">
            {pending.status === 'revoked'
              ? <Alert tone="warning" title="Ação definitiva.">O acesso é encerrado imediatamente, inclusive em sessões abertas. Para voltar, será necessário um novo convite.</Alert>
              : pending.status === 'suspended'
                ? <Alert tone="info">O acesso fica bloqueado imediatamente até ser reativado.</Alert>
                : <Alert tone="info">O acesso volta a funcionar imediatamente.</Alert>}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setPending(null)}>Cancelar</button>
              <button className={`btn ${pending.status === 'revoked' ? 'btn-danger' : 'btn-primary'}`} disabled={m.isPending} onClick={() => m.mutate(pending)}>{m.isPending ? 'Aplicando…' : verb[pending.status]}</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
