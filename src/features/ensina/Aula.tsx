import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, FileText } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { downloadPrivate, fmtSize } from '../../lib/storage';
import { getPlayback } from '../../lib/video';
import { Alert, LoadingRows, PageHead, StateBox } from '../../components/ui';
import { fetchCourse, orderedLessons } from './Curso';
import { fetchMyLearning } from './api';
import AskAiButton from '../ia/AskAiButton';

export default function Aula() {
  const { id = '', lessonId = '' } = useParams();
  const uid = useAuth().session?.user.id;
  const qc = useQueryClient();
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(0);
  const course = useQuery({ queryKey: ['course', id], queryFn: () => fetchCourse(id) });
  const lesson = useQuery({
    queryKey: ['lesson', lessonId],
    queryFn: async () => {
      const { data, error } = await supabase.from('lessons').select('id,title,content,video_provider,video_path,captions_path,duration_seconds,lesson_materials(id,title,storage_path,file_name,size_bytes)').eq('id', lessonId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const playback = useQuery({ queryKey: ['playback', lessonId], enabled: !!lesson.data?.video_path, staleTime: 60 * 60_000, queryFn: () => getPlayback(lesson.data!) });
  const learning = useQuery({ queryKey: ['my-learning', uid], enabled: !!uid, queryFn: () => fetchMyLearning(uid!) });
  const save = useMutation({
    mutationFn: async ({ seconds, completed }: { seconds: number; completed: boolean }) => {
      const { error } = await supabase.rpc('save_lesson_progress', { p_lesson: lessonId, p_seconds: Math.floor(seconds), p_completed: completed });
      if (error) throw error;
    },
    onSuccess: (_d, v) => { if (v.completed) void qc.invalidateQueries({ queryKey: ['my-learning'] }); },
  });
  const saveRef = useRef(save.mutate);
  useEffect(() => { saveRef.current = save.mutate; });

  // Salva o progresso a cada 15 s de reprodução e conclui ao atingir 90%.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => {
      if (v.currentTime - lastSaved.current >= 15) { lastSaved.current = v.currentTime; saveRef.current({ seconds: v.currentTime, completed: false }); }
    };
    const onEnd = () => saveRef.current({ seconds: v.duration || v.currentTime, completed: true });
    const onProgress = () => { if (v.duration && v.currentTime / v.duration >= 0.9) { v.removeEventListener('timeupdate', onProgress); saveRef.current({ seconds: v.currentTime, completed: true }); } };
    v.addEventListener('timeupdate', onTime); v.addEventListener('timeupdate', onProgress); v.addEventListener('ended', onEnd);
    return () => { v.removeEventListener('timeupdate', onTime); v.removeEventListener('timeupdate', onProgress); v.removeEventListener('ended', onEnd); };
  }, [playback.data]);

  if (course.isPending || lesson.isPending) return <div className="card"><LoadingRows /></div>;
  if (!course.data || !lesson.data) return <div className="card"><StateBox kind="forbidden" title="Aula indisponível" text="Esta aula não existe ou não está liberada para você." /></div>;
  const all = orderedLessons(course.data);
  const idx = all.findIndex((l) => l.id === lessonId);
  const prev = all[idx - 1]; const next = all[idx + 1];
  const done = (learning.data?.progress ?? []).some((p) => p.lesson_id === lessonId && p.completed_at);
  const l = lesson.data;

  return (
    <>
      <PageHead title={l.title} crumbs={[{ to: '/portal/ensina', label: 'Boi Ensina' }, { to: `/portal/ensina/${id}`, label: course.data.title }, { label: `Aula ${idx + 1}` }]} actions={<AskAiButton type="course" id={id!} />} />
      <div className="layout-main-aside">
        <div className="stack">
          {l.video_path ? (
            playback.error ? <Alert tone="danger">{friendlyError(playback.error)}</Alert>
            : <div className="player" style={{ background: '#000' }}>
                {playback.data ? (
                  <video ref={videoRef} controls preload="metadata" style={{ width: '100%', height: '100%' }} crossOrigin="anonymous" aria-label={`Vídeo da aula ${l.title}`}>
                    <source src={playback.data.src} />
                    {playback.data.captions && <track kind="captions" srcLang="pt-BR" label="Português" src={playback.data.captions} default />}
                  </video>
                ) : <p aria-busy="true">Carregando vídeo…</p>}
              </div>
          ) : null}
          {l.content && <section className="card card-pad"><p style={{ whiteSpace: 'pre-wrap' }}>{l.content}</p></section>}
          {l.video_path && !l.captions_path && <p className="xs muted">Esta aula ainda não tem legendas.</p>}
          {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
          <div className="row-between">
            {prev ? <Link to={`/portal/ensina/${id}/aula/${prev.id}`} className="btn btn-ghost"><ChevronLeft size={16} aria-hidden="true" />Anterior</Link> : <span />}
            <div className="row">
              {done ? <span className="badge badge-success"><CheckCircle2 size={12} aria-hidden="true" />Aula concluída</span>
                : <button className="btn btn-secondary" disabled={save.isPending} onClick={() => save.mutate({ seconds: videoRef.current?.currentTime ?? 0, completed: true })}><CheckCircle2 size={16} aria-hidden="true" />Marcar como concluída</button>}
              {next ? <Link to={`/portal/ensina/${id}/aula/${next.id}`} className="btn btn-primary">Próxima<ChevronRight size={16} aria-hidden="true" /></Link>
                : <Link to={`/portal/ensina/${id}`} className="btn btn-primary">Voltar ao curso</Link>}
            </div>
          </div>
        </div>
        <aside className="stack">
          {l.lesson_materials.length > 0 && (
            <section className="card card-pad stack-sm" aria-labelledby="mat-t">
              <h2 id="mat-t" style={{ fontSize: 'var(--text-md)' }}>Materiais</h2>
              <ul className="list-plain">{l.lesson_materials.map((m) => (
                <li key={m.id}><FileText size={16} aria-hidden="true" style={{ marginTop: 2 }} /><span className="grow">{m.title}<span className="xs muted" style={{ display: 'block' }}>{fmtSize(m.size_bytes)}</span></span>
                  <button className="icon-btn" aria-label={`Baixar ${m.title}`} onClick={() => { void downloadPrivate('lesson-media', m.storage_path, m.file_name); }}><Download size={16} aria-hidden="true" /></button></li>
              ))}</ul>
            </section>
          )}
          <p className="xs muted">O progresso é salvo automaticamente enquanto você assiste.</p>
        </aside>
      </div>
    </>
  );
}
