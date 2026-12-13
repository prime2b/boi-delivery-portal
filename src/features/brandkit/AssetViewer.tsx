import { useCallback, useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Download, FileText, Maximize2, X } from 'lucide-react';
import { friendlyError } from '../../lib/errors';
import { Alert } from '../../components/ui';
import { useSignedFile } from './queries';
import { STATUS, downloadAsset, fileExt, fmtBytes, format, isImage, meta, type BkAsset } from './shared';

export const BACKGROUNDS: [string, string, string][] = [['white', 'Branco', '#ffffff'], ['red', 'Vermelho Boi', '#791215'], ['black', 'Preto', '#000000'], ['checker', 'Quadriculado', 'checker']];

export function BackgroundPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="bk-bgpick" role="radiogroup" aria-label="Fundo da visualização (não altera o arquivo)">
      {BACKGROUNDS.map(([k, l, c]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} aria-label={l} title={l} className={`bk-bgdot${value === k ? ' on' : ''}`}
          style={c === 'checker' ? undefined : { background: c }} data-checker={c === 'checker' ? '' : undefined} onClick={() => onChange(k)} />
      ))}
    </div>
  );
}
export const bgStyle = (k: string): React.CSSProperties | undefined => { const c = BACKGROUNDS.find(([x]) => x === k)?.[2]; return c && c !== 'checker' ? { background: c } : undefined; };

export default function AssetViewer({ items, index, onIndex, onClose, transparentPicker }: { items: BkAsset[]; index: number; onIndex: (i: number) => void; onClose: () => void; transparentPicker?: boolean }) {
  const a = items[index]!;
  const file = useSignedFile(a.storage_path);
  const [bg, setBg] = useState('checker');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const go = useCallback((d: number) => onIndex((index + d + items.length) % items.length), [index, items.length, onIndex]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [go]);
  const pdf = a.mime_type === 'application/pdf';
  const [st, tone] = STATUS[a.status] ?? [a.status, ''];
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className="bk-viewer" aria-describedby={undefined}>
          <header className="bk-viewer-head">
            <Dialog.Title asChild><h2>{a.title}</h2></Dialog.Title>
            <span className="xs muted" aria-live="polite">{index + 1} de {items.length}</span>
            <Dialog.Close className="icon-btn" aria-label="Fechar"><X size={18} aria-hidden="true" /></Dialog.Close>
          </header>
          <div className="bk-viewer-body">
            <div className="bk-stage-wrap">
              {items.length > 1 && <button className="bk-nav bk-prev" aria-label="Item anterior" onClick={() => go(-1)}><ChevronLeft size={22} aria-hidden="true" /></button>}
              <div ref={stage} className="bk-stage" data-bg={bg} style={bgStyle(bg)}>
                {!a.storage_path ? <p className="muted" style={{ padding: 24 }}>Este material está em desenvolvimento e ainda não tem arquivo aprovado.</p>
                  : file.isPending ? <div className="skeleton" style={{ width: '70%', height: '70%' }} aria-busy="true" />
                  : file.error ? <p role="alert" className="muted">Não foi possível carregar o arquivo.</p>
                  : pdf ? <iframe title={a.title} src={file.data} className="bk-pdf" />
                  : isImage(a) || a.mime_type === 'image/svg+xml' ? <img src={file.data} alt={a.title} />
                  : <div className="bk-doc"><FileText size={56} aria-hidden="true" /><span className="small">{a.title}</span></div>}
              </div>
              {items.length > 1 && <button className="bk-nav bk-next" aria-label="Próximo item" onClick={() => go(1)}><ChevronRight size={22} aria-hidden="true" /></button>}
            </div>
            <aside className="bk-info">
              {transparentPicker && isImage(a) && <div className="stack-sm"><span className="small" style={{ fontWeight: 700 }}>Fundo de visualização</span><BackgroundPicker value={bg} onChange={setBg} /></div>}
              <span className={`badge ${tone}`} style={{ alignSelf: 'flex-start' }}>{st}</span>
              {a.description && <p className="small" style={{ margin: 0 }}>{a.description}</p>}
              <dl className="gal-meta">
                {a.width && a.height && <div><dt>Dimensões</dt><dd>{a.width} × {a.height} px</dd></div>}
                {format(a) && <div><dt>Formato</dt><dd>{format(a)}</dd></div>}
                <div><dt>Arquivo</dt><dd>{fileExt(a)} · {fmtBytes(a.file_size)}</dd></div>
                <div><dt>Versão</dt><dd>{a.version}</dd></div>
                {meta(a, 'month') && <div><dt>Mês</dt><dd>{meta(a, 'month')?.replace(/^\d+-/, '')}</dd></div>}
              </dl>
              {a.status === 'historical_reference' && <Alert tone="warning" title="Referência histórica.">Confira datas, preços, condições e telas antes de reutilizar. Não é oferta vigente.</Alert>}
              {a.tags.length > 0 && <ul className="gal-tags" aria-label="Etiquetas">{a.tags.map((t) => <li key={t}>#{t}</li>)}</ul>}
              {err && <Alert tone="danger">{err}</Alert>}
              <div className="row" style={{ marginTop: 'auto' }}>
                <button className="btn btn-primary" disabled={!a.storage_path || busy} onClick={() => { setBusy(true); setErr(''); downloadAsset(a).catch((e) => setErr(friendlyError(e))).finally(() => setBusy(false)); }}><Download size={16} aria-hidden="true" />Baixar</button>
                {(pdf || isImage(a)) && <button className="btn btn-secondary" onClick={() => void stage.current?.requestFullscreen?.()}><Maximize2 size={16} aria-hidden="true" />Tela cheia</button>}
              </div>
            </aside>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
