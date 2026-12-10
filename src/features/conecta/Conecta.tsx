import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDateTime } from '../../lib/format';
import { friendlyError } from '../../lib/errors';
import { Alert, LoadingRows, PageHead, StateBox } from '../../components/ui';
import FeedList from './FeedList';
import { fetchMyFeedReads, POST_TYPES, type FeedVersion } from './api';

export function ConectaLista() {
  return (
    <>
      <PageHead title="Boi Conecta" desc="Canal oficial da franqueadora. Somente leitura." />
      <section className="card" aria-label="Publicações"><FeedList limit={50} /></section>
    </>
  );
}

export function ConectaDetalhe() {
  const { id = '' } = useParams();
  const uid = useAuth().session?.user.id;
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['feed-post', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('feed_posts')
        .select('id,published_at,version:feed_post_versions!feed_posts_published_fk(id,title,body,post_type,cta_route,cta_label,must_read)')
        .eq('id', id).not('published_at', 'is', null).neq('status', 'archived').maybeSingle();
      if (error) throw error;
      return data as unknown as { id: string; published_at: string; version: FeedVersion | null } | null;
    },
  });
  const reads = useQuery({ queryKey: ['feed-reads', uid], enabled: !!uid, queryFn: () => fetchMyFeedReads(uid!) });
  const confirm = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('confirm_feed_read', { p_version: q.data!.version!.id }); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['feed-reads'] }),
  });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (!q.data?.version) return <div className="card"><StateBox kind="forbidden" title="Publicação indisponível" text="Esta publicação não existe ou não está liberada para você." /></div>;
  const v = q.data.version; const read = reads.data?.has(v.id);
  return (
    <>
      <PageHead title={v.title} crumbs={[{ to: '/portal/conecta', label: 'Boi Conecta' }, { label: v.title }]} desc={`${POST_TYPES[v.post_type] ?? v.post_type} · ${fmtDateTime(q.data.published_at)} · Franqueadora`} />
      <article className="card card-pad stack" style={{ maxWidth: 820 }}>
        <p style={{ whiteSpace: 'pre-wrap' }}>{v.body}</p>
        {v.cta_route && <Link to={v.cta_route} className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}>{v.cta_label || 'Abrir'}</Link>}
        {v.must_read && (read ? <Alert tone="success" title="Leitura confirmada." /> : (
          <>
            {confirm.error && <Alert tone="danger">{friendlyError(confirm.error)}</Alert>}
            <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={confirm.isPending} onClick={() => confirm.mutate()}><CheckCircle2 size={16} aria-hidden="true" />Confirmar leitura</button>
          </>
        ))}
      </article>
    </>
  );
}
