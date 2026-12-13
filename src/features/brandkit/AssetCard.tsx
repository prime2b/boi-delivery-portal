import { useState } from 'react';
import { Download, Eye, FileText, Hourglass, Image as ImageIcon } from 'lucide-react';
import { friendlyError } from '../../lib/errors';
import { STATUS, downloadAsset, fileExt, fmtBytes, format, type BkAsset } from './shared';
import { bgStyle } from './AssetViewer';

/** Cartão padrão de ativo: miniatura leve (o original só carrega no visualizador ou no download). */
export default function AssetCard({ a, thumb, onOpen, categoryName, selected, onSelect, list, bg, onError }: {
  a: BkAsset; thumb?: string; onOpen: () => void; categoryName?: string; selected?: boolean; onSelect?: (v: boolean) => void; list?: boolean; bg?: string; onError?: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [st, tone] = STATUS[a.status] ?? [a.status, ''];
  const ph = a.asset_type === 'placeholder';
  const dl = () => { setBusy(true); downloadAsset(a).catch((e) => onError?.(friendlyError(e))).finally(() => setBusy(false)); };
  const dims = a.width && a.height ? `${a.width}×${a.height}` : null;
  return (
    <article className={`bk-card${list ? ' is-list' : ''}${selected ? ' is-selected' : ''}`}>
      <button type="button" className="bk-thumb" onClick={onOpen} aria-label={`Visualizar ${a.title}`} data-checker={bg === 'checker' ? '' : undefined} style={bg ? bgStyle(bg) : undefined}>
        {thumb ? <img src={thumb} alt="" loading="lazy" decoding="async" /> : <span className="bk-ph">{ph ? <Hourglass size={26} aria-hidden="true" /> : a.mime_type?.startsWith('image/') ? <ImageIcon size={26} aria-hidden="true" /> : <FileText size={26} aria-hidden="true" />}</span>}
        {a.is_featured && <span className="badge badge-accent bk-feat">Destaque</span>}
      </button>
      <div className="bk-body">
        <div className="bk-title"><strong title={a.title}>{a.title}</strong></div>
        <div className="bk-meta xs">
          {categoryName && <span>{categoryName}</span>}
          {!ph && <span>{fileExt(a)}</span>}
          {dims && <span>{dims}</span>}
          {!ph && <span>{fmtBytes(a.file_size)}</span>}
          {format(a) && <span>{format(a)}</span>}
        </div>
        <div className="bk-foot">
          <span className={`badge ${tone}`}>{st}</span>
          <span className="bk-actions">
            {onSelect && !ph && <label className="bk-check"><input type="checkbox" checked={!!selected} onChange={(e) => onSelect(e.target.checked)} /><span className="sr-only">Selecionar {a.title}</span></label>}
            <button className="icon-btn" onClick={onOpen} aria-label={`Ver ${a.title}`}><Eye size={16} aria-hidden="true" /></button>
            {!ph && <button className="btn btn-secondary btn-sm bk-dl" disabled={busy} onClick={dl} aria-label={`Baixar ${a.title}`}><Download size={14} aria-hidden="true" /><span aria-hidden="true">{busy ? 'Baixando…' : 'Baixar'}</span></button>}
          </span>
        </div>
      </div>
    </article>
  );
}
