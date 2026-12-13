import { useMemo, useState } from 'react';
import { Download, LayoutGrid, List as ListIcon } from 'lucide-react';
import { friendlyError } from '../../lib/errors';
import { Alert } from '../../components/ui';
import AssetCard from './AssetCard';
import AssetViewer, { BackgroundPicker } from './AssetViewer';
import { useThumbs } from './queries';
import { downloadZip, type BkAsset } from './shared';

const PAGE = 36;
const ZIP_MAX_FILES = 80, ZIP_MAX_BYTES = 200 * 1024 * 1024; // o ZIP é montado no navegador: limite para não travar a aba

/** Grade/lista de ativos com carregamento incremental, visualizador com navegação e (opcional) seleção múltipla. */
export default function Gallery({ items, catName, selectable, viewToggle, picker, empty, zipName = 'brand-kit-selecao.zip', onMove }: {
  onMove?: (items: BkAsset[]) => void; items: BkAsset[]; catName?: (a: BkAsset) => string | undefined; selectable?: boolean; viewToggle?: boolean; picker?: boolean; empty?: React.ReactNode; zipName?: string;
}) {
  const [limit, setLimit] = useState(PAGE);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [bg, setBg] = useState('checker');
  const [err, setErr] = useState('');
  const [zip, setZip] = useState<{ done: number; total: number } | null>(null);
  const shown = items.slice(0, limit);
  const thumbs = useThumbs(shown.map((a) => a.thumbnail_path ?? (a.mime_type?.startsWith('image/') && a.file_size && a.file_size < 400_000 ? a.storage_path : null)));
  const picked = useMemo(() => items.filter((a) => sel.has(a.id)), [items, sel]);
  const downloadable = useMemo(() => items.filter((a) => a.storage_path), [items]);
  const allBytes = downloadable.reduce((n, a) => n + (a.file_size ?? 0), 0);
  const tooBig = downloadable.length > ZIP_MAX_FILES || allBytes > ZIP_MAX_BYTES;
  const runZip = (list: BkAsset[]) => { setErr(''); setZip({ done: 0, total: list.length }); downloadZip(list, zipName, (done, total) => setZip({ done, total })).catch((e) => setErr(friendlyError(e))).finally(() => setZip(null)); };
  const toggle = (id: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  if (items.length === 0) return <>{empty}</>;
  return (
    <div className="stack">
      <div className="bk-toolbar">
        <span className="small muted" role="status">{items.length} {items.length === 1 ? 'item' : 'itens'}</span>
        {picker && <BackgroundPicker value={bg} onChange={setBg} />}
        <span className="bk-spacer" />
        {downloadable.length > 1 && picked.length === 0 && (
          <button className="btn btn-secondary btn-sm" disabled={!!zip || tooBig} onClick={() => runZip(downloadable)}
            title={tooBig ? `Muitos arquivos para um único ZIP (limite de ${ZIP_MAX_FILES} arquivos ou ${Math.round(ZIP_MAX_BYTES / 1048576)} MB). Use a seleção ou os filtros.` : undefined}>
            <Download size={14} aria-hidden="true" />{zip ? `Baixando ${zip.done}/${zip.total}…` : `Baixar todos (${downloadable.length})`}</button>
        )}
        {downloadable.length > 1 && tooBig && picked.length === 0 && <span className="xs muted">Muitos arquivos para um ZIP só: filtre ou selecione.</span>}
        {picked.length > ZIP_MAX_FILES && <span className="xs muted">Mais de {ZIP_MAX_FILES} arquivos: baixe em partes.</span>}
        {selectable && downloadable.length > 0 && (picked.length < downloadable.length
          ? <button className="btn btn-ghost btn-sm" onClick={() => setSel(new Set(downloadable.map((a) => a.id)))}>Selecionar todos ({downloadable.length})</button>
          : <span className="small">Todos selecionados</span>)}
        {selectable && picked.length > 0 && (
          <>
            <span className="small" role="status">{picked.length} selecionado(s)</span>
            <button className="btn btn-primary btn-sm" disabled={!!zip || picked.length > ZIP_MAX_FILES || picked.reduce((n, a) => n + (a.file_size ?? 0), 0) > ZIP_MAX_BYTES} onClick={() => runZip(picked)}
              title={picked.length > ZIP_MAX_FILES ? `Seleção grande demais para um único ZIP (limite de ${ZIP_MAX_FILES} arquivos). Baixe em partes.` : undefined}>
              <Download size={14} aria-hidden="true" />{zip ? `Baixando ${zip.done}/${zip.total}…` : 'Baixar selecionados'}</button>
            {onMove && <button className="btn btn-secondary btn-sm" onClick={() => onMove(picked)}>Mover para pasta…</button>}
            <button className="btn btn-ghost btn-sm" onClick={() => setSel(new Set())}>Limpar seleção</button>
          </>
        )}
        {viewToggle && (
          <div className="bk-seg" role="group" aria-label="Modo de exibição">
            <button aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="Grade"><LayoutGrid size={16} aria-hidden="true" /></button>
            <button aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label="Lista"><ListIcon size={16} aria-hidden="true" /></button>
          </div>
        )}
      </div>
      {err && <Alert tone="danger">{err}</Alert>}
      <ul className={`bk-grid${view === 'list' ? ' is-list' : ''}`}>
        {shown.map((a, i) => (
          <li key={a.id}>
            <AssetCard a={a} thumb={thumbs.data?.[a.thumbnail_path ?? a.storage_path ?? '']} onOpen={() => setOpen(i)} categoryName={catName?.(a)} list={view === 'list'} bg={picker ? bg : undefined}
              selected={sel.has(a.id)} onSelect={selectable ? (v) => toggle(a.id, v) : undefined} onError={setErr} />
          </li>
        ))}
      </ul>
      {items.length > limit && <div className="row" style={{ justifyContent: 'center' }}><button className="btn btn-secondary" onClick={() => setLimit((l) => l + PAGE)}>Mostrar mais ({items.length - limit})</button></div>}
      {open !== null && <AssetViewer items={shown} index={open} onIndex={setOpen} onClose={() => setOpen(null)} transparentPicker />}
    </div>
  );
}
