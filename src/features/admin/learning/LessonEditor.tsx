import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2, Upload } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { fmtSize, uploadPrivate } from '../../../lib/storage';
import { Alert } from '../../../components/ui';

export type AdminLesson = { id: string; title: string; content: string | null; position: number; module_id: string; video_path: string | null; captions_path: string | null; duration_seconds: number | null;
  lesson_materials: { id: string; title: string; storage_path: string; size_bytes: number }[] };

const MATERIAL_MIMES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

export default function LessonEditor({ courseId, lesson, onDelete }: { courseId: string; lesson: AdminLesson; onDelete: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ title: lesson.title, content: lesson.content ?? '', position: lesson.position, minutes: lesson.duration_seconds ? Math.round(lesson.duration_seconds / 60) : 0 });
  const [msg, setMsg] = useState('');
  const inv = () => qc.invalidateQueries({ queryKey: ['admin-course', courseId] });
  const save = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('lessons').update({ title: f.title.trim(), content: f.content.trim() || null, position: f.position, duration_seconds: f.minutes ? f.minutes * 60 : null }).eq('id', lesson.id); if (error) throw error; },
    onSuccess: async () => { setMsg('Aula salva.'); await inv(); },
  });
  const upload = useMutation({
    mutationFn: async ({ kind, file }: { kind: 'video' | 'captions' | 'material'; file: File }) => {
      if (kind === 'video' && !['video/mp4', 'video/webm'].includes(file.type)) throw new Error('Vídeo deve ser MP4 ou WebM.');
      if (kind === 'captions' && !file.name.toLowerCase().endsWith('.vtt')) throw new Error('Legenda deve ser um arquivo WebVTT (.vtt).');
      if (kind === 'material' && !MATERIAL_MIMES.includes(file.type)) throw new Error('Material deve ser PDF, imagem ou Office.');
      const typed = kind === 'captions' ? new File([file], file.name, { type: 'text/vtt' }) : file;
      const path = await uploadPrivate('lesson-media', courseId, typed);
      if (kind === 'material') {
        const { error } = await supabase.from('lesson_materials').insert({ lesson_id: lesson.id, course_id: courseId, title: file.name, storage_path: path, file_name: file.name, mime: typed.type, size_bytes: file.size });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('lessons').update(kind === 'video' ? { video_path: path, video_provider: 'storage' } : { captions_path: path }).eq('id', lesson.id);
        if (error) throw error;
      }
    },
    onSuccess: async () => { setMsg('Arquivo enviado.'); await inv(); },
  });
  const removeMaterial = useMutation({
    mutationFn: async (m: { id: string; storage_path: string }) => { const { error } = await supabase.from('lesson_materials').delete().eq('id', m.id); if (error) throw error; await supabase.storage.from('lesson-media').remove([m.storage_path]); },
    onSuccess: inv,
  });
  const err = save.error ?? upload.error ?? removeMaterial.error;
  const fileInput = (kind: 'video' | 'captions' | 'material', label: string, accept: string) => (
    <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Upload size={14} aria-hidden="true" />{label}
      <input type="file" className="sr-only" accept={accept} disabled={upload.isPending} onChange={(e) => { const file = e.target.files?.[0]; if (file) { setMsg(''); upload.mutate({ kind, file }); } e.target.value = ''; }} /></label>
  );
  return (
    <details className="card" style={{ marginTop: 8 }}>
      <summary className="card-body" style={{ cursor: 'pointer', fontWeight: 600 }}>{lesson.position}. {lesson.title} <span className="xs muted">{lesson.video_path ? '· vídeo' : ''}{lesson.captions_path ? ' · legendas' : ''}{lesson.lesson_materials.length ? ` · ${lesson.lesson_materials.length} material(is)` : ''}</span></summary>
      <form className="card-body stack-sm" onSubmit={(e) => { e.preventDefault(); setMsg(''); save.mutate(); }}>
        {err && <Alert tone="danger">{friendlyError(err)}</Alert>}
        {msg && !err && <Alert tone="success">{msg}</Alert>}
        <div className="form-grid">
          <div className="field"><label htmlFor={`l-t-${lesson.id}`}>Título</label><input id={`l-t-${lesson.id}`} className="input" maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div className="field" style={{ width: 90 }}><label htmlFor={`l-p-${lesson.id}`}>Ordem</label><input id={`l-p-${lesson.id}`} type="number" min={0} className="input" value={f.position} onChange={(e) => setF({ ...f, position: Number(e.target.value) })} /></div>
            <div className="field" style={{ width: 120 }}><label htmlFor={`l-d-${lesson.id}`}>Duração (min)</label><input id={`l-d-${lesson.id}`} type="number" min={0} className="input" value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })} /></div>
          </div>
        </div>
        <div className="field"><label htmlFor={`l-c-${lesson.id}`}>Conteúdo da aula (texto)</label><textarea id={`l-c-${lesson.id}`} className="textarea" maxLength={20000} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></div>
        <div className="row">
          {fileInput('video', lesson.video_path ? 'Trocar vídeo' : 'Enviar vídeo (MP4/WebM)', 'video/mp4,video/webm')}
          {fileInput('captions', lesson.captions_path ? 'Trocar legendas' : 'Enviar legendas (.vtt)', '.vtt,text/vtt')}
          {fileInput('material', 'Adicionar material', MATERIAL_MIMES.join(','))}
          {upload.isPending && <span className="xs muted" aria-busy="true">Enviando…</span>}
        </div>
        {lesson.lesson_materials.length > 0 && (
          <ul className="list-plain">{lesson.lesson_materials.map((m) => (
            <li key={m.id}><span className="grow small">{m.title} <span className="xs muted">· {fmtSize(m.size_bytes)}</span></span>
              <button type="button" className="icon-btn" aria-label={`Remover ${m.title}`} onClick={() => removeMaterial.mutate(m)}><Trash2 size={14} aria-hidden="true" /></button></li>
          ))}</ul>
        )}
        <div className="row"><button className="btn btn-primary btn-sm" disabled={save.isPending}>Salvar aula</button>
          <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={onDelete}>Excluir aula</button></div>
      </form>
    </details>
  );
}
