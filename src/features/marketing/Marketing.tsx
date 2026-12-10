import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Megaphone } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDate } from '../../lib/format';
import { Alert, PageHead, QueryState } from '../../components/ui';
import Favorite, { useFavorites } from '../../components/Favorite';
import { useSignedUrl } from '../home/useSignedUrl';

type Campaign = { id: string; title: string; description: string | null; audience_type: string; ends_at: string | null; campaign_assets: { storage_path: string; mime: string; position: number }[] };
const FILTERS = [['', 'Todas'], ['B2C', 'B2C'], ['B2B', 'B2B'], ['institucional', 'Institucional / franquia']] as const;

function Cover({ c }: { c: Campaign }) {
  const img = [...c.campaign_assets].sort((a, b) => a.position - b.position).find((a) => a.mime.startsWith('image/'));
  const url = useSignedUrl('campaigns', img?.storage_path);
  return url.data ? <img className="thumb" src={url.data} alt="" loading="lazy" /> : <div className="thumb" style={{ display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}><Megaphone size={32} aria-hidden="true" /></div>;
}

export default function Marketing() {
  const uid = useAuth().session?.user.id;
  const [f, setF] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const favs = useFavorites('campaign');
  // RLS: campanhas publicadas, vigentes e da audiência do usuário.
  const q = useQuery({
    queryKey: ['portal-campaigns', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('campaigns').select('id,title,description,audience_type,ends_at,campaign_assets(storage_path,mime,position)')
        .eq('status', 'published').order('published_at', { ascending: false });
      if (error) throw error;
      return data as Campaign[];
    },
  });
  const list = (q.data ?? []).filter((c) => (!f || c.audience_type === f) && (!onlyFav || favs.data?.has(c.id)));

  return (
    <>
      <PageHead title="Central de Marketing" desc="Campanhas e peças oficiais da franqueadora, liberadas para a sua região." />
      <div className="stack">
        <div className="row">
          <div className="chips" role="group" aria-label="Filtrar por público">
            {FILTERS.map(([v, l]) => <button key={v} className="chip" aria-pressed={f === v} onClick={() => setF(v)}>{l}</button>)}
          </div>
          <button className="chip" aria-pressed={onlyFav} onClick={() => setOnlyFav((v) => !v)}>Somente favoritas</button>
        </div>
        {f === 'institucional' && <Alert tone="warning" title="Material institucional.">Valores e condições comerciais de apresentações não substituem a documentação oficial vigente.</Alert>}
        <div className="card" style={{ background: 'transparent', border: 0, boxShadow: 'none' }}>
          <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={list.length === 0} emptyTitle="Nenhuma campanha disponível" emptyText="Quando a franqueadora publicar campanhas para a sua região, elas aparecem aqui.">
            <div className="grid grid-auto">
              {list.map((c) => (
                <article key={c.id} className="card media-card" aria-labelledby={`camp-${c.id}`}>
                  <Cover c={c} />
                  <div className="card-body">
                    <span className={`badge ${c.audience_type === 'B2B' ? 'badge-info' : c.audience_type === 'B2C' ? 'badge-brand' : ''}`} style={{ alignSelf: 'flex-start' }}>{c.audience_type === 'institucional' ? 'Institucional' : c.audience_type}</span>
                    <h3 id={`camp-${c.id}`} style={{ fontSize: 'var(--text-md)' }}><Link to={`/portal/marketing/${c.id}`}>{c.title}</Link></h3>
                    <p className="xs muted">{c.campaign_assets.length} peça(s) · {c.ends_at ? `até ${fmtDate(c.ends_at)}` : 'sem prazo'}</p>
                    <div className="row" style={{ marginTop: 'auto', justifyContent: 'space-between' }}>
                      <Link to={`/portal/marketing/${c.id}`} className="btn btn-secondary btn-sm">Ver peças</Link>
                      <Favorite type="campaign" id={c.id} label={c.title} />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </QueryState>
        </div>
      </div>
    </>
  );
}
