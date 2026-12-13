import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Film, Play, Search, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { downloadPrivate, fmtSize } from '../../lib/storage';
import { Alert, Modal, PageHead, QueryState } from '../../components/ui';
import Favorite, { useFavorites } from '../../components/Favorite';
import { useSignedUrl } from '../home/useSignedUrl';
import { CATEGORIES, CATEGORY_LABEL, KINDS, KIND_LABEL, KindIcon, isNew } from './shared';
import '../../styles/galeria.css';

export type GalleryItem = {
  id: string; title: string; description: string | null; category: string; tags: string[]; format: string | null; storage_path: string;
  poster_path: string | null; file_name: string; mime: string; size_bytes: number; kind: string; published_at: string | null;
};
export const GALLERY_COLUMNS = 'id,title,description,category,tags,format,storage_path,poster_path,file_name,mime,size_bytes,kind,published_at';
const PAGE = 24;

export function Thumb({ item, bucket = 'gallery' }: { item: GalleryItem; bucket?: string }) {
  const path = item.kind === 'image' ? item.storage_path : item.poster_path;
  const url = useSignedUrl(bucket, path);
  return (
    <div className="gal-thumb" data-kind={item.kind}>
      {url.data ? <img src={url.data} alt="" loading="lazy" /> : <span className="gal-ph"><KindIcon kind={item.kind} size={34} /></span>}
      {item.kind === 'video' && <span className="gal-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span>}
    </div>
  );
}

function Viewer({ item, onClose }: { item: GalleryItem; onClose: () => void }) {
  const file = useSignedUrl('gallery', item.kind === 'document' ? null : item.storage_path);
  const poster = useSignedUrl('gallery', item.kind === 'video' ? item.poster_path : null);
  const dl = useMutation({ mutationFn: () => downloadPrivate('gallery', item.storage_path, item.file_name, { type: 'gallery_item', id: item.id }) });
  return (
    <Modal open onOpenChange={(o) => { if (!o) onClose(); }} title={item.title} wide>
      <div className="gal-viewer">
        <div className="gal-stage">
          {item.kind === 'image' && (file.data ? <img src={file.data} alt={item.title} /> : <span className="muted">Carregando…</span>)}
          {item.kind === 'video' && (file.data
            ? <video controls preload="metadata" poster={poster.data} src={file.data} aria-label={`Vídeo: ${item.title}`} />
            : <span className="muted">Carregando…</span>)}
          {item.kind === 'document' && <div className="gal-doc"><KindIcon kind="document" size={56} /><span className="small">{item.file_name}</span></div>}
        </div>
        <div className="gal-info stack-sm">
          {item.description && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{item.description}</p>}
          <dl className="gal-meta">
            <div><dt>Categoria</dt><dd>{CATEGORY_LABEL[item.category] ?? item.category}</dd></div>
            <div><dt>Tipo</dt><dd>{KIND_LABEL[item.kind]}</dd></div>
            {item.format && <div><dt>Formato</dt><dd>{item.format}</dd></div>}
            <div><dt>Arquivo</dt><dd>{item.file_name} · {fmtSize(item.size_bytes)}</dd></div>
          </dl>
          {item.tags.length > 0 && <ul className="gal-tags" aria-label="Etiquetas">{item.tags.map((t) => <li key={t}>#{t}</li>)}</ul>}
          {dl.error && <Alert tone="danger">{friendlyError(dl.error)}</Alert>}
          <div className="row" style={{ marginTop: 'auto' }}>
            <button className="btn btn-primary" onClick={() => dl.mutate()} disabled={dl.isPending}><Download size={16} aria-hidden="true" />Baixar arquivo</button>
            <Favorite type="gallery_item" id={item.id} label={item.title} />
          </div>
          <p className="xs muted" style={{ margin: 0 }}>Uso exclusivo da rede Boi Delivery. Confira preços e condições antes de publicar: a arte não substitui a informação vigente.</p>
        </div>
      </div>
    </Modal>
  );
}

export default function Galeria() {
  const uid = useAuth().session?.user.id;
  const [term, setTerm] = useState('');
  const [kind, setKind] = useState('');
  const [cat, setCat] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<GalleryItem | null>(null);
  const favs = useFavorites('gallery_item');
  // RLS devolve apenas itens publicados e liberados para a franquia do usuário.
  const q = useQuery({
    queryKey: ['portal-gallery', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('gallery_items').select(GALLERY_COLUMNS).eq('status', 'published').order('published_at', { ascending: false });
      if (error) throw error;
      return data as GalleryItem[];
    },
  });
  const all = useMemo(() => q.data ?? [], [q.data]);
  const list = useMemo(() => {
    const t = term.trim().toLowerCase();
    return all.filter((i) => (!kind || i.kind === kind) && (!cat || i.category === cat) && (!onlyFav || favs.data?.has(i.id))
      && (!t || `${i.title} ${i.description ?? ''} ${i.tags.join(' ')} ${i.format ?? ''}`.toLowerCase().includes(t)));
  }, [all, term, kind, cat, onlyFav, favs.data]);
  const counts = useMemo(() => Object.fromEntries(KINDS.map(([k]) => [k, all.filter((i) => i.kind === k).length])), [all]);
  const filtered = !!(term || kind || cat || onlyFav);

  return (
    <>
      <PageHead title="Galeria de criativos" desc="Artes, vídeos e materiais prontos da franqueadora para você baixar e usar na sua franquia." />
      <div className="stack">
        <div className="card gal-toolbar">
          <div className="search gal-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Buscar na galeria" placeholder="Buscar por título, etiqueta ou formato" value={term} onChange={(e) => { setTerm(e.target.value); setLimit(PAGE); }} />
          </div>
          <div className="chips" role="group" aria-label="Tipo de arquivo">
            <button className="chip" aria-pressed={kind === ''} onClick={() => { setKind(''); setLimit(PAGE); }}>Tudo ({all.length})</button>
            {KINDS.map(([k, l]) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => { setKind(k); setLimit(PAGE); }}>{l} ({counts[k] ?? 0})</button>)}
          </div>
          <div className="chips" role="group" aria-label="Categoria">
            <button className="chip" aria-pressed={cat === ''} onClick={() => { setCat(''); setLimit(PAGE); }}>Todas as categorias</button>
            {CATEGORIES.filter(([c]) => all.some((i) => i.category === c)).map(([c, l]) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => { setCat(c); setLimit(PAGE); }}>{l}</button>)}
            <button className="chip" aria-pressed={onlyFav} onClick={() => { setOnlyFav((v) => !v); setLimit(PAGE); }}>Somente favoritos</button>
          </div>
        </div>
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={list.length === 0}
          emptyTitle={filtered ? 'Nada encontrado' : 'A galeria ainda está vazia'}
          emptyText={filtered ? 'Tente outro termo ou limpe os filtros.' : 'Quando a franqueadora publicar artes e vídeos para a sua franquia, eles aparecem aqui. Precisa de algo específico? Peça em "Solicitar material".'}>
          <p className="small muted" role="status">{list.length} {list.length === 1 ? 'item' : 'itens'}</p>
          <ul className="gal-grid" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {list.slice(0, limit).map((i) => (
              <li key={i.id}>
                <button className="gal-card" onClick={() => setOpen(i)}>
                  <Thumb item={i} />
                  <span className="gal-badges">
                    {isNew(i.published_at) && <span className="badge badge-accent"><Sparkles size={11} aria-hidden="true" />Novo</span>}
                    {i.kind === 'video' && <span className="badge"><Film size={11} aria-hidden="true" />Vídeo</span>}
                  </span>
                  <span className="gal-cap">
                    <strong>{i.title}</strong>
                    <span className="xs">{CATEGORY_LABEL[i.category]}{i.format ? ` · ${i.format}` : ''}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {list.length > limit && <div className="row" style={{ justifyContent: 'center' }}><button className="btn btn-secondary" onClick={() => setLimit((l) => l + PAGE)}>Mostrar mais ({list.length - limit})</button></div>}
        </QueryState>
      </div>
      {open && <Viewer item={open} onClose={() => setOpen(null)} />}
    </>
  );
}
