import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pin } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDateTime } from '../../lib/format';
import { friendlyError } from '../../lib/errors';
import { Alert, LoadingRows, StateBox } from '../../components/ui';
import { fetchFeed, fetchMyFeedReads, POST_TYPES } from './api';

// Feed oficial e unilateral: sem curtidas, comentários ou publicações de franqueados.
export default function FeedList({ limit = 20, compact }: { limit?: number; compact?: boolean }) {
  const uid = useAuth().session?.user.id;
  const qc = useQueryClient();
  const feed = useQuery({ queryKey: ['feed', uid, limit], queryFn: () => fetchFeed(limit) });
  const reads = useQuery({ queryKey: ['feed-reads', uid], enabled: !!uid, queryFn: () => fetchMyFeedReads(uid!) });
  const confirm = useMutation({
    mutationFn: async (versionId: string) => { const { error } = await supabase.rpc('confirm_feed_read', { p_version: versionId }); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['feed-reads'] }),
  });

  if (feed.isPending) return <LoadingRows rows={3} label="Carregando o feed" />;
  if (feed.error) return <StateBox kind="error" title="Feed indisponível" text="Não foi possível carregar as publicações." action={<button className="btn btn-secondary" onClick={() => feed.refetch()}>Tentar novamente</button>} />;
  if ((feed.data ?? []).length === 0) return <StateBox kind="empty" title="Nenhuma publicação ainda" text="Os comunicados oficiais da franqueadora aparecerão aqui." />;
  return (
    <div className="card-body" style={{ paddingTop: 0, paddingBottom: 0 }}>
      {confirm.error && <div style={{ paddingTop: 12 }}><Alert tone="danger">{friendlyError(confirm.error)}</Alert></div>}
      {feed.data!.map((p) => {
        const read = reads.data?.has(p.version.id);
        return (
          <article key={p.id} className="feed-item" style={{ gridTemplateColumns: 'minmax(0,1fr)' }} aria-labelledby={`post-${p.id}`}>
            <div className="stack-sm">
              <div className="row" style={{ gap: 6 }}>
                {p.pinned && <span className="badge badge-brand"><Pin size={12} aria-hidden="true" />Fixado</span>}
                <span className="badge">{POST_TYPES[p.version.post_type] ?? p.version.post_type}</span>
                {p.version.must_read && <span className={`badge ${read ? 'badge-success' : 'badge-warning'}`}>{read ? 'Leitura confirmada' : 'Leitura obrigatória'}</span>}
                <span className="xs muted">{fmtDateTime(p.published_at)} · Franqueadora</span>
              </div>
              <h3 id={`post-${p.id}`} style={{ fontSize: 'var(--text-md)' }}><Link to={`/portal/conecta/${p.id}`}>{p.version.title}</Link></h3>
              <p className="small muted" style={compact ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : { whiteSpace: 'pre-wrap' }}>{p.version.body}</p>
              <div className="row">
                {p.version.cta_route && <Link to={p.version.cta_route} className="btn btn-secondary btn-sm">{p.version.cta_label || 'Abrir'}</Link>}
                {p.version.must_read && !read && <button className="btn btn-primary btn-sm" disabled={confirm.isPending} onClick={() => confirm.mutate(p.version.id)}>Confirmar leitura</button>}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
