import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, Folder, FolderOpen, Search } from 'lucide-react';
import { StateBox } from '../../components/ui';
import Gallery from './Gallery';
import { useThumbs } from './queries';
import { buildTree, findNode, firstImages, sortedChildren, type FolderNode } from './folderTree';
import type { BkAsset, BkCategory } from './shared';

function FolderCard({ n, thumbs, onOpen }: { n: FolderNode; thumbs: Record<string, string> | undefined; onOpen: () => void }) {
  const imgs = firstImages(n);
  return (
    <button className="bk-folder" onClick={onOpen} aria-label={`Abrir a pasta ${n.label}, ${n.count} ${n.count === 1 ? 'item' : 'itens'}`}>
      <span className="bk-folder-thumbs" aria-hidden="true">
        {imgs.length ? imgs.map((a) => thumbs?.[a.thumbnail_path ?? ''] ? <img key={a.id} src={thumbs[a.thumbnail_path ?? '']} alt="" loading="lazy" /> : <span key={a.id} />) : <Folder size={34} />}
      </span>
      <span className="bk-folder-body"><strong>{n.label}</strong><span className="xs muted">{n.count} {n.count === 1 ? 'item' : 'itens'}{n.children.size ? ` · ${n.children.size} ${n.children.size === 1 ? 'pasta' : 'pastas'}` : ''}</span></span>
      <ChevronRight size={18} aria-hidden="true" className="bk-folder-go" />
    </button>
  );
}

/** Explorador de pastas do Brand Kit (Logotipos, Posts por mês, Mascote…): navegação com trilha, busca e as mesmas ações em lote. */
export default function FoldersSection({ assets, cats, tabKey = 'pastas', onMove }: { assets: BkAsset[]; cats: BkCategory[]; tabKey?: string; onMove?: (items: BkAsset[]) => void }) {
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const files = useMemo(() => assets.filter((a) => a.asset_type !== 'placeholder'), [assets]);
  const tree = useMemo(() => buildTree(files, cats), [files, cats]);
  const path = sp.get('pasta') ?? '';
  const node = findNode(tree, path) ?? tree;
  const kids = sortedChildren(node);
  const term = q.trim().toLowerCase();
  const found = term ? files.filter((a) => `${a.title} ${a.tags.join(' ')}`.toLowerCase().includes(term)) : [];
  const thumbs = useThumbs(kids.flatMap((k) => firstImages(k).map((a) => a.thumbnail_path)));
  const go = (p: string) => { setQ(''); const n = new URLSearchParams(sp); if (p) n.set('pasta', p); else n.delete('pasta'); n.set('aba', tabKey); setSp(n); };
  const crumbs = path.split('/').filter(Boolean);
  if (!files.length) return <StateBox kind="empty" title="Nenhum arquivo liberado ainda" text="As pastas aparecem quando a franqueadora liberar os arquivos do Brand Kit." />;
  return (
    <div className="stack">
      <div className="bk-pathbar">
        <nav aria-label="Pasta atual" className="bk-crumbs">
          <button onClick={() => go('')} aria-current={crumbs.length === 0 ? 'page' : undefined}><FolderOpen size={16} aria-hidden="true" />Pastas</button>
          {crumbs.map((c, i) => <span key={i} className="bk-crumb"><ChevronRight size={14} aria-hidden="true" /><button onClick={() => go(crumbs.slice(0, i + 1).join('/'))} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c}</button></span>)}
        </nav>
        <div className="search gal-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar em todas as pastas" placeholder="Buscar em todas as pastas" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {term ? (
        <Gallery onMove={onMove} items={found} selectable viewToggle zipName="brand-kit-busca.zip" empty={<StateBox kind="empty" title="Nada encontrado" text="Tente outro termo." />} />
      ) : (
        <>
          {kids.length > 0 && <ul className="bk-folders">{kids.map((k) => <li key={k.path}><FolderCard n={k} thumbs={thumbs.data} onOpen={() => go(k.path)} /></li>)}</ul>}
          {node.items.length > 0 && <section className="bk-block"><h2>{path ? 'Arquivos desta pasta' : 'Arquivos soltos'}</h2><Gallery onMove={onMove} items={node.items} selectable viewToggle zipName={`brand-kit-${(crumbs.at(-1) ?? 'arquivos').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.zip`} /></section>}
          {kids.length === 0 && node.items.length === 0 && <StateBox kind="empty" title="Pasta vazia" text="Não há arquivos liberados nesta pasta." />}
        </>
      )}
    </div>
  );
}
