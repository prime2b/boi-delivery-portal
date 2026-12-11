// Peças do editor do Studio: histórico (desfazer/refazer), lista de camadas, propriedades, cores do Brand Kit,
// seletor de imagens (upload, minhas imagens, fotos oficiais) e painel de IA visual.
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown, ArrowUp, Copy, Image as ImageIcon, Layers, Lock, Shapes, Sparkles, Trash2, Type, Unlock, Upload,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { Alert, Modal } from '../../components/ui';
import {
  type BrandLogo, type Composition, FONT_WEIGHTS, type FontFamily, generateImage, type Layer, layerLabel, type LayerOut, type RenderLoad, RENDER_LIMIT_MESSAGE,
  startLayerSplit, studioErrorText, waitLayerSplit, uploadBrandImage, uploadUserImage, useStudioStatus,
} from './api';

// ------------------------------------------------------------------ histórico
type H = { past: Composition[]; present: Composition; future: Composition[]; committed: Composition; key: string | null; at: number };
export function useHistory(initial: Composition) {
  const [h, setH] = useState<H>({ past: [], present: initial, future: [], committed: initial, key: null, at: 0 });
  /** commit=false: estado provisório (arrasto). `key` agrupa edições seguidas do mesmo campo (digitação) num só passo. */
  const apply = (next: Composition, commit = true, key: string | null = null) => setH((s) => {
    if (!commit) return { ...s, present: next };
    const now = Date.now();
    if (key && s.key === key && now - s.at < 1500) return { ...s, present: next, committed: next, at: now };
    return { past: [...s.past, s.committed].slice(-60), present: next, future: [], committed: next, key, at: now };
  });
  const undo = () => setH((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past.at(-1)!, committed: s.past.at(-1)!, future: [s.committed, ...s.future], key: null, at: 0 } : s));
  const redo = () => setH((s) => (s.future.length ? { past: [...s.past, s.committed], present: s.future[0]!, committed: s.future[0]!, future: s.future.slice(1), key: null, at: 0 } : s));
  const reset = (c: Composition) => setH({ past: [], present: c, future: [], committed: c, key: null, at: 0 });
  return { comp: h.present, committed: h.committed, apply, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

export const updateLayer = (c: Composition, id: string, patch: Partial<Layer>): Composition =>
  ({ ...c, layers: c.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l)) });

// ------------------------------------------------------------------ cores
export function ColorField({ id, label, value, onChange, brand, disabled }: { id: string; label: string; value: string; onChange: (v: string) => void; brand: string[]; disabled?: boolean }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="studio-color">
        <input id={id} type="color" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value.toUpperCase())} />
        <div className="studio-swatches" role="group" aria-label={`Cores do Brand Kit para ${label.toLowerCase()}`}>
          {brand.map((c) => (
            <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Usar ${c}`} aria-pressed={value.toUpperCase() === c.toUpperCase()} disabled={disabled} onClick={() => onChange(c.toUpperCase())} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ camadas
const ICON = { text: Type, image: ImageIcon, shape: Shapes, logo: ImageIcon } as const;
export function LayerList({ comp, selected, onSelect, status }: { comp: Composition; selected: string | null; onSelect: (id: string) => void; status: (l: Layer) => string | null }) {
  const ordered = [...comp.layers].reverse(); // topo primeiro, como nos editores gráficos
  if (ordered.length === 0) return <p className="small muted">Nenhuma camada ainda. Adicione texto, forma ou imagem.</p>;
  return (
    <ul className="studio-layers" aria-label="Camadas (do topo para o fundo)">
      {ordered.map((l) => {
        const Icon = ICON[l.type];
        const st = status(l);
        return (
          <li key={l.id}>
            <button type="button" className="layer-row" aria-pressed={selected === l.id} onClick={() => onSelect(l.id)}>
              <Icon size={16} aria-hidden="true" />
              <span className="grow">{layerLabel(l)}</span>
              {st && <span className="xs muted">{st}</span>}
              {l.locked ? <Lock size={14} aria-label="travada" /> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ------------------------------------------------------------------ propriedades (edição completa)
function Num({ id, label, value, onChange, min, max, step = 1, disabled }: { id: string; label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; disabled?: boolean }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="input" type="number" min={min} max={max} step={step} value={Number.isFinite(value) ? value : 0} disabled={disabled}
        onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))); }} />
    </div>
  );
}

// ------------------------------------------------------------------ carga do render (limite da exportação no servidor)
/** Aviso de peça pesada: a partir de 80% do limite; acima de 100% o envio e a exportação ficam bloqueados. */
export function RenderLoadNote({ load, comp }: { load: RenderLoad; comp: Composition }) {
  if (load.ratio < 0.8) return null;
  const pct = Math.round(load.ratio * 100);
  const layer = load.heaviest ? comp.layers.find((l) => l.id === load.heaviest!.id) : undefined;
  const heavy = layer ? ` A camada mais pesada é "${layerLabel(layer)}".` : '';
  return load.ok
    ? <Alert tone="warning" title={`Peça perto do limite de imagens (${pct}%).`}>Mais imagens grandes podem impedir a geração do arquivo.</Alert>
    : <Alert tone="danger" title={`Peça pesada demais (${pct}% do limite).`}>{RENDER_LIMIT_MESSAGE}{heavy}</Alert>;
}

export function Properties({ comp, layer, set, brandColors, logos, onPickImage, onSeparate, onReorder, onDuplicate, onDelete }: {
  comp: Composition; layer: Layer; set: (patch: Partial<Layer>, key?: string) => void; brandColors: string[]; logos: BrandLogo[];
  onPickImage: () => void; onSeparate?: () => void; onReorder: (dir: 1 | -1) => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const p = `prop-${layer.id}`;
  const locked = !!layer.locked;
  const idx = comp.layers.findIndex((l) => l.id === layer.id);
  return (
    <div className="stack" style={{ gap: 'var(--sp-3)' }}>
      <div className="row-between">
        <h2>{layerLabel(layer)}</h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ locked: !locked })} aria-pressed={locked}>
          {locked ? <><Unlock size={14} aria-hidden="true" />Destravar</> : <><Lock size={14} aria-hidden="true" />Travar</>}
        </button>
      </div>
      <div className="field">
        <label htmlFor={`${p}-name`}>Nome da camada</label>
        <input id={`${p}-name`} className="input" maxLength={60} value={layer.name ?? ''} onChange={(e) => set({ name: e.target.value || undefined }, `name-${layer.id}`)} />
      </div>
      {layer.type === 'text' && (
        <>
          <div className="field">
            <label htmlFor={`${p}-text`}>Texto</label>
            <textarea id={`${p}-text`} className="textarea" rows={3} maxLength={500} value={layer.text} disabled={locked} onChange={(e) => set({ text: e.target.value }, `text-${layer.id}`)} />
          </div>
          <div className="studio-mini-grid">
            <div className="field">
              <label htmlFor={`${p}-font`}>Fonte</label>
              <select id={`${p}-font`} className="input" value={layer.font} disabled={locked}
                onChange={(e) => { const f = e.target.value as FontFamily; set({ font: f, weight: FONT_WEIGHTS[f].includes(layer.weight) ? layer.weight : FONT_WEIGHTS[f].at(-1)! }); }}>
                <option value="Inter">Inter</option><option value="Nunito">Nunito</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={`${p}-weight`}>Peso</label>
              <select id={`${p}-weight`} className="input" value={layer.weight} disabled={locked} onChange={(e) => set({ weight: Number(e.target.value) })}>
                {FONT_WEIGHTS[layer.font].map((w) => <option key={w} value={w}>{{ 400: 'Regular', 600: 'Semibold', 700: 'Bold', 800: 'Extrabold', 900: 'Black' }[w]}</option>)}
              </select>
            </div>
            <Num id={`${p}-size`} label="Tamanho (px)" value={layer.size} min={8} max={400} disabled={locked} onChange={(v) => set({ size: v }, `size-${layer.id}`)} />
            <Num id={`${p}-lh`} label="Entrelinha" value={layer.lineHeight} min={0.8} max={3} step={0.05} disabled={locked} onChange={(v) => set({ lineHeight: v }, `lh-${layer.id}`)} />
            <div className="field">
              <label htmlFor={`${p}-align`}>Alinhamento</label>
              <select id={`${p}-align`} className="input" value={layer.align} disabled={locked} onChange={(e) => set({ align: e.target.value as 'left' })}>
                <option value="left">Esquerda</option><option value="center">Centro</option><option value="right">Direita</option>
              </select>
            </div>
            <label className="toggle" style={{ alignSelf: 'end', minHeight: 40 }}><input type="checkbox" checked={!!layer.uppercase} disabled={locked} onChange={(e) => set({ uppercase: e.target.checked || undefined })} />Caixa alta</label>
          </div>
          <ColorField id={`${p}-color`} label="Cor do texto" value={layer.color} brand={brandColors} disabled={locked} onChange={(v) => set({ color: v }, `color-${layer.id}`)} />
        </>
      )}
      {layer.type === 'shape' && (
        <>
          <div className="field">
            <label htmlFor={`${p}-shape`}>Forma</label>
            <select id={`${p}-shape`} className="input" value={layer.shape} disabled={locked} onChange={(e) => set({ shape: e.target.value as 'rect' })}>
              <option value="rect">Retângulo</option><option value="ellipse">Elipse</option>
            </select>
          </div>
          {layer.shape === 'rect' && <Num id={`${p}-radius`} label="Arredondamento (px)" value={layer.radius ?? 0} min={0} max={2000} disabled={locked} onChange={(v) => set({ radius: v || undefined }, `radius-${layer.id}`)} />}
          <ColorField id={`${p}-fill`} label="Cor de preenchimento" value={layer.fill} brand={brandColors} disabled={locked} onChange={(v) => set({ fill: v }, `fill-${layer.id}`)} />
        </>
      )}
      {layer.type === 'image' && (
        <>
          <button type="button" className="btn btn-secondary" disabled={locked} onClick={onPickImage}><ImageIcon size={16} aria-hidden="true" />Trocar imagem</button>
          {onSeparate && (
            <button type="button" className="btn btn-secondary" disabled={locked} onClick={onSeparate}>
              <Layers size={16} aria-hidden="true" />Separar em camadas com IA
            </button>
          )}
          <CropFields id={p} layer={layer} disabled={locked} set={set} />
          <Num id={`${p}-radius`} label="Arredondamento (px)" value={layer.radius ?? 0} min={0} max={2000} disabled={locked} onChange={(v) => set({ radius: v || undefined }, `radius-${layer.id}`)} />
        </>
      )}
      {layer.type === 'logo' && (
        <div className="field">
          <label htmlFor={`${p}-logo`}>Logotipo oficial</label>
          <select id={`${p}-logo`} className="input" value={layer.logo} disabled={locked} onChange={(e) => set({ logo: e.target.value })}>
            {logos.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}
            {!logos.some((l) => l.key === layer.logo) && <option value={layer.logo}>{layer.logo} (indisponível)</option>}
          </select>
          <span className="hint">O logotipo não pode ser distorcido: ele sempre se ajusta à caixa mantendo a proporção.</span>
        </div>
      )}
      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="small" style={{ fontWeight: 700, marginBottom: 'var(--sp-2)' }}>Posição e tamanho (px)</legend>
        <div className="studio-mini-grid">
          <Num id={`${p}-x`} label="X" value={layer.x} min={-8000} max={8000} disabled={locked} onChange={(v) => set({ x: v }, `x-${layer.id}`)} />
          <Num id={`${p}-y`} label="Y" value={layer.y} min={-8000} max={8000} disabled={locked} onChange={(v) => set({ y: v }, `y-${layer.id}`)} />
          <Num id={`${p}-w`} label="Largura" value={layer.w} min={1} max={8000} disabled={locked} onChange={(v) => set({ w: v }, `w-${layer.id}`)} />
          <Num id={`${p}-h`} label="Altura" value={layer.h} min={1} max={8000} disabled={locked} onChange={(v) => set({ h: v }, `h-${layer.id}`)} />
          <Num id={`${p}-rot`} label="Rotação (°)" value={layer.rotation ?? 0} min={-360} max={360} disabled={locked} onChange={(v) => set({ rotation: v || undefined }, `rot-${layer.id}`)} />
          <Num id={`${p}-op`} label="Opacidade (%)" value={Math.round((layer.opacity ?? 1) * 100)} min={0} max={100} disabled={locked} onChange={(v) => set({ opacity: v >= 100 ? undefined : v / 100 }, `op-${layer.id}`)} />
        </div>
      </fieldset>
      <div className="row">
        <button type="button" className="btn btn-secondary btn-sm" disabled={idx >= comp.layers.length - 1} onClick={() => onReorder(1)}><ArrowUp size={14} aria-hidden="true" />Trazer para frente</button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={idx <= 0} onClick={() => onReorder(-1)}><ArrowDown size={14} aria-hidden="true" />Enviar para trás</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onDuplicate}><Copy size={14} aria-hidden="true" />Duplicar</button>
        <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} disabled={locked} onClick={onDelete}><Trash2 size={14} aria-hidden="true" />Excluir</button>
      </div>
    </div>
  );
}

export function CropFields({ id, layer, set, disabled }: { id: string; layer: Extract<Layer, { type: 'image' }>; set: (patch: Partial<Layer>, key?: string) => void; disabled?: boolean }) {
  const crop = layer.crop ?? { x: 0.5, y: 0.5, zoom: 1 };
  const slider = (k: 'x' | 'y' | 'zoom', label: string, min: number, max: number, step: number) => (
    <div className="field">
      <label htmlFor={`${id}-crop-${k}`}>{label}</label>
      <input id={`${id}-crop-${k}`} type="range" min={min} max={max} step={step} value={crop[k]} disabled={disabled}
        onChange={(e) => set({ crop: { ...crop, [k]: Number(e.target.value) } }, `crop-${k}-${layer.id}`)} />
    </div>
  );
  return (
    <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="small" style={{ fontWeight: 700, marginBottom: 'var(--sp-2)' }}>Enquadramento</legend>
      {slider('zoom', 'Zoom', 1, 5, 0.05)}
      {slider('x', 'Horizontal', 0, 1, 0.01)}
      {slider('y', 'Vertical', 0, 1, 0.01)}
    </fieldset>
  );
}

// ------------------------------------------------------------------ seletor de imagens
function SignedThumb({ bucket, path, alt }: { bucket: 'studio' | 'studio-brand'; path: string; alt: string }) {
  const q = useQuery({
    queryKey: ['studio-thumb', bucket, path], staleTime: 50 * 60_000,
    queryFn: async () => (await supabase.storage.from(bucket).createSignedUrl(path, 3600)).data?.signedUrl ?? null,
  });
  return q.data ? <img src={q.data} alt={alt} loading="lazy" /> : <span className="xs muted">…</span>;
}

type Picked = { ref: string; width: number; height: number };
export function ImagePicker({ open, onOpenChange, onPick, scope, aiSize, projectId }: {
  open: boolean; onOpenChange: (o: boolean) => void; onPick: (p: Picked) => void;
  scope: 'user' | 'brand'; aiSize?: { width: number; height: number }; projectId?: string;
}) {
  const { session } = useAuth();
  const uid = session?.user.id ?? '';
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'mine' | 'brand' | 'ai'>(scope === 'user' ? 'mine' : 'brand');
  const mine = useQuery({
    queryKey: ['studio-assets', uid], enabled: open && scope === 'user',
    queryFn: async () => (await supabase.from('studio_assets').select('id,storage_path,width,height,source').order('created_at', { ascending: false }).limit(60)).data ?? [],
  });
  const brand = useQuery({
    queryKey: ['studio-brand-photos'], enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('studio-brand').list('fotos', { limit: 200, sortBy: { column: 'created_at', order: 'desc' } });
      if (error) throw error;
      return (data ?? []).filter((f) => /\.(png|jpe?g)$/i.test(f.name));
    },
  });
  const up = useMutation({
    mutationFn: async (f: File) => (scope === 'user' ? uploadUserImage(uid, f) : uploadBrandImage('fotos', f)),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: scope === 'user' ? ['studio-assets'] : ['studio-brand-photos'] }); onPick(r); onOpenChange(false); },
  });
  const pickPath = async (bucket: 'studio' | 'studio-brand', ref: string, path: string, w?: number | null, h?: number | null) => {
    if (w && h) { onPick({ ref, width: w, height: h }); onOpenChange(false); return; }
    const url = (await supabase.storage.from(bucket).createSignedUrl(path, 60)).data?.signedUrl;
    const size = await new Promise<{ width: number; height: number }>((ok) => { const im = new Image(); im.onload = () => ok({ width: im.naturalWidth, height: im.naturalHeight }); im.onerror = () => ok({ width: 1000, height: 1000 }); im.src = url ?? ''; });
    onPick({ ref, ...size });
    onOpenChange(false);
  };
  const tabs: [typeof tab, string][] = scope === 'user' ? [['mine', 'Minhas imagens'], ['brand', 'Fotos oficiais'], ['ai', 'Gerar com IA']] : [['brand', 'Fotos oficiais']];
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Escolher imagem" description="PNG, JPG ou WebP até 20 MB. Imagens grandes são reduzidas para 2400 px e convertidas para PNG ou JPG." wide>
      <div className="stack">
        {up.error && <Alert tone="danger">{studioErrorText(up.error)}</Alert>}
        <div className="row">
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) up.mutate(f); }} />
          <button type="button" className="btn btn-primary" disabled={up.isPending} onClick={() => file.current?.click()}>
            <Upload size={16} aria-hidden="true" />{up.isPending ? 'Enviando…' : scope === 'user' ? 'Enviar do computador' : 'Enviar foto oficial'}
          </button>
          {scope === 'user' && <span className="small muted">Use apenas imagens que você tem direito de usar.</span>}
        </div>
        {tabs.length > 1 && (
          <div className="tabs" role="tablist" aria-label="Origem da imagem">
            {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)}>{l}</button>)}
          </div>
        )}
        {tab === 'mine' && (
          mine.isPending ? <p className="small muted">Carregando…</p>
            : (mine.data ?? []).length === 0 ? <p className="small muted">Você ainda não enviou nem gerou imagens.</p>
            : <div className="studio-assets">{(mine.data ?? []).filter((a) => a.storage_path.match(/\.(png|jpe?g)$/i)).map((a) => (
              <button key={a.id} type="button" aria-label={`Usar imagem ${a.source === 'upload' ? 'enviada' : 'gerada'}`} onClick={() => void pickPath('studio', `asset:${a.id}`, a.storage_path, a.width, a.height)}>
                <SignedThumb bucket="studio" path={a.storage_path} alt="" />
              </button>))}</div>
        )}
        {tab === 'brand' && (
          brand.isPending ? <p className="small muted">Carregando…</p>
            : brand.error ? <Alert tone="danger">Não foi possível listar as fotos oficiais.</Alert>
            : (brand.data ?? []).length === 0 ? <p className="small muted">Nenhuma foto oficial cadastrada ainda.</p>
            : <div className="studio-assets">{(brand.data ?? []).map((f) => (
              <button key={f.name} type="button" aria-label={`Usar foto oficial ${f.name}`} onClick={() => void pickPath('studio-brand', `brand:fotos/${f.name}`, `fotos/${f.name}`)}>
                <SignedThumb bucket="studio-brand" path={`fotos/${f.name}`} alt="" />
              </button>))}</div>
        )}
        {tab === 'ai' && aiSize && <AiGenerate size={aiSize} projectId={projectId} onDone={(r) => { onPick(r); onOpenChange(false); }} />}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ IA visual
export function AiGenerate({ size, projectId, onDone, edit }: {
  size: { width: number; height: number }; projectId?: string; onDone: (p: Picked) => void; edit?: { assetId: string };
}) {
  const st = useStudioStatus();
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const run = useMutation({
    mutationFn: () => generateImage({ mode: edit ? 'edit' : 'generate', prompt: prompt.trim(), width: size.width, height: size.height, project_id: projectId, input_asset_id: edit?.assetId }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['studio-status'] });
      void qc.invalidateQueries({ queryKey: ['studio-assets'] });
      onDone({ ref: `asset:${r.asset_id}`, width: r.width, height: r.height });
      setPrompt('');
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ['studio-status'] }),
  });
  if (st.isPending) return <p className="small muted">Verificando disponibilidade…</p>;
  const s = st.data;
  if (!s?.ai_enabled) {
    return <Alert tone="info" title="IA visual indisponível">A franqueadora ainda não liberou a geração de imagens. Você pode enviar fotos próprias ou usar as fotos oficiais.</Alert>;
  }
  const left = Math.max(0, s.daily_limit - s.used_today);
  const id = edit ? 'ai-edit' : 'ai-gen';
  return (
    <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); if (prompt.trim().length >= 8 && left > 0) run.mutate(); }}>
      {run.error && <Alert tone="danger">{studioErrorText(run.error)}</Alert>}
      <div className="field">
        <label htmlFor={id}>{edit ? 'O que mudar nesta imagem?' : 'Descreva a imagem'}</label>
        <textarea id={id} className="textarea" rows={3} maxLength={2000} value={prompt} onChange={(e) => setPrompt(e.target.value)} aria-describedby={`${id}-h`}
          placeholder={edit ? 'Ex.: deixar o fundo mais escuro e quente' : 'Ex.: picanha fatiada na tábua de madeira, luz quente, fundo escuro'} />
        <span id={`${id}-h`} className="hint">
          Textos, preços e logotipos não são gerados pela IA: adicione-os como camadas. {left} de {s.daily_limit} gerações restantes hoje.
        </span>
      </div>
      <button className="btn btn-primary" disabled={run.isPending || prompt.trim().length < 8 || left === 0}>
        <Sparkles size={16} aria-hidden="true" />{run.isPending ? 'Gerando… (pode levar até 1 minuto)' : edit ? 'Editar com IA' : 'Gerar imagem'}
      </button>
      <span className="xs muted">Imagens geradas por IA podem conter marca d'água invisível (SynthID) do provedor.</span>
    </form>
  );
}

// ------------------------------------------------------------------ separação em camadas
/**
 * Separa a imagem selecionada em camadas com o Nano Banana 3: fundo reconstruído + elementos com transparência.
 * Roda no servidor em segundo plano (pode levar alguns minutos); aqui só acompanhamos o registro da geração.
 * `target`: 'brand' grava ativos oficiais (templates da franqueadora); 'user', imagens privadas do usuário.
 */
export function SplitLayers({ open, onOpenChange, source, target, projectId, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; source: string | null; target: 'user' | 'brand'; projectId?: string;
  onDone: (layers: LayerOut[], names: string[]) => void;
}) {
  const st = useStudioStatus();
  const qc = useQueryClient();
  const [count, setCount] = useState(4);
  const [hint, setHint] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const run = useMutation({
    mutationFn: async () => {
      const ac = new AbortController();
      abort.current = ac;
      const r = await startLayerSplit({ source: source!, layers: count, hint: hint.trim(), target, project_id: projectId });
      void qc.invalidateQueries({ queryKey: ['studio-status'] });
      return waitLayerSplit(r.generation_id, ac.signal);
    },
    onSuccess: (layers) => {
      onDone(layers, hint.split(',').map((x) => x.trim()).filter(Boolean));
      setHint('');
      onOpenChange(false);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['studio-status'] });
      void qc.invalidateQueries({ queryKey: ['studio-assets'] });
    },
  });
  const close = (o: boolean) => { if (!o) abort.current?.abort(); onOpenChange(o); };
  const s = st.data;
  const left = s ? Math.max(0, s.daily_limit - s.used_today) : 0;
  return (
    <Modal open={open} onOpenChange={close} title="Separar em camadas com IA"
      description="A IA divide a imagem em fundo e elementos com transparência, na mesma posição, para você mover, trocar ou apagar cada parte.">
      {st.isPending ? <p className="small muted">Verificando disponibilidade…</p>
        : !s?.ai_enabled ? <Alert tone="info" title="IA visual indisponível">A franqueadora ainda não liberou a IA visual.</Alert>
        : (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); if (source && left > 0) run.mutate(); }}>
            {run.error && <Alert tone="danger">{studioErrorText(run.error)}</Alert>}
            <div className="field">
              <label htmlFor="split-count">Quantidade de camadas</label>
              <select id="split-count" className="input" value={count} disabled={run.isPending} onChange={(e) => setCount(Number(e.target.value))} aria-describedby="split-count-h">
                {[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} camadas (fundo + {n - 1} elementos)</option>)}
              </select>
              <span id="split-count-h" className="hint">Cada camada conta como uma imagem no orçamento de IA da rede. Usa 1 das suas {left} gerações restantes hoje.</span>
            </div>
            <div className="field">
              <label htmlFor="split-hint">Elementos a separar (opcional)</label>
              <input id="split-hint" className="input" maxLength={300} value={hint} disabled={run.isPending} onChange={(e) => setHint(e.target.value)}
                placeholder="Ex.: boi, moto, faixa de texto" aria-describedby="split-hint-h" />
              <span id="split-hint-h" className="hint">Separe por vírgulas, do fundo para a frente. Os nomes viram os nomes das camadas. Textos, preços e logotipos saem em camadas próprias para você apagar e refazer como texto editável ou logotipo oficial.</span>
            </div>
            {run.isPending && (
              <Alert tone="info" title="Separando a imagem…">Isso pode levar alguns minutos. Mantenha esta janela aberta.</Alert>
            )}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={() => close(false)}>{run.isPending ? 'Parar de acompanhar' : 'Cancelar'}</button>
              <button className="btn btn-primary" disabled={!source || run.isPending || left === 0}>
                <Layers size={16} aria-hidden="true" />{run.isPending ? 'Separando…' : 'Separar imagem'}
              </button>
            </div>
            <span className="xs muted">A imagem original continua salva e pode ser recuperada com Desfazer. Imagens geradas por IA podem conter marca d'água invisível (SynthID).</span>
          </form>
        )}
    </Modal>
  );
}
