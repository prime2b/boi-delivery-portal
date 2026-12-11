// Painel · editor de template oficial (/admin/studio/templates/:id). A franqueadora monta a peça com fotos e
// logotipos oficiais, marca quais camadas o franqueado pode editar (texto com limites; imagem substituível),
// define a audiência e publica uma versão imutável. Rascunho salvo automaticamente.
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Image as ImageIcon, Layers, Redo2, Rocket, Shapes, Type, Undo2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, StateBox, StatusBadge } from '../../../components/ui';
import AudienceEditor, { type AudienceValue, describeAudience, loadAudience, saveAudience } from '../../../components/AudienceEditor';
import Canvas from '../../studio/Canvas';
import {
  type Composition, type Editable, type EditableSpec, explodeImageLayer, FORMATS, type Layer, newId, parseComposition, renderLoad, usePublishedBrandKit, useResolver,
} from '../../studio/api';
import { ColorField, ImagePicker, LayerList, Properties, RenderLoadNote, SplitLayers, updateLayer, useHistory } from '../../studio/parts';
import '../../studio/studio.css';

type Tpl = {
  id: string; title: string; description: string | null; campaign_id: string | null; draft_composition: Composition; draft_editable: Editable;
  status: 'draft' | 'published' | 'archived'; current_version_id: string | null; updated_at: string; template_versions: { version: number; created_at: string }[];
};

export default function TemplateEditor() {
  const { id = '' } = useParams();
  const q = useQuery({
    queryKey: ['admin-template', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('templates').select('*,template_versions!template_versions_template_id_fkey(version,created_at)').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const audience = await loadAudience('template', id);
      return { tpl: { ...(data as unknown as Tpl), draft_composition: parseComposition(data.draft_composition) }, audience };
    },
  });
  if (q.isPending) return <div className="card card-pad"><LoadingRows rows={6} label="Carregando template" /></div>;
  if (q.error) return <StateBox kind="error" title="Não foi possível abrir o template" text={friendlyError(q.error)} action={<button className="btn btn-secondary" onClick={() => q.refetch()}>Tentar novamente</button>} />;
  if (!q.data) return <StateBox kind="forbidden" title="Template não encontrado" text="Ele pode ter sido removido." action={<Link className="btn btn-secondary" to="/admin/studio/templates">Voltar</Link>} />;
  return <Editor key={q.data.tpl.id} tpl={q.data.tpl} audience0={q.data.audience} />;
}

function Editor({ tpl: initial, audience0 }: { tpl: Tpl; audience0: AudienceValue }) {
  const qc = useQueryClient();
  const [tpl, setTpl] = useState(initial);
  const [editable, setEditable] = useState<Editable>(initial.draft_editable ?? {});
  const [audience, setAudience] = useState(audience0);
  const kit = usePublishedBrandKit();
  const brandColors = kit.data?.colors ?? [];
  const logos = kit.data?.logos ?? [];
  const h = useHistory(initial.draft_composition);
  const comp = h.comp;
  const { resolve, loading: resolving } = useResolver(comp, logos);
  const load = renderLoad(comp, resolve);
  const tooHeavy = !resolving && !load.ok;
  const [selected, setSelected] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | 'new' | string>(null);
  const [split, setSplit] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger' | 'warning'; text: string } | null>(null);
  const [confirm, setConfirm] = useState<null | 'publish' | 'archive'>(null);
  const sel = comp.layers.find((l) => l.id === selected) ?? null;
  const archived = tpl.status === 'archived';

  // Remove marcações de camadas excluídas.
  const cleanEditable = (c: Composition, e: Editable) => Object.fromEntries(Object.entries(e).filter(([k]) => c.layers.some((l) => l.id === k)));

  const [save, setSave] = useState<'idle' | 'saving' | 'error'>('idle');
  const [savedJson, setSavedJson] = useState(() => JSON.stringify([initial.draft_composition, initial.draft_editable ?? {}]));
  const last = useRef(savedJson);
  useEffect(() => {
    if (archived) return;
    const ed = cleanEditable(h.committed, editable);
    const json = JSON.stringify([h.committed, ed]);
    if (json === last.current) return;
    const t = setTimeout(async () => {
      setSave('saving');
      const { error } = await supabase.from('templates').update({ draft_composition: h.committed as never, draft_editable: ed as never }).eq('id', tpl.id);
      if (error) { setSave('error'); return; }
      last.current = json;
      setSavedJson(json);
      setSave('idle');
    }, 900);
    return () => clearTimeout(t);
  }, [h.committed, editable, tpl.id, archived]);

  const setLayer = (id: string, patch: Partial<Layer>, key?: string) => h.apply(updateLayer(comp, id, patch), true, key ?? null);
  const add = (l: Layer) => { h.apply({ ...comp, layers: [...comp.layers, l] }); setSelected(l.id); };
  const placeImage = (p: { ref: string; width: number; height: number }) => {
    if (picker && picker !== 'new') { setLayer(picker, { src: p.ref, crop: { x: 0.5, y: 0.5, zoom: 1 } } as Partial<Layer>); return; }
    const hh = Math.round(Math.min(comp.height, (comp.width * p.height) / p.width));
    add({ id: newId(comp.layers, 'foto'), type: 'image', src: p.ref, x: 0, y: 0, w: comp.width, h: hh, crop: { x: 0.5, y: 0.5, zoom: 1 } });
  };
  const reorder = (id: string, dir: 1 | -1) => {
    const i = comp.layers.findIndex((l) => l.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= comp.layers.length) return;
    const layers = [...comp.layers];
    [layers[i], layers[j]] = [layers[j]!, layers[i]!];
    h.apply({ ...comp, layers });
  };
  const setSpec = (id: string, spec: EditableSpec | null) => setEditable((e) => { const n = { ...e }; if (spec) n[id] = spec; else delete n[id]; return n; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'Escape') { setSelected(null); return; }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || archived) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) h.redo(); else h.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); h.redo(); return; }
      if (!sel || sel.locked) return;
      const step = e.shiftKey ? 10 : 1;
      const d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
      if (d) { e.preventDefault(); setLayer(sel.id, { x: sel.x + d[0]!, y: sel.y + d[1]! }, `nudge-${sel.id}`); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); h.apply({ ...comp, layers: comp.layers.filter((l) => l.id !== sel.id) }); setSelected(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const meta = useMutation({
    mutationFn: async (patch: { title?: string; description?: string | null; campaign_id?: string | null }) => {
      const { error } = await supabase.from('templates').update(patch).eq('id', tpl.id); if (error) throw error; return patch;
    },
    onSuccess: (p) => { setTpl((t) => ({ ...t, ...p })); void qc.invalidateQueries({ queryKey: ['admin-templates'] }); },
    onError: (e) => setMsg({ tone: 'danger', text: friendlyError(e) }),
  });
  const saveAud = useMutation({
    mutationFn: () => saveAudience('template', tpl.id, audience),
    onSuccess: () => setMsg({ tone: 'success', text: 'Audiência salva.' }),
    onError: (e) => setMsg({ tone: 'danger', text: friendlyError(e) }),
  });
  const publish = useMutation({
    mutationFn: async () => {
      const ed = cleanEditable(h.committed, editable);
      const up = await supabase.from('templates').update({ draft_composition: h.committed as never, draft_editable: ed as never }).eq('id', tpl.id);
      if (up.error) throw up.error;
      last.current = JSON.stringify([h.committed, ed]);
      setSavedJson(last.current);
      await saveAudience('template', tpl.id, audience);
      const { data: v, error } = await supabase.rpc('publish_template', { p_id: tpl.id });
      if (error) throw error;
      return v as number;
    },
    onSuccess: (v) => { setConfirm(null); setTpl((t) => ({ ...t, status: 'published' })); setMsg({ tone: 'success', text: `Versão ${v} publicada. Projetos já criados continuam na versão anterior.` }); void qc.invalidateQueries({ queryKey: ['admin-template', tpl.id] }); void qc.invalidateQueries({ queryKey: ['admin-templates'] }); },
    onError: (e) => { setConfirm(null); setMsg({ tone: 'danger', text: friendlyError(e) }); },
  });
  const archive = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('archive_template', { p_id: tpl.id }); if (error) throw error; },
    onSuccess: () => { setConfirm(null); setTpl((t) => ({ ...t, status: 'archived' })); void qc.invalidateQueries({ queryKey: ['admin-templates'] }); },
    onError: (e) => { setConfirm(null); setMsg({ tone: 'danger', text: friendlyError(e) }); },
  });
  const campaigns = useQuery({ queryKey: ['campaign-options'], queryFn: async () => (await supabase.from('campaigns').select('id,title').order('created_at', { ascending: false }).limit(100)).data ?? [] });

  const fmt = FORMATS.find((f) => f.width === comp.width && f.height === comp.height);
  const editableCount = Object.keys(cleanEditable(comp, editable)).length;
  const versions = [...(tpl.template_versions ?? [])].sort((a, b) => b.version - a.version);

  return (
    <>
      <PageHead title={tpl.title} crumbs={[{ to: '/admin/studio/templates', label: 'Templates do Studio' }, { label: tpl.title }]}
        desc="Monte a peça com fotos e logotipos oficiais e marque o que o franqueado pode editar."
        actions={<StatusBadge status={tpl.status} />} />
      {msg && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      {!kit.isPending && !kit.data && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone="warning" title="Brand Kit não publicado">Publique o Brand Kit (com ao menos um logotipo) antes de publicar templates.</Alert></div>}
      <div className="studio">
        <section className="card studio-panel" aria-labelledby="te-layers">
          <h2 id="te-layers"><Layers size={18} aria-hidden="true" />Camadas</h2>
          <LayerList comp={comp} selected={selected} onSelect={setSelected} status={(l) => (editable[l.id] ? 'editável' : null)} />
          {!archived && (
            <div className="row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => add({ id: newId(comp.layers, 'texto'), type: 'text', x: 60, y: Math.round(comp.height * 0.7), w: comp.width - 120, h: 180, text: 'Título da campanha', font: 'Nunito', weight: 900, size: 84, color: '#FFFFFF', align: 'center', lineHeight: 1.05, uppercase: true })}><Type size={14} aria-hidden="true" />Texto</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => add({ id: newId(comp.layers, 'forma'), type: 'shape', shape: 'rect', x: 40, y: Math.round(comp.height * 0.68), w: comp.width - 80, h: 220, fill: brandColors[0]?.toUpperCase() ?? '#781215', radius: 12 })}><Shapes size={14} aria-hidden="true" />Forma</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPicker('new')}><ImageIcon size={14} aria-hidden="true" />Foto oficial</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={logos.length === 0} onClick={() => logos[0] && add({ id: newId(comp.layers, 'logo'), type: 'logo', logo: logos[0].key, x: comp.width - 280, y: 40, w: 240, h: 240, locked: true })}>Logotipo</button>
            </div>
          )}
        </section>

        <section aria-label="Área de edição">
          <div className="studio-toolbar">
            <button type="button" className="icon-btn" onClick={h.undo} disabled={!h.canUndo || archived} aria-label="Desfazer (Ctrl+Z)"><Undo2 size={18} aria-hidden="true" /></button>
            <button type="button" className="icon-btn" onClick={h.redo} disabled={!h.canRedo || archived} aria-label="Refazer (Ctrl+Shift+Z)"><Redo2 size={18} aria-hidden="true" /></button>
            <span className="studio-save" role="status" aria-live="polite">{{ saved: 'Rascunho salvo', saving: 'Salvando…', pending: 'Alterações não salvas…', error: 'Erro ao salvar' }[save === 'idle' ? (JSON.stringify([h.committed, cleanEditable(h.committed, editable)]) === savedJson ? 'saved' : 'pending') : save]}</span>
            <div className="grow" />
            <label className="row small" style={{ gap: 'var(--sp-2)' }}>
              <span style={{ fontWeight: 600 }}>Formato</span>
              <select className="input" disabled={archived} value={fmt?.key ?? ''} onChange={(e) => { const f = FORMATS.find((x) => x.key === e.target.value); if (f) h.apply({ ...comp, width: f.width, height: f.height }); }}>
                {!fmt && <option value="">{comp.width}×{comp.height}</option>}
                {FORMATS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </label>
          </div>
          <div className="studio-stage-wrap">
            <Canvas comp={comp} resolve={resolve} selected={selected} onSelect={setSelected} label={`Prévia do template ${tpl.title}`}
              canMove={(l) => !archived && !l.locked} isEditable={(l) => !!editable[l.id]}
              onChange={archived ? undefined : (id, p, commit) => h.apply(updateLayer(comp, id, p), commit, null)} />
          </div>
        </section>

        <section className="card studio-panel studio-props" aria-label="Propriedades e publicação">
          {sel && !archived ? (
            <>
              <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setSelected(null)}>Fechar camada (Esc)</button>
              <EditableConfig layer={sel} spec={editable[sel.id]} onChange={(s) => setSpec(sel.id, s)} />
              <Properties comp={comp} layer={sel} brandColors={brandColors} logos={logos} set={(p, key) => setLayer(sel.id, p, key)}
                onPickImage={() => setPicker(sel.id)} onSeparate={() => setSplit(sel.id)} onReorder={(d) => reorder(sel.id, d)}
                onDuplicate={() => add({ ...sel, id: newId(comp.layers, sel.type), x: sel.x + 24, y: sel.y + 24 })}
                onDelete={() => { h.apply({ ...comp, layers: comp.layers.filter((l) => l.id !== sel.id) }); setSelected(null); }} />
            </>
          ) : (
            <div className="stack" style={{ gap: 'var(--sp-3)' }}>
              <div className="field"><label htmlFor="te-title">Título</label>
                <input id="te-title" className="input" maxLength={120} defaultValue={tpl.title} disabled={archived} onBlur={(e) => { const t = e.target.value.trim(); if (t.length >= 2 && t !== tpl.title) meta.mutate({ title: t }); }} /></div>
              <div className="field"><label htmlFor="te-desc">Descrição (opcional)</label>
                <textarea id="te-desc" className="textarea" rows={2} maxLength={1000} defaultValue={tpl.description ?? ''} disabled={archived} onBlur={(e) => { const d = e.target.value.trim() || null; if (d !== tpl.description) meta.mutate({ description: d }); }} /></div>
              <div className="field"><label htmlFor="te-camp">Campanha</label>
                <select id="te-camp" className="input" value={tpl.campaign_id ?? ''} disabled={archived} onChange={(e) => meta.mutate({ campaign_id: e.target.value || null })}>
                  <option value="">Sem campanha</option>
                  {(campaigns.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
                <span className="hint">O template aparece em "Abrir no Studio" na página da campanha.</span></div>
              <ColorField id="te-bg" label="Cor de fundo" value={comp.background} brand={brandColors} disabled={archived} onChange={(v) => h.apply({ ...comp, background: v }, true, 'bg')} />
              <div className="stack-sm">
                <AudienceEditor value={audience} onChange={setAudience} disabled={archived} />
                <button type="button" className="btn btn-secondary btn-sm" disabled={saveAud.isPending || archived} onClick={() => saveAud.mutate()}>Salvar audiência</button>
              </div>
            </div>
          )}
          <div className="stack-sm" style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--sp-4)' }}>
            <p className="small muted">{editableCount} campo(s) editável(is) · audiência: {describeAudience(audience)}</p>
            {!resolving && <RenderLoadNote load={load} comp={comp} />}
            {!archived && <button type="button" className="btn btn-primary" disabled={publish.isPending || editableCount === 0 || tooHeavy} onClick={() => setConfirm('publish')}><Rocket size={16} aria-hidden="true" />Publicar nova versão</button>}
            {editableCount === 0 && !archived && <span className="hint">Marque ao menos uma camada como editável para publicar.</span>}
            {tpl.status === 'published' && <button type="button" className="btn btn-ghost" onClick={() => setConfirm('archive')}><Archive size={16} aria-hidden="true" />Arquivar template</button>}
            {versions.length > 0 && (
              <ul className="list-plain xs muted">{versions.slice(0, 5).map((v) => <li key={v.version}>Versão {v.version} · {fmtDateTime(v.created_at)}</li>)}</ul>
            )}
          </div>
        </section>
      </div>
      <ImagePicker open={!!picker} onOpenChange={(o) => !o && setPicker(null)} onPick={placeImage} scope="brand" />
      <SplitLayers open={!!split} onOpenChange={(o) => !o && setSplit(null)} target="brand"
        source={(() => { const l = comp.layers.find((x) => x.id === split); return l?.type === 'image' ? l.src : null; })()}
        onDone={(layers, names) => { if (split) { h.apply(explodeImageLayer(comp, split, layers, names)); setSelected(null); } }} />
      <Modal open={confirm === 'publish'} onOpenChange={(o) => !o && setConfirm(null)} title="Publicar nova versão?"
        description="A versão fica imutável e disponível para a audiência, que é notificada. Projetos criados antes continuam na versão em que foram criados.">
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={publish.isPending} onClick={() => publish.mutate()}>{publish.isPending ? 'Publicando…' : 'Publicar'}</button>
        </div>
      </Modal>
      <Modal open={confirm === 'archive'} onOpenChange={(o) => !o && setConfirm(null)} title="Arquivar template?"
        description="Ele some da lista dos franqueados e projetos baseados nele deixam de exportar como template oficial.">
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>Cancelar</button>
          <button type="button" className="btn btn-danger" disabled={archive.isPending} onClick={() => archive.mutate()}>Arquivar</button>
        </div>
      </Modal>
    </>
  );
}

function EditableConfig({ layer, spec, onChange }: { layer: Layer; spec: EditableSpec | undefined; onChange: (s: EditableSpec | null) => void }) {
  if (layer.type !== 'text' && layer.type !== 'image') return <p className="small muted">Formas e logotipos ficam sempre bloqueados para o franqueado.</p>;
  const on = !!spec;
  const id = `ed-${layer.id}`;
  return (
    <fieldset className="stack-sm card" style={{ padding: 'var(--sp-3)', margin: 0, background: 'var(--info-bg)' }}>
      <legend className="sr-only">Permissão do franqueado</legend>
      <label className="toggle"><input type="checkbox" checked={on}
        onChange={(e) => onChange(e.target.checked ? (layer.type === 'text' ? { maxChars: Math.max(10, Math.min(200, layer.text.length + 10)), maxLines: 2, label: layer.name } : { replace: true, label: layer.name }) : null)} />
        {layer.type === 'text' ? 'Franqueado pode editar este texto' : 'Franqueado pode trocar esta imagem'}</label>
      {on && (
        <>
          <div className="field"><label htmlFor={`${id}-label`}>Rótulo do campo</label>
            <input id={`${id}-label`} className="input" maxLength={60} value={spec?.label ?? ''} onChange={(e) => onChange({ ...spec, label: e.target.value || undefined })} placeholder={layer.type === 'text' ? 'Ex.: Cidade' : 'Ex.: Foto do produto'} /></div>
          {layer.type === 'text' && (
            <div className="studio-mini-grid">
              <div className="field"><label htmlFor={`${id}-max`}>Máx. caracteres</label>
                <input id={`${id}-max`} className="input" type="number" min={1} max={500} value={spec?.maxChars ?? 40} onChange={(e) => onChange({ ...spec, maxChars: Math.max(1, Math.min(500, Number(e.target.value) || 1)) })} /></div>
              <div className="field"><label htmlFor={`${id}-lines`}>Máx. linhas</label>
                <input id={`${id}-lines`} className="input" type="number" min={1} max={10} value={spec?.maxLines ?? 2} onChange={(e) => onChange({ ...spec, maxLines: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} /></div>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
