import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Upload } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDate } from '../../../lib/format';
import { uploadPrivate } from '../../../lib/storage';
import { Alert, LoadingRows, PageHead, QueryState, StateBox, StatusBadge } from '../../../components/ui';
import AudienceEditor, { loadAudience, saveAudience, type AudienceValue } from '../../../components/AudienceEditor';
import LessonEditor, { type AdminLesson } from './LessonEditor';

type Question = { prompt: string; options: string[]; correct: number };
type Tab = 'dados' | 'conteudo' | 'avaliacao' | 'relatorio';
const IMG = ['image/png', 'image/jpeg', 'image/webp'];

async function fetchAdminCourse(id: string) {
  const [c, mods, prereqs, all, asmt] = await Promise.all([
    supabase.from('courses').select('id,title,description,track,required,position,status,cover_path,published_at').eq('id', id).maybeSingle(),
    supabase.from('course_modules').select('id,title,position,lessons(id,title,content,position,module_id,video_path,captions_path,duration_seconds,lesson_materials(id,title,storage_path,size_bytes))').eq('course_id', id).order('position'),
    supabase.from('course_prerequisites').select('requires_course_id').eq('course_id', id),
    supabase.from('courses').select('id,title').neq('id', id).neq('status', 'archived').order('title'),
    supabase.from('assessments').select('id,version,title,min_score,max_attempts,created_at,assessment_questions(position,prompt,options)').eq('course_id', id).eq('status', 'published').maybeSingle(),
  ]);
  for (const r of [c, mods, prereqs, all, asmt]) if (r.error) throw r.error;
  let key: { q_position: number; correct_index: number }[] = [];
  if (asmt.data) { const k = await supabase.rpc('assessment_answer_key', { p_assessment: asmt.data.id }); if (k.error) throw k.error; key = k.data ?? []; }
  const modules = ((mods.data ?? []) as unknown as { id: string; title: string; position: number; lessons: AdminLesson[] }[])
    .map((m) => ({ ...m, lessons: [...m.lessons].sort((a, b) => a.position - b.position) }));
  const a = asmt.data as unknown as null | { id: string; version: number; title: string; min_score: number; max_attempts: number; created_at: string; assessment_questions: { position: number; prompt: string; options: string[] }[] };
  const questions: Question[] = a ? [...a.assessment_questions].sort((x, y) => x.position - y.position)
    .map((q) => ({ prompt: q.prompt, options: q.options, correct: key.find((k) => k.q_position === q.position)?.correct_index ?? 0 })) : [];
  return { course: c.data, modules, prereqs: (prereqs.data ?? []).map((p) => p.requires_course_id), others: all.data ?? [], assessment: a, questions,
    audience: c.data ? await loadAudience('course', id) : undefined };
}

export default function AdminCurso() {
  const { id = '' } = useParams();
  const auth = useAuth();
  const qc = useQueryClient();
  const can = auth.can('courses.manage');
  const [tab, setTab] = useState<Tab>('dados');
  const q = useQuery({ queryKey: ['admin-course', id], queryFn: () => fetchAdminCourse(id) });
  const [meta, setMeta] = useState({ title: '', description: '', track: '', required: false, position: 100 });
  const [aud, setAud] = useState<AudienceValue>({ kind: 'all', targets: [] });
  const [pre, setPre] = useState<string[]>([]);
  const [asm, setAsm] = useState({ title: 'Avaliação final', min_score: 70, max_attempts: 3 });
  const [qs, setQs] = useState<Question[]>([]);
  const [newModule, setNewModule] = useState('');
  const [newLesson, setNewLesson] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [synced, setSynced] = useState<unknown>(null);
  if (q.data && q.data !== synced) {
    setSynced(q.data);
    const c = q.data.course;
    if (c) setMeta({ title: c.title, description: c.description ?? '', track: c.track ?? '', required: c.required, position: c.position });
    if (q.data.audience) setAud(q.data.audience);
    setPre(q.data.prereqs);
    if (q.data.assessment) setAsm({ title: q.data.assessment.title, min_score: q.data.assessment.min_score, max_attempts: q.data.assessment.max_attempts });
    setQs(q.data.questions);
  }
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['admin-course', id] }); await qc.invalidateQueries({ queryKey: ['admin-courses'] }); };
  const done = (m: string) => async () => { setMsg(m); await inv(); };

  const saveMeta = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('courses').update({ title: meta.title.trim(), description: meta.description.trim() || null, track: meta.track.trim() || null, required: meta.required, position: meta.position }).eq('id', id);
      if (error) throw error;
      await saveAudience('course', id, aud);
      const del = await supabase.from('course_prerequisites').delete().eq('course_id', id);
      if (del.error) throw del.error;
      if (pre.length) { const ins = await supabase.from('course_prerequisites').insert(pre.map((r) => ({ course_id: id, requires_course_id: r }))); if (ins.error) throw ins.error; }
    },
    onSuccess: done('Dados, audiência e pré-requisitos salvos.'),
  });
  const cover = useMutation({
    mutationFn: async (file: File) => {
      if (!IMG.includes(file.type)) throw new Error('Capa deve ser PNG, JPEG ou WebP.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Capa acima de 5 MB.');
      const path = await uploadPrivate('lesson-media', id, file);
      const { error } = await supabase.from('courses').update({ cover_path: path }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: done('Capa atualizada.'),
  });
  const addModule = useMutation({
    mutationFn: async () => { const pos = (q.data?.modules.length ?? 0) + 1; const { error } = await supabase.from('course_modules').insert({ course_id: id, title: newModule.trim(), position: pos }); if (error) throw error; },
    onSuccess: async () => { setNewModule(''); await done('Módulo criado.')(); },
  });
  const removeModule = useMutation({
    mutationFn: async (mid: string) => { const { error } = await supabase.from('course_modules').delete().eq('id', mid); if (error) throw error; },
    onSuccess: done('Módulo excluído.'),
  });
  const addLesson = useMutation({
    mutationFn: async (mid: string) => {
      const m = q.data?.modules.find((x) => x.id === mid);
      const { error } = await supabase.from('lessons').insert({ course_id: id, module_id: mid, title: (newLesson[mid] ?? '').trim(), position: (m?.lessons.length ?? 0) + 1 });
      if (error) throw error;
    },
    onSuccess: async (_d, mid) => { setNewLesson({ ...newLesson, [mid]: '' }); await done('Aula criada.')(); },
  });
  const removeLesson = useMutation({
    mutationFn: async (l: AdminLesson) => {
      const { error } = await supabase.from('lessons').delete().eq('id', l.id); if (error) throw error;
      const paths = [l.video_path, l.captions_path, ...l.lesson_materials.map((m) => m.storage_path)].filter((p): p is string => !!p);
      if (paths.length) await supabase.storage.from('lesson-media').remove(paths);
    },
    onSuccess: done('Aula excluída.'),
  });
  const saveAsm = useMutation({
    mutationFn: async () => {
      if (qs.length === 0) throw new Error('Inclua ao menos uma questão.');
      qs.forEach((x, i) => {
        if (x.prompt.trim().length < 3) throw new Error(`Questão ${i + 1}: enunciado muito curto.`);
        if (x.options.filter((o) => o.trim()).length !== x.options.length || x.options.length < 2) throw new Error(`Questão ${i + 1}: preencha ao menos duas alternativas e remova as vazias.`);
      });
      const { error } = await supabase.rpc('save_assessment', { p_course: id, p_title: asm.title.trim(), p_min_score: asm.min_score, p_max_attempts: asm.max_attempts,
        p_questions: qs.map((x) => ({ prompt: x.prompt.trim(), options: x.options.map((o) => o.trim()), correct: x.correct })) });
      if (error) throw error;
    },
    onSuccess: done('Nova versão da avaliação publicada. Tentativas anteriores ficam vinculadas à versão antiga.'),
  });
  const setStatus = useMutation({
    mutationFn: async (s: 'published' | 'archived' | 'draft') => { const { error } = await supabase.rpc('set_course_status', { p_course: id, p_status: s }); if (error) throw error; },
    onSuccess: done('Status do curso atualizado.'),
  });
  const report = useQuery({
    queryKey: ['course-report', id], enabled: tab === 'relatorio',
    queryFn: async () => { const { data, error } = await supabase.rpc('course_progress_report', { p_course: id }); if (error) throw error; return data ?? []; },
  });

  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (q.error) return <div className="card"><StateBox kind="error" title="Não foi possível carregar o curso" text={friendlyError(q.error)} /></div>;
  if (!q.data.course) return <div className="card"><StateBox kind="empty" title="Curso não encontrado" text="Ele pode ter sido removido." /></div>;
  const c = q.data.course;
  const lessonCount = q.data.modules.reduce((n, m) => n + m.lessons.length, 0);
  const err = saveMeta.error ?? cover.error ?? addModule.error ?? removeModule.error ?? addLesson.error ?? removeLesson.error ?? saveAsm.error ?? setStatus.error;
  const updQ = (i: number, patch: Partial<Question>) => setQs(qs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <>
      <PageHead title={c.title} crumbs={[{ to: '/admin/ensina', label: 'Boi Ensina' }, { label: c.title }]}
        actions={<><StatusBadge status={c.status} />
          {can && c.status !== 'published' && <button className="btn btn-primary btn-sm" disabled={lessonCount === 0 || setStatus.isPending} title={lessonCount === 0 ? 'Inclua ao menos uma aula' : undefined} onClick={() => { setMsg(''); setStatus.mutate('published'); }}>Publicar</button>}
          {can && c.status === 'published' && <button className="btn btn-ghost btn-sm" onClick={() => { setMsg(''); setStatus.mutate('archived'); }}>Arquivar</button>}</>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      {msg && !err && <div style={{ marginBottom: 12 }}><Alert tone="success">{msg}</Alert></div>}
      <div className="tabs" role="tablist" aria-label="Seções do curso">
        {([['dados', 'Dados e audiência'], ['conteudo', `Conteúdo (${lessonCount})`], ['avaliacao', 'Avaliação'], ['relatorio', 'Relatório']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'dados' && (
        <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); saveMeta.mutate(); }}>
          <fieldset disabled={!can} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="form-grid">
              <div className="field"><label htmlFor="ac-t">Título</label><input id="ac-t" className="input" maxLength={140} value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></div>
              <div className="field"><label htmlFor="ac-tr">Trilha (opcional)</label><input id="ac-tr" className="input" maxLength={60} value={meta.track} onChange={(e) => setMeta({ ...meta, track: e.target.value })} /></div>
            </div>
            <div className="field"><label htmlFor="ac-d">Descrição</label><textarea id="ac-d" className="textarea" maxLength={2000} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="field" style={{ width: 110 }}><label htmlFor="ac-p">Ordem</label><input id="ac-p" type="number" min={0} className="input" value={meta.position} onChange={(e) => setMeta({ ...meta, position: Number(e.target.value) })} /></div>
              <label className="toggle" style={{ minHeight: 44 }}><input type="checkbox" checked={meta.required} onChange={(e) => setMeta({ ...meta, required: e.target.checked })} />Curso obrigatório</label>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Upload size={14} aria-hidden="true" />{c.cover_path ? 'Trocar capa' : 'Enviar capa'}
                <input type="file" className="sr-only" accept={IMG.join(',')} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setMsg(''); cover.mutate(f); } e.target.value = ''; }} /></label>
            </div>
            <fieldset className="card card-body stack-sm" style={{ margin: 0 }}>
              <legend className="small" style={{ fontWeight: 600, padding: '0 4px' }}>Pré-requisitos</legend>
              {q.data.others.length === 0 && <span className="small muted">Nenhum outro curso disponível.</span>}
              {q.data.others.map((o) => (
                <label key={o.id} className="toggle"><input type="checkbox" checked={pre.includes(o.id)} onChange={(e) => setPre(e.target.checked ? [...pre, o.id] : pre.filter((x) => x !== o.id))} />{o.title}</label>
              ))}
            </fieldset>
            <AudienceEditor value={aud} onChange={setAud} />
            <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={saveMeta.isPending || meta.title.trim().length < 2}>Salvar</button>
          </fieldset>
        </form>
      )}

      {tab === 'conteudo' && (
        <div className="stack">
          {q.data.modules.length === 0 && <div className="card"><StateBox kind="empty" title="Sem módulos" text="Crie um módulo e depois adicione as aulas." /></div>}
          {q.data.modules.map((m) => (
            <section key={m.id} className="card card-pad stack-sm" aria-label={`Módulo ${m.title}`}>
              <div className="row"><h2 className="grow" style={{ fontSize: 'var(--text-md)' }}>{m.position}. {m.title}</h2>
                {can && <button type="button" className="icon-btn" aria-label={`Excluir módulo ${m.title}`} onClick={() => { if (confirm(`Excluir o módulo "${m.title}" e todas as suas aulas?`)) { setMsg(''); removeModule.mutate(m.id); } }}><Trash2 size={16} aria-hidden="true" /></button>}</div>
              {m.lessons.length === 0 && <p className="small muted">Nenhuma aula neste módulo.</p>}
              {m.lessons.map((l) => <LessonEditor key={l.id} courseId={id} lesson={l} onDelete={() => { if (confirm(`Excluir a aula "${l.title}"?`)) { setMsg(''); removeLesson.mutate(l); } }} />)}
              {can && (
                <form className="row" onSubmit={(e) => { e.preventDefault(); setMsg(''); addLesson.mutate(m.id); }}>
                  <label className="sr-only" htmlFor={`nl-${m.id}`}>Título da nova aula</label>
                  <input id={`nl-${m.id}`} className="input grow" placeholder="Título da nova aula" maxLength={140} value={newLesson[m.id] ?? ''} onChange={(e) => setNewLesson({ ...newLesson, [m.id]: e.target.value })} />
                  <button className="btn btn-secondary btn-sm" disabled={(newLesson[m.id] ?? '').trim().length < 2 || addLesson.isPending}><Plus size={14} aria-hidden="true" />Aula</button>
                </form>
              )}
            </section>
          ))}
          {can && (
            <form className="card card-pad row" onSubmit={(e) => { e.preventDefault(); setMsg(''); addModule.mutate(); }}>
              <label className="sr-only" htmlFor="nm">Título do novo módulo</label>
              <input id="nm" className="input grow" placeholder="Título do novo módulo" maxLength={140} value={newModule} onChange={(e) => setNewModule(e.target.value)} />
              <button className="btn btn-primary btn-sm" disabled={newModule.trim().length < 2 || addModule.isPending}><Plus size={14} aria-hidden="true" />Módulo</button>
            </form>
          )}
        </div>
      )}

      {tab === 'avaliacao' && (
        <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); saveAsm.mutate(); }}>
          <p className="small muted">{q.data.assessment ? `Versão vigente: v${q.data.assessment.version} (${fmtDate(q.data.assessment.created_at)}). Salvar cria uma nova versão; a anterior é aposentada e as tentativas já feitas são preservadas.` : 'Curso sem avaliação: o certificado é emitido ao concluir todas as aulas.'}</p>
          <fieldset disabled={!can} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="form-grid">
              <div className="field"><label htmlFor="as-t">Título</label><input id="as-t" className="input" maxLength={140} value={asm.title} onChange={(e) => setAsm({ ...asm, title: e.target.value })} /></div>
              <div className="row" style={{ alignItems: 'flex-end' }}>
                <div className="field" style={{ width: 140 }}><label htmlFor="as-m">Nota mínima (%)</label><input id="as-m" type="number" min={1} max={100} className="input" value={asm.min_score} onChange={(e) => setAsm({ ...asm, min_score: Number(e.target.value) })} /></div>
                <div className="field" style={{ width: 140 }}><label htmlFor="as-a">Tentativas</label><input id="as-a" type="number" min={1} max={20} className="input" value={asm.max_attempts} onChange={(e) => setAsm({ ...asm, max_attempts: Number(e.target.value) })} /></div>
              </div>
            </div>
            {qs.map((x, i) => (
              <fieldset key={i} className="card card-body stack-sm" style={{ margin: 0 }}>
                <legend className="small" style={{ fontWeight: 600, padding: '0 4px' }}>Questão {i + 1}</legend>
                <div className="field"><label htmlFor={`q-${i}`}>Enunciado</label><textarea id={`q-${i}`} className="textarea" maxLength={1000} value={x.prompt} onChange={(e) => updQ(i, { prompt: e.target.value })} /></div>
                <div role="radiogroup" aria-label={`Alternativa correta da questão ${i + 1}`} className="stack-sm">
                  <span className="xs muted">Marque a alternativa correta. O gabarito nunca é enviado ao franqueado.</span>
                  {x.options.map((o, k) => (
                    <div key={k} className="row" style={{ flexWrap: 'nowrap' }}>
                      <input type="radio" name={`correct-${i}`} aria-label={`Marcar alternativa ${k + 1} como correta`} checked={x.correct === k} onChange={() => updQ(i, { correct: k })} />
                      <input className="input" style={{ flex: 1, minWidth: 0 }} aria-label={`Alternativa ${k + 1}`} maxLength={300} value={o} onChange={(e) => updQ(i, { options: x.options.map((v, j) => (j === k ? e.target.value : v)) })} />
                      {x.options.length > 2 && <button type="button" className="icon-btn" aria-label={`Remover alternativa ${k + 1}`} onClick={() => updQ(i, { options: x.options.filter((_, j) => j !== k), correct: x.correct === k ? 0 : x.correct > k ? x.correct - 1 : x.correct })}><Trash2 size={14} aria-hidden="true" /></button>}
                    </div>
                  ))}
                </div>
                <div className="row">
                  {x.options.length < 6 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => updQ(i, { options: [...x.options, ''] })}><Plus size={14} aria-hidden="true" />Alternativa</button>}
                  <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setQs(qs.filter((_, j) => j !== i))}>Remover questão</button>
                </div>
              </fieldset>
            ))}
            <div className="row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setQs([...qs, { prompt: '', options: ['', ''], correct: 0 }])}><Plus size={14} aria-hidden="true" />Questão</button>
              <button className="btn btn-primary" disabled={saveAsm.isPending || qs.length === 0}>{q.data.assessment ? 'Publicar nova versão' : 'Publicar avaliação'}</button>
            </div>
          </fieldset>
        </form>
      )}

      {tab === 'relatorio' && (
        <div className="card">
          <QueryState isPending={report.isPending} error={report.error} onRetry={() => report.refetch()} empty={(report.data ?? []).length === 0} emptyTitle="Sem participantes" emptyText="Ninguém da audiência deste curso tem vínculo ativo.">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Progresso por pessoa">
              <table>
                <caption className="sr-only">Progresso por pessoa</caption>
                <thead><tr><th scope="col">Pessoa</th><th scope="col">Franquia</th><th scope="col">Aulas</th><th scope="col">Melhor nota</th><th scope="col">Tentativas</th><th scope="col">Certificado</th></tr></thead>
                <tbody>{(report.data ?? []).map((r) => (
                  <tr key={`${r.user_id}-${r.franchise_name}`}>
                    <td>{r.full_name}</td><td>{r.franchise_name}</td><td>{r.lessons_done}/{r.lessons_total}</td>
                    <td>{r.best_score ?? '—'}{r.best_score != null ? '%' : ''}</td><td>{r.attempts}</td>
                    <td>{r.certificate_code ? <span className="badge badge-success">{r.certificate_code} · {fmtDate(r.certified_at)}</span> : <span className="muted small">—</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </QueryState>
        </div>
      )}
    </>
  );
}
