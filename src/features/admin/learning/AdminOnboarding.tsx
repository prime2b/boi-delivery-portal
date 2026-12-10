import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDate } from '../../../lib/format';
import { downloadPrivate } from '../../../lib/storage';
import { Alert, LoadingRows, Modal, PageHead, Progress, QueryState, StateBox } from '../../../components/ui';
import { fetchOverview, StepStatus } from '../../jornada/Jornada';

const ASSIGN_STATUS: Record<string, [string, string]> = { active: ['Em andamento', 'badge-info'], completed: ['Concluída', 'badge-success'], cancelled: ['Cancelada', ''] };
const AssignBadge = ({ s }: { s: string }) => { const [l, t] = ASSIGN_STATUS[s] ?? [s, '']; return <span className={`badge ${t}`}>{l}</span>; };

/* ---------------- Lista: jornadas + modelos ---------------- */
export default function AdminOnboarding() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [form, setForm] = useState({ franchise: '', version: '', start: '' });
  const summary = useQuery({ queryKey: ['onboarding', 'summary'], queryFn: async () => { const { data, error } = await supabase.rpc('onboarding_assignments_summary'); if (error) throw error; return data ?? []; } });
  const templates = useQuery({
    queryKey: ['onboarding', 'templates'],
    queryFn: async () => { const { data, error } = await supabase.from('onboarding_templates').select('id,name,description,archived,onboarding_template_versions(id,version)').order('name'); if (error) throw error;
      return (data as unknown as { id: string; name: string; description: string | null; archived: boolean; onboarding_template_versions: { id: string; version: number }[] }[])
        .map((t) => ({ ...t, latest: [...t.onboarding_template_versions].sort((a, b) => b.version - a.version)[0] })); },
  });
  const franchises = useQuery({ queryKey: ['franchises-options'], queryFn: async () => (await supabase.from('franchises').select('id,name').eq('status', 'active').order('name')).data ?? [] });
  const createTpl = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.from('onboarding_templates').insert({ name: tplName.trim() }).select('id').single(); if (error) throw error; return data.id; },
    onSuccess: (id) => nav(`/admin/onboarding/modelos/${id}`),
  });
  const assign = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc('assign_onboarding', { p_franchise: form.franchise, p_version: form.version, p_start: form.start || undefined }); if (error) throw error; return data; },
    onSuccess: async (id) => { setAssignOpen(false); await qc.invalidateQueries({ queryKey: ['onboarding'] }); nav(`/admin/onboarding/jornadas/${id}`); },
  });
  const activeIds = new Set((summary.data ?? []).filter((s) => s.status === 'active').map((s) => s.franchise_id));
  const publishable = (templates.data ?? []).filter((t) => t.latest && !t.archived);

  return (
    <>
      <PageHead title="Onboarding" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Onboarding' }]} desc="Modelos versionados de jornada, atribuição às franquias e validação de evidências."
        actions={<button className="btn btn-primary" onClick={() => { setForm({ franchise: '', version: publishable[0]?.latest?.id ?? '', start: '' }); assign.reset(); setAssignOpen(true); }} disabled={publishable.length === 0}><Plus size={16} aria-hidden="true" />Atribuir jornada</button>} />
      <div className="stack">
        <section className="card" aria-labelledby="ob-j">
          <div className="card-body"><h2 id="ob-j" style={{ fontSize: 'var(--text-md)' }}>Jornadas</h2></div>
          <QueryState isPending={summary.isPending} error={summary.error} onRetry={() => summary.refetch()} empty={(summary.data ?? []).length === 0} emptyTitle="Nenhuma jornada" emptyText="Publique um modelo e atribua a uma franquia.">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Jornadas">
              <table>
                <caption className="sr-only">Jornadas de onboarding</caption>
                <thead><tr><th scope="col">Franquia</th><th scope="col">Modelo</th><th scope="col">Início</th><th scope="col">Obrigatórias</th><th scope="col">Atrasadas</th><th scope="col">A validar</th><th scope="col">Status</th></tr></thead>
                <tbody>{(summary.data ?? []).map((s) => {
                  const pct = s.required_total ? Math.round((s.required_done / s.required_total) * 100) : 0;
                  return (
                    <tr key={s.assignment_id}>
                      <td><Link to={`/admin/onboarding/jornadas/${s.assignment_id}`} style={{ fontWeight: 600 }}>{s.franchise_name}</Link></td>
                      <td>{s.template_name} <span className="xs muted">v{s.version}</span></td>
                      <td>{fmtDate(s.start_date)}</td>
                      <td style={{ minWidth: 140 }}><div className="small">{s.required_done}/{s.required_total}</div><Progress value={pct} label={`${s.franchise_name}: ${pct}% das etapas obrigatórias`} /></td>
                      <td>{s.overdue ? <span className="badge badge-warning">{s.overdue}</span> : '0'}</td>
                      <td>{s.awaiting_validation ? <span className="badge badge-info">{s.awaiting_validation}</span> : '0'}</td>
                      <td><AssignBadge s={s.status} /></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          </QueryState>
        </section>
        <section className="card" aria-labelledby="ob-m">
          <div className="card-body row-between"><h2 id="ob-m" style={{ fontSize: 'var(--text-md)' }}>Modelos</h2>
            <button className="btn btn-secondary btn-sm" onClick={() => { setTplName(''); setTplOpen(true); }}><Plus size={14} aria-hidden="true" />Novo modelo</button></div>
          <QueryState isPending={templates.isPending} error={templates.error} onRetry={() => templates.refetch()} empty={(templates.data ?? []).length === 0} emptyTitle="Nenhum modelo" emptyText="Crie o primeiro modelo de jornada.">
            <ul className="list-plain">{(templates.data ?? []).map((t) => (
              <li key={t.id}><Link className="grow" to={`/admin/onboarding/modelos/${t.id}`} style={{ fontWeight: 600 }}>{t.name}</Link>
                <span className="small muted">{t.latest ? `v${t.latest.version} publicada` : 'sem versão publicada'}{t.archived ? ' · arquivado' : ''}</span></li>
            ))}</ul>
          </QueryState>
        </section>
      </div>
      <Modal open={tplOpen} onOpenChange={setTplOpen} title="Novo modelo de jornada">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (tplName.trim().length >= 2) createTpl.mutate(); }}>
          {createTpl.error && <Alert tone="danger">{friendlyError(createTpl.error)}</Alert>}
          <div className="field"><label htmlFor="nt-n">Nome</label><input id="nt-n" className="input" maxLength={120} value={tplName} onChange={(e) => setTplName(e.target.value)} /></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setTplOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={tplName.trim().length < 2 || createTpl.isPending}>Criar</button></div>
        </form>
      </Modal>
      <Modal open={assignOpen} onOpenChange={setAssignOpen} title="Atribuir jornada" description="Os titulares e a equipe da franquia são notificados. Cada franquia tem no máximo uma jornada ativa.">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); assign.mutate(); }}>
          {assign.error && <Alert tone="danger">{friendlyError(assign.error)}</Alert>}
          <div className="field"><label htmlFor="as-f">Franquia</label>
            <select id="as-f" className="select" value={form.franchise} onChange={(e) => setForm({ ...form, franchise: e.target.value })}>
              <option value="">Selecione…</option>
              {(franchises.data ?? []).map((f) => <option key={f.id} value={f.id} disabled={activeIds.has(f.id)}>{f.name}{activeIds.has(f.id) ? ' (jornada ativa)' : ''}</option>)}
            </select></div>
          <div className="field"><label htmlFor="as-v">Modelo</label>
            <select id="as-v" className="select" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })}>
              {publishable.map((t) => <option key={t.id} value={t.latest!.id}>{t.name} (v{t.latest!.version})</option>)}
            </select></div>
          <div className="field"><label htmlFor="as-s">Data de início (opcional; padrão: ativação da franquia)</label><input id="as-s" type="date" className="input" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setAssignOpen(false)}>Cancelar</button>
            <button className="btn btn-primary" disabled={!form.franchise || !form.version || assign.isPending}>Atribuir</button></div>
        </form>
      </Modal>
    </>
  );
}

/* ---------------- Editor de modelo ---------------- */
type EditStep = { phase: string; title: string; description: string; required: boolean; due_days: string; link_type: 'none' | 'document' | 'course'; link_id: string; needs_evidence: boolean };
const blank = (phase = 'Pré-inauguração'): EditStep => ({ phase, title: '', description: '', required: true, due_days: '', link_type: 'none', link_id: '', needs_evidence: false });

export function AdminModelo() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['onboarding', 'template', id],
    queryFn: async () => {
      const t = await supabase.from('onboarding_templates').select('id,name,description,archived').eq('id', id).maybeSingle();
      if (t.error) throw t.error;
      const v = await supabase.from('onboarding_template_versions').select('id,version,created_at').eq('template_id', id).order('version', { ascending: false }).limit(1).maybeSingle();
      if (v.error) throw v.error;
      let steps: EditStep[] = [];
      if (v.data) {
        const s = await supabase.from('onboarding_steps').select('phase,title,description,position,required,due_days,link_type,link_id,needs_evidence').eq('version_id', v.data.id).order('position');
        if (s.error) throw s.error;
        steps = (s.data ?? []).map((x) => ({ phase: x.phase, title: x.title, description: x.description ?? '', required: x.required, due_days: x.due_days == null ? '' : String(x.due_days),
          link_type: x.link_type as EditStep['link_type'], link_id: x.link_id ?? '', needs_evidence: x.needs_evidence }));
      }
      return { tpl: t.data, version: v.data, steps };
    },
  });
  const docs = useQuery({ queryKey: ['onb-docs'], queryFn: async () => (await supabase.from('documents').select('id,title').eq('status', 'published').order('title')).data ?? [] });
  const courses = useQuery({ queryKey: ['onb-courses'], queryFn: async () => (await supabase.from('courses').select('id,title').eq('status', 'published').order('title')).data ?? [] });
  const [meta, setMeta] = useState({ name: '', description: '' });
  const [steps, setSteps] = useState<EditStep[]>([]);
  const [msg, setMsg] = useState('');
  const [synced, setSynced] = useState<unknown>(null);
  if (q.data && q.data !== synced) {
    setSynced(q.data);
    if (q.data.tpl) setMeta({ name: q.data.tpl.name, description: q.data.tpl.description ?? '' });
    setSteps(q.data.steps.length ? q.data.steps : [blank()]);
  }
  const inv = () => qc.invalidateQueries({ queryKey: ['onboarding'] });
  const saveMeta = useMutation({
    mutationFn: async (archived?: boolean) => { const { error } = await supabase.from('onboarding_templates').update({ name: meta.name.trim(), description: meta.description.trim() || null, ...(archived === undefined ? {} : { archived }) }).eq('id', id); if (error) throw error; },
    onSuccess: async () => { setMsg('Modelo salvo.'); await inv(); },
  });
  const publish = useMutation({
    mutationFn: async () => {
      steps.forEach((s, i) => {
        if (s.phase.trim().length < 2 || s.title.trim().length < 2) throw new Error(`Etapa ${i + 1}: informe fase e título.`);
        if (s.link_type !== 'none' && !s.link_id) throw new Error(`Etapa ${i + 1}: escolha o ${s.link_type === 'document' ? 'documento' : 'curso'} vinculado.`);
      });
      const { error } = await supabase.rpc('publish_onboarding_version', { p_template: id, p_steps: steps.map((s) => ({ phase: s.phase.trim(), title: s.title.trim(), description: s.description.trim(), required: s.required,
        due_days: s.due_days === '' ? '' : String(Number(s.due_days)), link_type: s.link_type, link_id: s.link_type === 'none' ? '' : s.link_id, needs_evidence: s.link_type === 'none' && s.needs_evidence })) });
      if (error) throw error;
    },
    onSuccess: async () => { setMsg('Nova versão publicada. Jornadas já atribuídas continuam na versão em que foram criadas.'); await inv(); },
  });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (q.error) return <div className="card"><StateBox kind="error" title="Não foi possível carregar o modelo" text={friendlyError(q.error)} /></div>;
  if (!q.data.tpl) return <div className="card"><StateBox kind="empty" title="Modelo não encontrado" text="Ele pode ter sido removido." /></div>;
  const err = saveMeta.error ?? publish.error;
  const upd = (i: number, p: Partial<EditStep>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const move = (i: number, d: -1 | 1) => { const n = [...steps]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x!); setSteps(n); };
  const tpl = q.data.tpl;
  return (
    <>
      <PageHead title={tpl.name} crumbs={[{ to: '/admin/onboarding', label: 'Onboarding' }, { label: tpl.name }]}
        desc={q.data.version ? `Versão vigente: v${q.data.version.version} (${fmtDate(q.data.version.created_at)})` : 'Sem versão publicada'}
        actions={<button className="btn btn-ghost btn-sm" onClick={() => { setMsg(''); saveMeta.mutate(!tpl.archived); }}>{tpl.archived ? 'Reativar' : 'Arquivar'}</button>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      {msg && !err && <div style={{ marginBottom: 12 }}><Alert tone="success">{msg}</Alert></div>}
      <div className="stack">
        <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); saveMeta.mutate(undefined); }}>
          <div className="field"><label htmlFor="tm-n">Nome</label><input id="tm-n" className="input" maxLength={120} value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} /></div>
          <div className="field"><label htmlFor="tm-d">Descrição</label><textarea id="tm-d" className="textarea" maxLength={1000} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
          <button className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} disabled={meta.name.trim().length < 2 || saveMeta.isPending}>Salvar dados</button>
        </form>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); publish.mutate(); }}>
          {steps.map((s, i) => (
            <fieldset key={i} className="card card-pad stack-sm" style={{ margin: 0 }}>
              <legend className="small" style={{ fontWeight: 600, padding: '0 4px' }}>Etapa {i + 1}</legend>
              <div className="form-grid">
                <div className="field"><label htmlFor={`s-p-${i}`}>Fase</label><input id={`s-p-${i}`} className="input" maxLength={80} value={s.phase} onChange={(e) => upd(i, { phase: e.target.value })} /></div>
                <div className="field"><label htmlFor={`s-t-${i}`}>Título</label><input id={`s-t-${i}`} className="input" maxLength={160} value={s.title} onChange={(e) => upd(i, { title: e.target.value })} /></div>
              </div>
              <div className="field"><label htmlFor={`s-d-${i}`}>Descrição</label><input id={`s-d-${i}`} className="input" maxLength={1000} value={s.description} onChange={(e) => upd(i, { description: e.target.value })} /></div>
              <div className="row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div className="field" style={{ width: 150 }}><label htmlFor={`s-dd-${i}`}>Prazo (dias do início)</label><input id={`s-dd-${i}`} type="number" min={0} max={730} className="input" value={s.due_days} onChange={(e) => upd(i, { due_days: e.target.value })} /></div>
                <div className="field" style={{ width: 200 }}><label htmlFor={`s-l-${i}`}>Conclusão</label>
                  <select id={`s-l-${i}`} className="select" value={s.link_type} onChange={(e) => upd(i, { link_type: e.target.value as EditStep['link_type'], link_id: '', needs_evidence: false })}>
                    <option value="none">Manual</option><option value="document">Leitura de documento</option><option value="course">Certificado de curso</option>
                  </select></div>
                {s.link_type !== 'none' && (
                  <div className="field grow"><label htmlFor={`s-li-${i}`}>{s.link_type === 'document' ? 'Documento' : 'Curso'}</label>
                    <select id={`s-li-${i}`} className="select" value={s.link_id} onChange={(e) => upd(i, { link_id: e.target.value })}>
                      <option value="">Selecione…</option>
                      {((s.link_type === 'document' ? docs.data : courses.data) ?? []).map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
                    </select></div>
                )}
              </div>
              <div className="row">
                <label className="toggle"><input type="checkbox" checked={s.required} onChange={(e) => upd(i, { required: e.target.checked })} />Obrigatória</label>
                {s.link_type === 'none' && <label className="toggle"><input type="checkbox" checked={s.needs_evidence} onChange={(e) => upd(i, { needs_evidence: e.target.checked })} />Exige evidência validada</label>}
                <span className="grow" />
                <button type="button" className="icon-btn" aria-label={`Subir etapa ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} aria-hidden="true" /></button>
                <button type="button" className="icon-btn" aria-label={`Descer etapa ${i + 1}`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} aria-hidden="true" /></button>
                <button type="button" className="icon-btn" aria-label={`Remover etapa ${i + 1}`} disabled={steps.length === 1} onClick={() => setSteps(steps.filter((_, j) => j !== i))}><Trash2 size={16} aria-hidden="true" /></button>
              </div>
            </fieldset>
          ))}
          <div className="row">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSteps([...steps, blank(steps.at(-1)?.phase)])}><Plus size={14} aria-hidden="true" />Etapa</button>
            <button className="btn btn-primary" disabled={publish.isPending || tpl.archived}>Publicar nova versão</button>
          </div>
        </form>
      </div>
    </>
  );
}

/* ---------------- Detalhe da jornada ---------------- */
export function AdminJornada() {
  const { id = '' } = useParams();
  const auth = useAuth();
  const qc = useQueryClient();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const q = useQuery({
    queryKey: ['onboarding', 'admin-assignment', id],
    queryFn: async () => {
      const [a, steps, prog] = await Promise.all([
        supabase.from('onboarding_assignments').select('id,status,start_date,completed_at,franchises(name),onboarding_template_versions(version,onboarding_templates(name))').eq('id', id).maybeSingle(),
        fetchOverview(id),
        supabase.from('onboarding_progress').select('step_id,evidence_path,evidence_name').eq('assignment_id', id),
      ]);
      if (a.error) throw a.error;
      if (prog.error) throw prog.error;
      return { a: a.data as unknown as null | { id: string; status: string; start_date: string; completed_at: string | null; franchises: { name: string }; onboarding_template_versions: { version: number; onboarding_templates: { name: string } } },
        steps, paths: new Map((prog.data ?? []).map((p) => [p.step_id, p])) };
    },
  });
  const inv = () => qc.invalidateQueries({ queryKey: ['onboarding'] });
  const review = useMutation({
    mutationFn: async ({ step, approve }: { step: string; approve: boolean }) => {
      const { error } = await supabase.rpc('review_onboarding_evidence', { p_assignment: id, p_step: step, p_approve: approve, p_note: (notes[step] ?? '').trim() || undefined });
      if (error) throw error;
    },
    onSuccess: async (_d, v) => { setMsg(v.approve ? 'Evidência validada.' : 'Evidência recusada; a franquia foi notificada.'); await inv(); },
  });
  const status = useMutation({
    mutationFn: async (s: 'cancelled' | 'active') => { const { error } = await supabase.rpc('set_onboarding_status', { p_assignment: id, p_status: s }); if (error) throw error; },
    onSuccess: async () => { setMsg('Status da jornada atualizado.'); await inv(); },
  });
  const dl = useMutation({ mutationFn: (p: { path: string; name: string }) => downloadPrivate('onboarding', p.path, p.name) });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (q.error) return <div className="card"><StateBox kind="error" title="Não foi possível carregar a jornada" text={friendlyError(q.error)} /></div>;
  if (!q.data.a) return <div className="card"><StateBox kind="empty" title="Jornada não encontrada" text="Ela pode ter sido removida." /></div>;
  const a = q.data.a;
  const steps = q.data.steps;
  const req = steps.filter((s) => s.required);
  const pct = req.length ? Math.round((req.filter((s) => s.status === 'done').length / req.length) * 100) : 0;
  const phases = [...new Set(steps.map((s) => s.phase))];
  const err = review.error ?? status.error ?? dl.error;
  const canManage = auth.can('onboarding.manage');
  return (
    <>
      <PageHead title={a.franchises.name} crumbs={[{ to: '/admin/onboarding', label: 'Onboarding' }, { label: a.franchises.name }]}
        desc={`${a.onboarding_template_versions.onboarding_templates.name} v${a.onboarding_template_versions.version} · início ${fmtDate(a.start_date)}${a.completed_at ? ` · concluída em ${fmtDate(a.completed_at)}` : ''}`}
        actions={<><AssignBadge s={a.status} />
          {canManage && a.status === 'active' && <button className="btn btn-ghost btn-sm" onClick={() => { if (confirm('Cancelar esta jornada? A franquia deixa de vê-la como ativa.')) { setMsg(''); status.mutate('cancelled'); } }}>Cancelar jornada</button>}
          {canManage && a.status === 'cancelled' && <button className="btn btn-secondary btn-sm" onClick={() => { setMsg(''); status.mutate('active'); }}>Reativar</button>}</>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      {msg && !err && <div style={{ marginBottom: 12 }}><Alert tone="success">{msg}</Alert></div>}
      <div className="card card-pad stack-sm" style={{ marginBottom: 16 }}>
        <div className="row-between small"><span>Etapas obrigatórias concluídas</span><strong>{pct}%</strong></div>
        <Progress value={pct} label={`${pct}% das etapas obrigatórias concluídas`} />
      </div>
      <div className="stack">
        {phases.map((ph) => (
          <section key={ph} className="card card-pad stack-sm" aria-label={ph}>
            <h2 style={{ fontSize: 'var(--text-md)' }}>{ph}</h2>
            <ul className="list-plain">{steps.filter((s) => s.phase === ph).map((s) => {
              const p = q.data.paths.get(s.step_id);
              return (
                <li key={s.step_id} style={{ alignItems: 'flex-start' }}>
                  <div className="grow stack-sm">
                    <div className="row-between"><strong className="small">{s.title}</strong><StepStatus s={s} today={today} /></div>
                    <span className="xs muted">{s.required ? 'Obrigatória' : 'Opcional'}{s.due_date ? ` · prazo ${fmtDate(s.due_date)}` : ''}{s.needs_evidence ? ' · requer evidência' : ''}{s.link_type !== 'none' ? ` · automática (${s.link_type === 'document' ? 'leitura' : 'certificado'})` : ''}</span>
                    {s.note && <span className="xs">Observação da franquia: {s.note}</span>}
                    {s.review_note && <span className="xs">Parecer: {s.review_note}</span>}
                    {p?.evidence_path && (
                      <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => dl.mutate({ path: p.evidence_path!, name: p.evidence_name ?? 'evidencia' })}>
                        <Download size={14} aria-hidden="true" />{p.evidence_name ?? 'Baixar evidência'}</button>
                    )}
                    {canManage && s.status === 'submitted' && (
                      <div className="row" style={{ flexWrap: 'wrap' }}>
                        <label className="sr-only" htmlFor={`rv-${s.step_id}`}>Parecer para {s.title}</label>
                        <input id={`rv-${s.step_id}`} className="input grow" placeholder="Parecer (obrigatório para recusar)" maxLength={1000} value={notes[s.step_id] ?? ''} onChange={(e) => setNotes({ ...notes, [s.step_id]: e.target.value })} />
                        <button type="button" className="btn btn-primary btn-sm" disabled={review.isPending} onClick={() => { setMsg(''); review.mutate({ step: s.step_id, approve: true }); }}>Validar</button>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={review.isPending || !(notes[s.step_id] ?? '').trim()} onClick={() => { setMsg(''); review.mutate({ step: s.step_id, approve: false }); }}>Recusar</button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}</ul>
          </section>
        ))}
      </div>
    </>
  );
}
