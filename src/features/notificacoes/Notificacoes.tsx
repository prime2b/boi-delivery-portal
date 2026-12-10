import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDateTime } from '../../lib/format';
import { friendlyError } from '../../lib/errors';
import { Alert, PageHead, QueryState } from '../../components/ui';

const PAGE = 20;

export default function Notificacoes() {
  const qc = useQueryClient();
  const uid = useAuth().session?.user.id;
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const q = useQuery({
    queryKey: ['notifications', uid, onlyUnread, limit],
    queryFn: async () => {
      let req = supabase.from('notifications').select('id,title,body,deep_link,created_at,read_at', { count: 'exact' }).order('created_at', { ascending: false }).range(0, limit - 1);
      if (onlyUnread) req = req.is('read_at', null);
      const { data, error, count } = await req;
      if (error) throw error;
      return { rows: data, count: count ?? 0 };
    },
  });
  const invalidate = () => { void qc.invalidateQueries({ queryKey: ['notifications'] }); void qc.invalidateQueries({ queryKey: ['notifications-unread'] }); void qc.invalidateQueries({ queryKey: ['home-notifications'] }); };
  const markOne = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id); if (error) throw error; },
    onSuccess: invalidate,
  });
  const markAll = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('mark_all_notifications_read'); if (error) throw error; },
    onSuccess: invalidate,
  });
  const rows = q.data?.rows ?? [];

  return (
    <>
      <PageHead title="Notificações" actions={<>
        <button className="chip" aria-pressed={onlyUnread} onClick={() => setOnlyUnread((o) => !o)}>Somente não lidas</button>
        <button className="btn btn-secondary" onClick={() => markAll.mutate()} disabled={markAll.isPending}>Marcar todas como lidas</button>
      </>} />
      {(markAll.error || markOne.error) && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(markAll.error ?? markOne.error)}</Alert></div>}
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={rows.length === 0}
          emptyTitle={onlyUnread ? 'Nenhuma notificação não lida' : 'Nenhuma notificação'} emptyText="Avisos da franqueadora e do sistema aparecerão aqui.">
          <ul className="list-plain" style={{ padding: '0 20px' }}>
            {rows.map((n) => (
              <li key={n.id}>
                <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, flex: 'none', background: n.read_at ? 'var(--border)' : 'var(--brand-primary)' }} />
                <span className="grow">
                  {n.deep_link ? <Link to={n.deep_link} style={{ fontWeight: n.read_at ? 400 : 700 }} onClick={() => !n.read_at && markOne.mutate(n.id)}>{n.title}</Link> : <span style={{ fontWeight: n.read_at ? 400 : 700 }}>{n.title}</span>}
                  {n.body && <span className="small muted" style={{ display: 'block' }}>{n.body}</span>}
                  <span className="xs muted" style={{ display: 'block' }}>{fmtDateTime(n.created_at)} · {n.read_at ? 'lida' : 'não lida'}</span>
                </span>
                {!n.read_at && <button className="btn btn-ghost btn-sm" onClick={() => markOne.mutate(n.id)}>Marcar como lida</button>}
              </li>
            ))}
          </ul>
          {(q.data?.count ?? 0) > rows.length && <div className="card-body"><button className="btn btn-secondary btn-sm" onClick={() => setLimit((l) => l + PAGE)}>Carregar mais</button></div>}
        </QueryState>
      </div>
    </>
  );
}
