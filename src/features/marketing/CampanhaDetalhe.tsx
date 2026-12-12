import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Copy, Download, FileText, Wand2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDate } from '../../lib/format';
import { downloadPrivate, fmtSize } from '../../lib/storage';
import { Alert, LoadingRows, PageHead, StateBox } from '../../components/ui';
import Favorite from '../../components/Favorite';
import { useSignedUrl } from '../home/useSignedUrl';

type Asset = { id: string; title: string; format: string | null; storage_path: string; file_name: string; mime: string; size_bytes: number; position: number };

function AssetCard({ a }: { a: Asset }) {
  const preview = useSignedUrl('campaigns', a.mime.startsWith('image/') ? a.storage_path : null);
  const dl = useMutation({ mutationFn: () => downloadPrivate('campaigns', a.storage_path, a.file_name, { type: 'campaign_asset', id: a.id }) });
  return (
    <article className="card media-card">
      {a.mime.startsWith('image/') ? (preview.data ? <img className="thumb" src={preview.data} alt={`Prévia: ${a.title}`} loading="lazy" /> : <div className="thumb" />)
        : <div className="thumb" style={{ display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}><FileText size={32} aria-hidden="true" /></div>}
      <div className="card-body">
        <strong className="small">{a.title}</strong>
        <span className="xs muted">{a.format ?? a.mime} · {fmtSize(a.size_bytes)}</span>
        {dl.error && <Alert tone="danger">{friendlyError(dl.error)}</Alert>}
        <button className="btn btn-secondary btn-sm" style={{ marginTop: 'auto', alignSelf: 'flex-start' }} onClick={() => dl.mutate()} disabled={dl.isPending}><Download size={14} aria-hidden="true" />Baixar</button>
      </div>
    </article>
  );
}

export default function CampanhaDetalhe() {
  const { id = '' } = useParams();
  const [copied, setCopied] = useState(false);
  const q = useQuery({
    queryKey: ['portal-campaign', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('campaigns').select('id,title,description,audience_type,objective,instructions,captions,starts_at,ends_at,campaign_assets(id,title,format,storage_path,file_name,mime,size_bytes,position)')
        .eq('id', id).eq('status', 'published').maybeSingle();
      if (error) throw error;
      return data as (Record<string, string | null> & { campaign_assets: Asset[] }) | null;
    },
  });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (!q.data) return <div className="card"><StateBox kind="forbidden" title="Campanha indisponível" text="Esta campanha não existe, saiu de vigência ou não está liberada para você." /></div>;
  const c = q.data;
  const assets = [...c.campaign_assets].sort((a, b) => a.position - b.position);
  return (
    <>
      <PageHead title={c.title!} crumbs={[{ to: '/portal/marketing', label: 'Marketing' }, { label: c.title! }]} desc={`${c.audience_type === 'institucional' ? 'Institucional' : c.audience_type} · ${c.ends_at ? `vigente até ${fmtDate(c.ends_at)}` : 'sem prazo de vigência'}`}
        actions={<Favorite type="campaign" id={c.id!} label={c.title!} />} />
      <div className="layout-main-aside">
        <div className="stack">
          {c.description && <p>{c.description}</p>}
          <h2 style={{ fontSize: 'var(--text-lg)' }}>Peças</h2>
          <div className="grid grid-auto">{assets.map((a) => <AssetCard key={a.id} a={a} />)}</div>
        </div>
        <aside className="stack">
          {c.objective && <section className="card card-pad stack-sm"><h2 style={{ fontSize: 'var(--text-md)' }}>Objetivo</h2><p className="small">{c.objective}</p></section>}
          {c.instructions && <section className="card card-pad stack-sm"><h2 style={{ fontSize: 'var(--text-md)' }}>Como usar</h2><p className="small" style={{ whiteSpace: 'pre-wrap' }}>{c.instructions}</p></section>}
          {c.captions && (
            <section className="card card-pad stack-sm">
              <div className="row-between"><h2 style={{ fontSize: 'var(--text-md)' }}>Legendas sugeridas</h2>
                <button className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(c.captions!).then(() => setCopied(true)); }}><Copy size={14} aria-hidden="true" />{copied ? 'Copiado' : 'Copiar'}</button></div>
              <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{c.captions}</p>
            </section>
          )}
          <StudioTemplates campaignId={c.id!} />
        </aside>
      </div>
    </>
  );
}

// Templates oficiais desta campanha liberados para o usuário (RLS decide a visibilidade).
function StudioTemplates({ campaignId }: { campaignId: string }) {
  const auth = useAuth();
  const canStudio = auth.active.some((m) => m.permissions.includes('studio.create'));
  const q = useQuery({
    queryKey: ['campaign-templates', campaignId], enabled: canStudio,
    queryFn: async () => (await supabase.from('templates').select('id,title').eq('campaign_id', campaignId).eq('status', 'published')).data ?? [],
  });
  if (!canStudio || !q.data?.length) return null;
  return (
    <section className="card card-pad stack-sm">
      <h2 style={{ fontSize: 'var(--text-md)' }}>Personalizar no Studio</h2>
      <p className="small">{q.data.length === 1 ? 'Há 1 template oficial' : `Há ${q.data.length} templates oficiais`} desta campanha com campos editáveis.</p>
      <Link className="btn btn-primary" to={`/portal/studio?campanha=${campaignId}`}><Wand2 size={16} aria-hidden="true" />Abrir no Studio</Link>
    </section>
  );
}
