import { supabase } from '../../lib/supabase';

export type CourseCard = { id: string; title: string; description: string | null; track: string | null; required: boolean; cover_path: string | null; position: number;
  lessons: { id: string }[]; course_prerequisites: { requires_course_id: string }[] };

export async function fetchCatalog() {
  const { data, error } = await supabase.from('courses').select('id,title,description,track,required,cover_path,position,lessons(id),course_prerequisites!course_prerequisites_course_id_fkey(requires_course_id)')
    .eq('status', 'published').order('position').order('title');
  if (error) throw error;
  return data as unknown as CourseCard[];
}

export async function fetchMyLearning(userId: string) {
  const [p, c] = await Promise.all([
    supabase.from('lesson_progress').select('lesson_id,course_id,seconds_watched,completed_at,updated_at').eq('user_id', userId),
    supabase.from('certificates').select('course_id,code,issued_at,score').eq('user_id', userId),
  ]);
  if (p.error) throw p.error;
  if (c.error) throw c.error;
  return { progress: p.data, certificates: c.data };
}

export type Learning = Awaited<ReturnType<typeof fetchMyLearning>>;
export function courseStats(c: { id: string; lessons: { id: string }[] }, l: Learning | undefined) {
  const done = new Set((l?.progress ?? []).filter((p) => p.course_id === c.id && p.completed_at).map((p) => p.lesson_id));
  const total = c.lessons.length;
  const cert = l?.certificates.find((x) => x.course_id === c.id) ?? null;
  return { done: c.lessons.filter((x) => done.has(x.id)).length, total, pct: total ? Math.round((c.lessons.filter((x) => done.has(x.id)).length / total) * 100) : 0, cert };
}
export function prereqsMet(c: CourseCard, l: Learning | undefined) {
  const certs = new Set((l?.certificates ?? []).map((x) => x.course_id));
  return c.course_prerequisites.every((p) => certs.has(p.requires_course_id));
}
