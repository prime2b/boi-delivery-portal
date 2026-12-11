// Palco do editor: mostra o SVG gerado por compose.ts (idêntico ao da exportação) e, por cima, caixas de seleção
// para arrastar e redimensionar. Toda edição também é possível pelo painel de propriedades (teclado e leitor de tela).
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { type Composition, type Layer, type Resolver, toSvg } from './api';

type Patch = Partial<Pick<Layer, 'x' | 'y' | 'w' | 'h'>>;
type Props = {
  comp: Composition; resolve: Resolver; selected: string | null; onSelect: (id: string | null) => void;
  onChange?: (id: string, patch: Patch, commit: boolean) => void;
  canMove?: (l: Layer) => boolean; isEditable?: (l: Layer) => boolean; maxHeight?: number; watermark?: boolean; label: string;
};

type Drag = { id: string; mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'; sx: number; sy: number; l: Layer; last: Patch | null };

export default function Canvas({ comp, resolve, selected, onSelect, onChange, canMove = () => false, isEditable = () => false, maxHeight = 640, watermark, label }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(480);
  const [drag, setDrag] = useState<Drag | null>(null);
  const uid = `st${useId().replace(/[^a-z0-9]/gi, '')}`;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(160, (e?.contentRect.width ?? 480))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(width / comp.width, maxHeight / comp.height);
  const svg = useMemo(() => toSvg(comp, resolve, { watermark, uid }), [comp, resolve, watermark, uid]);

  const start = (e: RPointerEvent, l: Layer, mode: Drag['mode']) => {
    if (!onChange || !canMove(l)) { onSelect(l.id); return; }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: l.id, mode, sx: e.clientX, sy: e.clientY, l, last: null });
    onSelect(l.id);
  };
  const move = (e: RPointerEvent) => {
    const d = drag;
    if (!d || !onChange) return;
    const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale;
    const { x, y, w, h } = d.l;
    let p: Patch;
    if (d.mode === 'move') p = { x: Math.round(x + dx), y: Math.round(y + dy) };
    else {
      const left = d.mode === 'nw' || d.mode === 'sw', top = d.mode === 'nw' || d.mode === 'ne';
      const nw = Math.max(8, Math.round(left ? w - dx : w + dx)), nh = Math.max(8, Math.round(top ? h - dy : h + dy));
      p = { w: nw, h: nh, x: left ? Math.round(x + w - nw) : x, y: top ? Math.round(y + h - nh) : y };
    }
    setDrag({ ...d, last: p });
    onChange(d.id, p, false);
  };
  const end = () => {
    const d = drag;
    setDrag(null);
    if (d?.last && onChange) onChange(d.id, d.last, true);
  };

  return (
    <div ref={wrap} style={{ width: '100%' }}>
      <div className="studio-stage" style={{ width: comp.width * scale, height: comp.height * scale, margin: '0 auto' }}
        onPointerDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <div className="studio-svg" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />
        {comp.layers.map((l) => {
          const sel = selected === l.id, movable = !!onChange && canMove(l);
          return (
            <div key={l.id} className={`studio-box${movable ? ' movable' : ''}${sel ? ' selected' : ''}${isEditable(l) && !sel ? ' editable' : ''}`}
              style={{ left: l.x * scale, top: l.y * scale, width: l.w * scale, height: l.h * scale, transform: l.rotation ? `rotate(${l.rotation}deg)` : undefined }}
              onPointerDown={(e) => start(e, l, 'move')} aria-hidden="true">
              {sel && movable && (['nw', 'ne', 'sw', 'se'] as const).map((m) => (
                <span key={m} className={`studio-handle ${m}`} onPointerDown={(e) => start(e, l, m)} />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Miniatura estática (listas e cartões). */
export function Thumb({ comp, resolve, label }: { comp: Composition; resolve: Resolver; label: string }) {
  const uid = `th${useId().replace(/[^a-z0-9]/gi, '')}`;
  const svg = useMemo(() => toSvg(comp, resolve, { uid }).replace('<svg ', '<svg preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%" '), [comp, resolve, uid]);
  return <div className="studio-card-preview" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />;
}
