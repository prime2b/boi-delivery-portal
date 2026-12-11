import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, Circle, ClipboardCheck, Lock, PlayCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDate } from '../../lib/format';
import { Alert, LoadingRows, PageHead, Progress, StateBox } from '../../components/ui';
import { fetchMyLearning } from './api';
import AskAiButton from '../ia/AskAiButton';

type Lesson = { id: string; title: string; position: number; module_id: string; duration_seconds: number | null };
export type CourseDetail = {
  id: string; title: string; description: string | null; track: string | null; required: boolean;
  course_modules: { id: string; title: string; position: number }[]; lessons: Lesson[];
  course_prerequisites: { requires_course_id: string; req: { title: string } | null }[];
  assessments: { id: string; title: string; min_score: number; max_attempts: number; status: string }[];
};

export async function fetchCourse(id: string) {
  const { data, error } = await supabase.from('courses')
    .select('id,title,description,track,required,course_modules(id,title,position),lessons(id,title,position,module_id,duration_seconds),course_prerequisites!course_prerequisites_course_id_fkey(requires_course_id,req:courses!course_prerequisites_requires_course_id_fkey(title)),assessments(id,title,min_score,max_attempts,status)')
    .eq('id', id).eq('status', 'published').maybeSingle();
  if (error) throw error;
  return data as unknown as CourseDetail | null;
}
export function orderedLessons(c: CourseDetail) {
  const mods = [...c.course_modules].sort((a, b) => a.position - b.position);
  return mods.flatMap((m) => c.lessons.filter((l) => l.module_id === m.id).sort((a, b) => a.position - b.position));
}

export default function Curso() {
  const { id = '' } = useParams();
  const uid = useAuth().session?.user.id;
  const course = useQuery({ queryKey: ['course', id], queryFn: () => fetchCourse(id) });
  const learning = useQuery({ queryKey: ['my-learning', uid], enabled: !!uid, queryFn: () => fetchMyLearning(uid!) });
  const assessment = course.data?.assessments.find((a) => a.status === 'published');
  const attempts = useQuery({
    queryKey: ['my-attempts', assessment?.id, uid], enabled: !!assessment,
    queryFn: async () => { const { data, error } = await supabase.from('assessment_attempts').select('score,passed,submitted_at').eq('assessment_id', assessment!.id).eq('user_id', uid!).order('submitted_at'); if (error) throw error; return data; },
  });

  if (course.isPending) return <div className="card"><LoadingRows /></div>;
  if (!course.data) return <div className="card"><StateBox kind="forbidden" title="Curso indisponível" text="Este curso não existe ou não está liberado para você." /></div>;
  const c = course.data;
  const lessons = orderedLessons(c);
  const done = new Set((learning.data?.progress ?? []).filter((p) => p.course_id === c.id && p.completed_at).map((p) => p.lesson_id));
  const certs = new Set((learning.data?.certificates ?? []).map((x) => x.course_id));
  const missingPrereq = c.course_prerequisites.filter((p) => !certs.has(p.requires_course_id));
  const cert = learning.data?.certificates.find((x) => x.course_id === c.id);
  const next = lessons.find((l) => !done.has(l.id)) ?? lessons[0];
  const allDone = lessons.length > 0 && lessons.every((l) => done.has(l.id));
  const used = attempts.data?.length ?? 0;
  const pct = lessons.length ? Math.round((lessons.filter((l) => done.has(l.id)).length / lessons.length) * 100) : 0;

  return (
    <>
      <PageHead title={c.title} crumbs={[{ to: '/portal/ensina', label: 'Boi Ensina' }, { label: c.title }]}
        desc={[c.track, c.required ? 'Obrigatório' : null].filter(Boolean).join(' · ') || undefined}
        actions={next && missingPrereq.length === 0 && !cert && <Link to={`/portal/ensina/${c.id}/aula/${next.id}`} className="btn btn-primary"><PlayCircle size={16} aria-hidden="true" />{done.size ? 'Continuar' : 'Começar'}</Link>} />
      {missingPrereq.length > 0 && <div style={{ marginBottom: 16 }}><Alert tone="warning" title="Pré-requisito pendente:">conclua {missingPrereq.map((p) => p.req?.title ?? 'outro curso').join(', ')} para liberar este curso.</Alert></div>}
      <div className="layout-main-aside">
        <section className="card" aria-labelledby="aulas-t">
          <div className="card-head"><h2 id="aulas-t" style={{ fontSize: 'var(--text-md)' }}>Aulas</h2><span className="xs muted">{lessons.filter((l) => done.has(l.id)).length}/{lessons.length}</span></div>
          <div className="card-body">
            {c.description && <p className="small" style={{ marginBottom: 12 }}>{c.description}</p>}
            <Progress value={pct} label={`Progresso em ${c.title}`} />
            {[...c.course_modules].sort((a, b) => a.position - b.position).map((m) => (
              <div key={m.id} style={{ marginTop: 16 }}>
                <h3 className="small" style={{ fontFamily: 'var(--font-body)', fontWeight: 700 }}>{m.title}</h3>
                <ol className="list-plain">
                  {lessons.filter((l) => l.module_id === m.id).map((l) => (
                    <li key={l.id}>
                      {done.has(l.id) ? <CheckCircle2 size={16} aria-label="concluída" style={{ color: 'var(--success)', flex: 'none', marginTop: 2 }} /> : <Circle size={16} aria-label="não concluída" style={{ color: 'var(--text-muted)', flex: 'none', marginTop: 2 }} />}
                      <span className="grow">{missingPrereq.length ? <span>{l.title}</span> : <Link to={`/portal/ensina/${c.id}/aula/${l.id}`}>{l.title}</Link>}
                        {l.duration_seconds ? <span className="xs muted"> · {Math.round(l.duration_seconds / 60)} min</span> : null}</span>
                      {missingPrereq.length > 0 && <Lock size={14} aria-label="bloqueada" />}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
        <aside className="stack">
          {cert ? (
            <section className="card card-pad stack-sm">
              <h2 style={{ fontSize: 'var(--text-md)' }}><Award size={16} aria-hidden="true" style={{ verticalAlign: -2, color: 'var(--success)' }} /> Curso concluído</h2>
              <p className="small">Certificado emitido em {fmtDate(cert.issued_at)}{cert.score != null ? ` · nota ${cert.score}` : ''}.</p>
              <Link to={`/portal/certificados/${cert.code}`} className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>Ver certificado</Link>
            </section>
          ) : assessment ? (
            <section className="card card-pad stack-sm">
              <h2 style={{ fontSize: 'var(--text-md)' }}><ClipboardCheck size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> {assessment.title}</h2>
              <p className="small">Nota mínima {assessment.min_score} · {used} de {assessment.max_attempts} tentativas usadas</p>
              {attempts.data && attempts.data.length > 0 && <p className="xs muted">Última nota: {attempts.data[attempts.data.length - 1]!.score}</p>}
              {!allDone ? <p className="xs muted">Disponível após concluir todas as aulas.</p>
                : used >= assessment.max_attempts ? <Alert tone="warning">Limite de tentativas atingido. Fale com a franqueadora pelo Atendimento.</Alert>
                : <Link to={`/portal/ensina/${c.id}/avaliacao`} className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>Fazer avaliação</Link>}
            </section>
          ) : <section className="card card-pad"><p className="small">Este curso não tem avaliação: o certificado é emitido ao concluir a última aula.</p></section>}
          <div><AskAiButton type="course" id={c.id} small /></div>
        </aside>
      </div>
    </>
  );
}
