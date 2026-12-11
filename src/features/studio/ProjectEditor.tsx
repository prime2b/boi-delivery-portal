// Editor de peças do portal (/portal/studio/:id). Template oficial: só os campos liberados; criação livre: edição
// completa com envio para aprovação humana antes de exportar. Salvamento automático; exportação sempre no servidor.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2, Copy, Download, Image as ImageIcon, Layers, Redo2, Send, Shapes, Sparkles, Type, Undo2, Unlock, XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { fmtDateTime } from '../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, StateBox } from '../../components/ui';
import Canvas from './Canvas';
import {
  type BrandKit, type Composition, conformance, explodeImageLayer, exportProject, FORMATS, type Layer, newId, parseComposition, type Project,
  renderLoad, renderPreview, STATUS_LABEL, studioErrorText, type TemplateVersion, usePublishedBrandKit, useResolver, wrapText,
} from './api';
import { AiGenerate, ColorField, CropFields, ImagePicker, LayerList, Properties, RenderLoadNote, SplitLayers, updateLayer, useHistory } from './parts';
import './studio.css';

type Review = { decision: string; note: string | null; created_at: string };
type Loaded = { project: Project; tv: TemplateVersion | null; reviews: Review[] };

export default function ProjectEditor() {
  const { id = '' } = useParams();
  const q = useQuery({
    queryKey: ['studio-project', id],
    queryFn: async (): Promise<Loaded | null> => {
      const { data, error } = await supabase.from('studio_projects').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const project = { ...(data as unknown as Project), composition: parseComposition(data.composition) };
      let tv: TemplateVersion | null = null;
      if (project.template_version_id) {
        const r = await supabase.from('template_versions').select('id,template_id,version,composition,editable,brand_kit_version_id').eq('id', project.template_version_id).maybeSingle();
        tv = (r.data as unknown as TemplateVersion | null) ?? null;
      }
      const rv = await supabase.from('studio_reviews').select('decision,note,created_at').eq('project_id', id).order('created_at', { ascending: false });
      return { project, tv, reviews: (rv.data ?? []) as Review[] };
    },
  });
  if (q.isPending) return <div className="card card-pad"><LoadingRows rows={6} label="Carregando projeto" /></div>;
  if (q.error) return <StateBox kind="error" title="Não foi possível abrir o projeto" text={friendlyError(q.error)} action={<button className="btn btn-secondary" onClick={() => q.refetch()}>Tentar novamente</button>} />;
  if (!q.data) return <StateBox kind="forbidden" title="Projeto não encontrado" text="Ele pode ter sido excluído ou você não tem mais acesso." action={<Link className="btn btn-secondary" to="/portal/studio">Voltar ao Studio</Link>} />;
  return <Editor key={q.data.project.id} data={q.data} />;
}

function Editor({ data }: { data: Loaded }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [project, setProject] = useState(data.project);
  const tv = data.tv;
  const isTemplate = project.kind === 'template';
  const editable = useMemo(() => (isTemplate ? tv?.editable ?? {} : {}), [isTemplate, tv]);
  const kit = usePublishedBrandKit(isTemplate ? tv?.brand_kit_version_id : null);
  const brand: BrandKit | null = kit.data ?? null;
  const brandColors = brand?.colors ?? [];
  const logos = brand?.logos ?? [];
  const h = useHistory(project.composition);
  const comp = h.comp;
  const { resolve, loading: resolving } = useResolver(comp, logos);
  const load = renderLoad(comp, resolve);
  const tooHeavy = !resolving && !load.ok;
  const [selected, setSelected] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | { target: 'new' | string }>(null);
  const [split, setSplit] = useState<string | null>(null);
  const [confirmFree, setConfirmFree] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger' | 'warning'; text: string } | null>(null);

  const readOnly = project.status === 'in_review' || project.status === 'rejected' || project.status === 'revoked';
  const sel = comp.layers.find((l) => l.id === selected) ?? null;
  const why = isTemplate && tv ? conformance(tv.composition, tv.editable, comp) : null;

  // ---------------------------------------------------------------- salvamento automático
  const [save, setSave] = useState<'idle' | 'saving' | 'error'>('idle');
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(project.composition));
  const lastSaved = useRef(savedJson);
  useEffect(() => {
    const json = JSON.stringify(h.committed);
    if (json === lastSaved.current || readOnly) return;
    // Template: só salva se continuar conforme (o banco converteria silenciosamente em criação livre).
    if (isTemplate && tv && conformance(tv.composition, tv.editable, h.committed)) return;
    const t = setTimeout(async () => {
      setSave('saving');
      const { data: row, error } = await supabase.from('studio_projects').update({ composition: h.committed as never }).eq('id', project.id).select('kind,status,content_hash,converted_at').single();
      if (error) { setSave('error'); return; }
      lastSaved.current = json;
      setSavedJson(json);
      setSave('idle');
      setProject((p) => ({ ...p, ...(row as Partial<Project>), composition: h.committed }));
      if (row.kind !== project.kind) setMessage({ tone: 'warning', text: 'A peça saiu do padrão do template e virou criação livre. Ela precisa de aprovação antes de exportar.' });
      void qc.invalidateQueries({ queryKey: ['studio-projects'] });
    }, 900);
    return () => clearTimeout(t);
  }, [h.committed, isTemplate, tv, readOnly, project.id, project.kind, qc]);

  const flush = useCallback(async () => {
    const json = JSON.stringify(h.committed);
    if (json === lastSaved.current) return true;
    if (isTemplate && tv && conformance(tv.composition, tv.editable, h.committed)) return false;
    const { error } = await supabase.from('studio_projects').update({ composition: h.committed as never }).eq('id', project.id);
    if (error) return false;
    lastSaved.current = json;
    setSavedJson(json);
    setSave('idle');
    return true;
  }, [h.committed, isTemplate, tv, project.id]);

  // ---------------------------------------------------------------- edição
  const canMove = (l: Layer) => !readOnly && !isTemplate && !l.locked;
  const setLayer = (id: string, patch: Partial<Layer>, key?: string) => h.apply(updateLayer(comp, id, patch), true, key ?? null);
  const add = (l: Layer) => { h.apply({ ...comp, layers: [...comp.layers, l] }); setSelected(l.id); };
  const addText = () => add({ id: newId(comp.layers, 'texto'), type: 'text', x: Math.round(comp.width * 0.1), y: Math.round(comp.height * 0.4), w: Math.round(comp.width * 0.8), h: 180,
    text: 'Seu texto aqui', font: 'Nunito', weight: 900, size: 80, color: brandColors[0]?.toUpperCase() ?? '#26130F', align: 'center', lineHeight: 1.1 });
  const addShape = () => add({ id: newId(comp.layers, 'forma'), type: 'shape', shape: 'rect', x: Math.round(comp.width * 0.1), y: Math.round(comp.height * 0.7), w: Math.round(comp.width * 0.8), h: 160, fill: brandColors[1]?.toUpperCase() ?? '#FFD03C', radius: 16 });
  const addLogo = () => logos[0] && add({ id: newId(comp.layers, 'logo'), type: 'logo', logo: logos[0].key, x: comp.width - 280, y: 40, w: 240, h: 240 });
  const placeImage = (p: { ref: string; width: number; height: number }) => {
    if (picker?.target && picker.target !== 'new') { setLayer(picker.target, { src: p.ref, crop: { x: 0.5, y: 0.5, zoom: 1 } } as Partial<Layer>); return; }
    const w = comp.width, hh = Math.round(Math.min(comp.height, (w * p.height) / p.width));
    add({ id: newId(comp.layers, 'imagem'), type: 'image', src: p.ref, x: 0, y: Math.round((comp.height - hh) / 2), w, h: hh, crop: { x: 0.5, y: 0.5, zoom: 1 } });
  };
  const reorder = (id: string, dir: 1 | -1) => {
    const i = comp.layers.findIndex((l) => l.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= comp.layers.length) return;
    const layers = [...comp.layers];
    [layers[i], layers[j]] = [layers[j]!, layers[i]!];
    h.apply({ ...comp, layers });
  };
  const duplicate = (l: Layer) => add({ ...l, id: newId(comp.layers, l.type), x: l.x + 24, y: l.y + 24, locked: undefined });
  const remove = (id: string) => { h.apply({ ...comp, layers: comp.layers.filter((l) => l.id !== id) }); setSelected(null); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) { setSelected(null); return; }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || readOnly) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) h.redo(); else h.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); h.redo(); return; }
      if (!sel || !canMove(sel)) return;
      const step = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) { e.preventDefault(); setLayer(sel.id, { x: sel.x + d[0]!, y: sel.y + d[1]! }, `nudge-${sel.id}`); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(sel.id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---------------------------------------------------------------- ações
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['studio-project', project.id] }); void qc.invalidateQueries({ queryKey: ['studio-projects'] }); };
  const exp = useMutation({
    mutationFn: async (format: 'png' | 'jpg') => { if (!(await flush())) throw new Error('Salve as alterações antes de exportar.'); return exportProject(project.id, format); },
    onSuccess: (r) => setMessage({ tone: 'success', text: `Arquivo gerado (${r.width}×${r.height}). O download começou.` }),
    onError: (e) => setMessage({ tone: 'danger', text: studioErrorText(e) }),
  });
  const submit = useMutation({
    mutationFn: async () => {
      if (!(await flush())) throw new Error('Não foi possível salvar antes de enviar.');
      const { data: v, error } = await supabase.rpc('studio_submit', { p_project: project.id });
      if (error) throw error;
      try { await renderPreview(project.id, v as string); return true; } catch { return false; }
    },
    onSuccess: (preview) => {
      setProject((p) => ({ ...p, status: 'in_review' }));
      setMessage({ tone: preview ? 'success' : 'warning', text: preview ? 'Enviado para aprovação. Você será notificado da decisão.' : 'Enviado para aprovação, mas a prévia não foi gerada; o revisor verá a composição no editor.' });
      refresh();
    },
    onError: (e) => setMessage({ tone: 'danger', text: friendlyError(e) }),
  });
  const cancel = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('studio_cancel_submission', { p_project: project.id }); if (error) throw error; },
    onSuccess: () => { setProject((p) => ({ ...p, status: 'draft' })); setMessage(null); refresh(); },
    onError: (e) => setMessage({ tone: 'danger', text: friendlyError(e) }),
  });
  const toFree = useMutation({
    mutationFn: async () => { if (!(await flush())) throw new Error('Não foi possível salvar.'); const { error } = await supabase.rpc('studio_convert_to_free', { p_project: project.id }); if (error) throw error; },
    onSuccess: () => { setProject((p) => ({ ...p, kind: 'free' })); setConfirmFree(false); setMessage({ tone: 'warning', text: 'Edição completa liberada. Esta peça agora precisa de aprovação antes de exportar.' }); refresh(); },
  });
  const dup = useMutation({
    mutationFn: async () => { const { data: v, error } = await supabase.rpc('studio_duplicate', { p_project: project.id }); if (error) throw error; return v as string; },
    onSuccess: (v) => { void qc.invalidateQueries({ queryKey: ['studio-projects'] }); nav(`/portal/studio/${v}`); },
  });
  const rename = async (title: string) => {
    const t = title.trim();
    if (!t || t === project.title) return;
    const { error } = await supabase.from('studio_projects').update({ title: t }).eq('id', project.id);
    if (!error) { setProject((p) => ({ ...p, title: t })); void qc.invalidateQueries({ queryKey: ['studio-projects'] }); }
  };

  const exportReady = isTemplate ? !why : project.status === 'approved';
  const [label, tone] = STATUS_LABEL[project.status];
  const fmt = FORMATS.find((f) => f.width === comp.width && f.height === comp.height);
  const selectedReplaceable = sel?.type === 'image' && (!isTemplate || editable[sel.id]?.replace) && !readOnly ? sel : null;

  return (
    <>
      <PageHead title={project.title} crumbs={[{ to: '/portal/studio', label: 'Marketing Studio' }, { label: project.title }]}
        desc={isTemplate ? 'Template oficial: edite somente os campos liberados. Exportação sem aprovação.' : 'Criação livre: precisa de aprovação da franqueadora antes de exportar.'}
        actions={<span className={`badge ${tone}`}>{isTemplate ? 'Template oficial' : label}</span>} />
      {message && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone={message.tone}>{message.text}</Alert></div>}
      {project.status === 'approved' && !isTemplate && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone="info">Peça aprovada. Qualquer alteração exigirá nova aprovação.</Alert></div>}
      {readOnly && (
        <div style={{ marginBottom: 'var(--sp-4)' }}>
          <Alert tone={project.status === 'in_review' ? 'info' : 'danger'} title={project.status === 'in_review' ? 'Em aprovação' : project.status === 'rejected' ? 'Peça reprovada' : 'Aprovação revogada'}>
            {project.status === 'in_review' ? 'A edição fica bloqueada enquanto a franqueadora analisa. Cancele o envio se precisar alterar.' : 'Esta peça não pode mais ser editada nem exportada. Duplique para criar uma nova versão.'}
          </Alert>
        </div>
      )}
      <div className="studio">
        {/* ---------------------------------------------------------- esquerda: camadas e inserção */}
        <section className="card studio-panel" aria-labelledby="st-layers">
          <h2 id="st-layers"><Layers size={18} aria-hidden="true" />Camadas</h2>
          <LayerList comp={comp} selected={selected} onSelect={setSelected}
            status={(l) => (isTemplate ? (editable[l.id] && (l.type === 'text' || editable[l.id]?.replace) ? 'editável' : 'bloqueada') : null)} />
          {!isTemplate && !readOnly && (
            <div className="stack-sm">
              <span className="small" style={{ fontWeight: 700 }}>Adicionar</span>
              <div className="row">
                <button type="button" className="btn btn-secondary btn-sm" onClick={addText}><Type size={14} aria-hidden="true" />Texto</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addShape}><Shapes size={14} aria-hidden="true" />Forma</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPicker({ target: 'new' })}><ImageIcon size={14} aria-hidden="true" />Imagem</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addLogo} disabled={logos.length === 0} title={logos.length === 0 ? 'Nenhum logotipo publicado no Brand Kit' : undefined}>Logotipo</button>
              </div>
            </div>
          )}
          {!readOnly && (!isTemplate || selectedReplaceable) && (
            <div className="stack-sm" style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--sp-4)' }}>
              <h2><Sparkles size={18} aria-hidden="true" />Gerar com IA</h2>
              <AiGenerate size={selectedReplaceable ? { width: selectedReplaceable.w, height: selectedReplaceable.h } : { width: comp.width, height: comp.height }} projectId={project.id}
                onDone={(p) => { if (selectedReplaceable) setLayer(selectedReplaceable.id, { src: p.ref, crop: { x: 0.5, y: 0.5, zoom: 1 } } as Partial<Layer>); else placeImage(p); }} />
              {selectedReplaceable?.src.startsWith('asset:') && (
                <details>
                  <summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>Editar a imagem selecionada com IA</summary>
                  <div style={{ marginTop: 'var(--sp-2)' }}>
                    <AiGenerate edit={{ assetId: selectedReplaceable.src.slice(6) }} size={{ width: selectedReplaceable.w, height: selectedReplaceable.h }} projectId={project.id}
                      onDone={(p) => setLayer(selectedReplaceable.id, { src: p.ref } as Partial<Layer>)} />
                  </div>
                </details>
              )}
            </div>
          )}
        </section>

        {/* ---------------------------------------------------------- centro: palco */}
        <section aria-label="Área de edição">
          <div className="studio-toolbar">
            <button type="button" className="icon-btn" onClick={h.undo} disabled={!h.canUndo || readOnly} aria-label="Desfazer (Ctrl+Z)"><Undo2 size={18} aria-hidden="true" /></button>
            <button type="button" className="icon-btn" onClick={h.redo} disabled={!h.canRedo || readOnly} aria-label="Refazer (Ctrl+Shift+Z)"><Redo2 size={18} aria-hidden="true" /></button>
            <span className="studio-save" role="status" aria-live="polite">
              {{ saved: 'Salvo automaticamente', saving: 'Salvando…', pending: 'Alterações não salvas…', error: 'Erro ao salvar — tente novamente', blocked: 'Não salvo: corrija os campos destacados' }[isTemplate && why ? 'blocked' : save === 'idle' ? (JSON.stringify(h.committed) === savedJson ? 'saved' : 'pending') : save]}
            </span>
            <div className="grow" />
            {!isTemplate && !readOnly ? (
              <label className="row small" style={{ gap: 'var(--sp-2)' }}>
                <span style={{ fontWeight: 600 }}>Formato</span>
                <select className="input" value={fmt?.key ?? ''} onChange={(e) => { const f = FORMATS.find((x) => x.key === e.target.value); if (f) h.apply({ ...comp, width: f.width, height: f.height }); }}>
                  {!fmt && <option value="">{comp.width}×{comp.height}</option>}
                  {FORMATS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                </select>
              </label>
            ) : <span className="small muted">{fmt?.label ?? `${comp.width}×${comp.height}`}</span>}
          </div>
          <div className="studio-stage-wrap">
            <Canvas comp={comp} resolve={resolve} selected={selected} onSelect={setSelected} label={`Prévia da peça ${project.title}`}
              canMove={canMove} isEditable={(l) => isTemplate && !!editable[l.id]}
              onChange={readOnly || isTemplate ? undefined : (id, p, commit) => h.apply(updateLayer(comp, id, p), commit, null)} />
          </div>
          <p className="xs muted" style={{ marginTop: 'var(--sp-2)' }}>
            {isTemplate ? 'Clique em um campo editável para selecioná-lo.' : 'Arraste para mover, use os cantos para redimensionar. Setas movem 1 px (Shift: 10 px).'}
          </p>
        </section>

        {/* ---------------------------------------------------------- direita: campos/propriedades e ações */}
        <section className="card studio-panel studio-props" aria-label="Propriedades e exportação">
          <div className="field">
            <label htmlFor="st-title">Nome do projeto</label>
            <input id="st-title" className="input" maxLength={120} defaultValue={project.title} onBlur={(e) => void rename(e.target.value)} />
          </div>
          {isTemplate ? (
            <TemplateFields comp={comp} tv={tv} readOnly={readOnly} selected={selected} onSelect={setSelected}
              set={(id, patch, key) => setLayer(id, patch, key)} onPick={(id) => setPicker({ target: id })} />
          ) : sel && !readOnly ? (
            <>
            <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setSelected(null)}>Fechar camada (Esc)</button>
            <Properties comp={comp} layer={sel} brandColors={brandColors} logos={logos} set={(p, key) => setLayer(sel.id, p, key)}
              onPickImage={() => setPicker({ target: sel.id })} onSeparate={isTemplate ? undefined : () => setSplit(sel.id)} onReorder={(d) => reorder(sel.id, d)} onDuplicate={() => duplicate(sel)} onDelete={() => remove(sel.id)} />
            </>
          ) : !readOnly ? (
            <ColorField id="st-bg" label="Cor de fundo" value={comp.background} brand={brandColors} onChange={(v) => h.apply({ ...comp, background: v }, true, 'bg')} />
          ) : null}
          {brand?.mandatory_text && <Alert tone="info" title="Texto obrigatório da marca">{brand.mandatory_text}</Alert>}

          <div className="stack-sm" style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--sp-4)' }}>
            {!resolving && <RenderLoadNote load={load} comp={comp} />}
            {isTemplate && (why
              ? <Alert tone="warning" title="Exportação bloqueada">{why}.</Alert>
              : <Alert tone="success" title="Exportação liberada.">Template oficial com alterações apenas nos campos permitidos.</Alert>)}
            {!isTemplate && project.status === 'approved' && <Alert tone="success" title="Exportação liberada.">Versão aprovada pela franqueadora.</Alert>}
            {!isTemplate && (project.status === 'draft' || project.status === 'changes_requested') && (
              <>
                <p className="small muted">Criações livres são revisadas pela franqueadora antes da exportação.</p>
                <button type="button" className="btn btn-primary" disabled={submit.isPending || comp.layers.length === 0 || tooHeavy} onClick={() => submit.mutate()}>
                  <Send size={16} aria-hidden="true" />{submit.isPending ? 'Enviando…' : 'Enviar para aprovação'}
                </button>
              </>
            )}
            {project.status === 'in_review' && <button type="button" className="btn btn-secondary" disabled={cancel.isPending} onClick={() => cancel.mutate()}><XCircle size={16} aria-hidden="true" />Cancelar envio</button>}
            {(exportReady && !readOnly) && (
              <>
                <button type="button" className="btn btn-primary" disabled={exp.isPending || tooHeavy} onClick={() => exp.mutate('png')}><Download size={16} aria-hidden="true" />{exp.isPending ? 'Gerando arquivo…' : 'Exportar PNG'}</button>
                <button type="button" className="btn btn-secondary" disabled={exp.isPending || tooHeavy} onClick={() => exp.mutate('jpg')}><Download size={16} aria-hidden="true" />Exportar JPG</button>
              </>
            )}
            {(project.status === 'rejected' || project.status === 'revoked' || isTemplate) && (
              <button type="button" className="btn btn-ghost" disabled={dup.isPending} onClick={() => dup.mutate()}><Copy size={16} aria-hidden="true" />Duplicar projeto</button>
            )}
            {isTemplate && !readOnly && (
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmFree(true)}><Unlock size={16} aria-hidden="true" />Liberar edição completa</button>
            )}
            <p className="xs muted">Sem créditos ou cobranças. Limites internos definidos pela franqueadora.</p>
          </div>

          {data.reviews.length > 0 && (
            <div className="stack-sm" style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--sp-4)' }}>
              <h2>Histórico de revisão</h2>
              <ul className="list-plain stack-sm">
                {data.reviews.map((r) => (
                  <li key={r.created_at} className="small">
                    <span className="row" style={{ gap: 6 }}>
                      {r.decision === 'approved' ? <CheckCircle2 size={14} color="var(--success)" aria-hidden="true" /> : <XCircle size={14} color="var(--danger)" aria-hidden="true" />}
                      <strong>{{ approved: 'Aprovada', changes_requested: 'Ajustes solicitados', rejected: 'Reprovada', revoked: 'Aprovação revogada' }[r.decision] ?? r.decision}</strong>
                      <span className="xs muted">{fmtDateTime(r.created_at)}</span>
                    </span>
                    {r.note && <p style={{ marginTop: 2 }}>{r.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <ImagePicker open={!!picker} onOpenChange={(o) => !o && setPicker(null)} onPick={placeImage} scope="user" projectId={project.id}
        aiSize={picker?.target && picker.target !== 'new' ? (() => { const l = comp.layers.find((x) => x.id === picker.target); return l ? { width: l.w, height: l.h } : { width: comp.width, height: comp.height }; })() : { width: comp.width, height: comp.height }} />
      <SplitLayers open={!!split} onOpenChange={(o) => !o && setSplit(null)} target="user" projectId={project.id}
        source={(() => { const l = comp.layers.find((x) => x.id === split); return l?.type === 'image' ? l.src : null; })()}
        onDone={(layers, names) => { if (split) { h.apply(explodeImageLayer(comp, split, layers, names)); setSelected(null); } }} />
      <Modal open={confirmFree} onOpenChange={setConfirmFree} title="Liberar edição completa?"
        description="A peça deixa de ser um template oficial: você poderá mudar qualquer camada, mas a exportação só será liberada depois da aprovação da franqueadora. Não é possível voltar.">
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirmFree(false)}>Manter template</button>
          <button type="button" className="btn btn-primary" disabled={toFree.isPending} onClick={() => toFree.mutate()}>Liberar e virar criação livre</button>
        </div>
        {toFree.error && <Alert tone="danger">{friendlyError(toFree.error)}</Alert>}
      </Modal>
    </>
  );
}

/** Campos liberados do template oficial (painel direito, como no protótipo P0). */
function TemplateFields({ comp, tv, readOnly, selected, onSelect, set, onPick }: {
  comp: Composition; tv: TemplateVersion | null; readOnly: boolean; selected: string | null; onSelect: (id: string) => void;
  set: (id: string, patch: Partial<Layer>, key?: string) => void; onPick: (id: string) => void;
}) {
  if (!tv) return <Alert tone="info">Este template foi atualizado pela franqueadora. Seus campos continuam valendo para a versão em que a peça foi criada.</Alert>;
  const fields = comp.layers.filter((l) => tv.editable[l.id] && (l.type === 'text' || (l.type === 'image' && tv.editable[l.id]?.replace)));
  return (
    <div className="stack" style={{ gap: 'var(--sp-3)' }}>
      <h2>Campos editáveis</h2>
      {fields.length === 0 && <p className="small muted">Este template não tem campos editáveis.</p>}
      {fields.map((l) => {
        const spec = tv.editable[l.id]!;
        const label = spec.label ?? l.name ?? (l.type === 'text' ? 'Texto' : 'Imagem');
        const id = `tf-${l.id}`;
        if (l.type === 'text') {
          const max = spec.maxChars ?? 200, maxLines = spec.maxLines ?? 3;
          const lines = wrapText(l).length;
          const err = !l.text.trim() ? 'Preencha este campo.' : lines > maxLines ? `Ocupa ${lines} linhas; o máximo é ${maxLines}. Encurte o texto.` : null;
          const Input = maxLines > 1 ? 'textarea' : 'input';
          return (
            <div key={l.id} className="field">
              <label htmlFor={id}>{label}</label>
              <Input id={id} className={maxLines > 1 ? 'textarea' : 'input'} rows={maxLines > 1 ? Math.min(4, maxLines) : undefined} maxLength={max} value={l.text} disabled={readOnly}
                aria-invalid={!!err} aria-describedby={`${id}-h`} onFocus={() => onSelect(l.id)}
                onChange={(e: { target: { value: string } }) => {
                  const v = e.target.value;
                  if (v.split('\n').length > maxLines) return; // quebras manuais além do limite
                  set(l.id, { text: v }, `text-${l.id}`);
                }} />
              <span id={`${id}-h`} className={err ? 'error-text' : 'hint'}>{err ?? `${l.text.length}/${max} caracteres · até ${maxLines} linha(s)`}</span>
            </div>
          );
        }
        return (
          <div key={l.id} className="stack-sm" aria-current={selected === l.id ? 'true' : undefined}>
            <span className="small" style={{ fontWeight: 700 }}>{label}</span>
            <button type="button" className="btn btn-secondary" disabled={readOnly} onClick={() => { onSelect(l.id); onPick(l.id); }}><ImageIcon size={16} aria-hidden="true" />Trocar imagem</button>
            {l.type === 'image' && !readOnly && <CropFields id={id} layer={l} set={(p, key) => set(l.id, p, key)} />}
          </div>
        );
      })}
    </div>
  );
}
