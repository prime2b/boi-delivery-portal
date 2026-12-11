// P3 · Testes de API contra o Supabase LOCAL: Boi Ensina (gabarito protegido, mídia privada por audiência,
// tentativas limitadas, certificado) e Onboarding (isolamento entre franquias, evidência e conclusão derivada).
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addMembership, admin, anonClient, createUser, elevateToAal2, must, run, signIn } from './helpers';

let fa: string, fb: string;
let superC: SupabaseClient, titularA: SupabaseClient, titularB: SupabaseClient, equipeA: SupabaseClient;
let courseId: string, lessonId: string, videoPath: string, assessmentId: string, certCode: string;
let versionId: string, assignmentId: string, courseStep: string, evidenceStep: string, manualStep: string;

const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]);
const pdf = new TextEncoder().encode('%PDF-1.4\n% evidencia\n');

beforeAll(async () => {
  const r = (await must(admin.from('regions').insert({ name: `P3 API R ${run}` }).select('id').single())).id;
  fa = (await must(admin.from('franchises').insert({ name: `P3 API A ${run}`, region_id: r }).select('id').single())).id;
  fb = (await must(admin.from('franchises').insert({ name: `P3 API B ${run}`, region_id: r }).select('id').single())).id;
  const [sa, ta, tb, ea] = await Promise.all([createUser('p3-super'), createUser('p3-titular-a'), createUser('p3-titular-b'), createUser('p3-equipe-a')]);
  await addMembership(sa.id, null, 'superadmin');
  await addMembership(ta.id, fa, 'titular');
  await addMembership(tb.id, fb, 'titular');
  await addMembership(ea.id, fa, 'equipe');
  [superC, titularA, titularB, equipeA] = await Promise.all([signIn(sa.email), signIn(ta.email), signIn(tb.email), signIn(ea.email)]);
  await elevateToAal2(superC);
});

describe('Boi Ensina', () => {
  it('superadmin monta o curso (módulo, aula, vídeo privado, avaliação) com audiência só da franquia A', async () => {
    courseId = (await must(superC.from('courses').insert({ title: `Curso API ${run}` }).select('id').single())).id;
    const mod = (await must(superC.from('course_modules').insert({ course_id: courseId, title: 'Módulo único', position: 1 }).select('id').single())).id;
    videoPath = `${courseId}/${crypto.randomUUID()}/aula.mp4`;
    await must(superC.storage.from('lesson-media').upload(videoPath, mp4, { contentType: 'video/mp4' }));
    lessonId = (await must(superC.from('lessons').insert({ course_id: courseId, module_id: mod, title: 'Aula 1', position: 1, video_path: videoPath, duration_seconds: 60 }).select('id').single())).id;
    assessmentId = await must(superC.rpc('save_assessment', { p_course: courseId, p_title: 'Final', p_min_score: 100, p_max_attempts: 2,
      p_questions: [{ prompt: 'Quanto é 1+1?', options: ['1', '2'], correct: 1 }, { prompt: 'Cor do céu?', options: ['azul', 'verde', 'roxo'], correct: 0 }] }));
    // Sem audiência a publicação é recusada (falha fechada).
    expect((await superC.rpc('set_course_status', { p_course: courseId, p_status: 'published' })).error).not.toBeNull();
    await must(superC.from('content_audiences').insert({ content_type: 'course', content_id: courseId, kind: 'franchise', target_id: fa }));
    await must(superC.rpc('set_course_status', { p_course: courseId, p_status: 'published' }));
  });

  it('gabarito nunca é legível pelo franqueado (coluna sem grant e RPC negada)', async () => {
    const q = await titularA.from('assessment_questions').select('correct_index').eq('assessment_id', assessmentId);
    expect(q.error).not.toBeNull();
    expect(await must(titularA.from('assessment_questions').select('prompt,options').eq('assessment_id', assessmentId))).toHaveLength(2);
    expect((await titularA.rpc('assessment_answer_key', { p_assessment: assessmentId })).error).not.toBeNull();
    expect(await must(superC.rpc('assessment_answer_key', { p_assessment: assessmentId }))).toHaveLength(2);
  });

  it('franquia B não vê o curso, a aula nem obtém URL assinada do vídeo', async () => {
    expect(await must(titularB.from('courses').select('id').eq('id', courseId))).toHaveLength(0);
    expect(await must(titularB.from('lessons').select('id').eq('id', lessonId))).toHaveLength(0);
    expect((await titularB.storage.from('lesson-media').createSignedUrl(videoPath, 60)).error).not.toBeNull();
    expect((await titularB.rpc('save_lesson_progress', { p_lesson: lessonId, p_seconds: 10, p_completed: true })).error).not.toBeNull();
    expect((await titularA.storage.from('lesson-media').upload(`${courseId}/x/hack.mp4`, mp4, { contentType: 'video/mp4' })).error).not.toBeNull();
  });

  it('titular A assiste (URL assinada), conclui, erra, acerta e recebe certificado; tentativas são limitadas', async () => {
    const signed = await titularA.storage.from('lesson-media').createSignedUrl(videoPath, 60);
    expect(signed.error).toBeNull();
    expect((await fetch(signed.data!.signedUrl)).status).toBe(200);
    // Avaliação antes de concluir as aulas é recusada.
    expect((await titularA.rpc('submit_assessment', { p_assessment: assessmentId, p_answers: [1, 0] })).error).not.toBeNull();
    await must(titularA.rpc('save_lesson_progress', { p_lesson: lessonId, p_seconds: 60, p_completed: true }));
    const wrong = (await must(titularA.rpc('submit_assessment', { p_assessment: assessmentId, p_answers: [0, 0] })))[0];
    expect(wrong).toMatchObject({ score: 50, passed: false, attempts_used: 1, certificate_code: null });
    const right = (await must(titularA.rpc('submit_assessment', { p_assessment: assessmentId, p_answers: [1, 0] })))[0];
    expect(right).toMatchObject({ score: 100, passed: true, attempts_used: 2 });
    certCode = right.certificate_code;
    expect(certCode).toMatch(/^BD-[A-Z0-9]{10}$/);
    expect((await titularA.rpc('submit_assessment', { p_assessment: assessmentId, p_answers: [1, 0] })).error).not.toBeNull();
  });

  it('certificado é verificável por usuário autenticado e não pelo anônimo; relatório mostra o progresso', async () => {
    const v = await must(titularB.rpc('verify_certificate', { p_code: certCode }));
    expect(v[0]).toMatchObject({ course: `Curso API ${run}`, score: 100 });
    expect((await anonClient().rpc('verify_certificate', { p_code: certCode })).error).not.toBeNull();
    const report = await must(superC.rpc('course_progress_report', { p_course: courseId }));
    const row = report.find((x: { franchise_name: string; certificate_code: string | null }) => x.franchise_name === `P3 API A ${run}` && x.certificate_code);
    expect(row).toMatchObject({ lessons_done: 1, lessons_total: 1, best_score: 100, attempts: 2 });
    expect((await titularB.rpc('course_progress_report', { p_course: courseId })).data ?? []).toHaveLength(0);
  });
});

describe('Onboarding', () => {
  it('superadmin publica modelo com etapas manual, com evidência e vinculada ao curso, e atribui à franquia A', async () => {
    const tpl = (await must(superC.from('onboarding_templates').insert({ name: `Jornada API ${run}` }).select('id').single())).id;
    versionId = await must(superC.rpc('publish_onboarding_version', { p_template: tpl, p_steps: [
      { phase: 'Pré-inauguração', title: 'Kickoff', required: true, due_days: '0' },
      { phase: 'Pré-inauguração', title: 'Alvará', required: true, needs_evidence: true },
      { phase: 'Treinamento', title: 'Curso base', required: true, link_type: 'course', link_id: courseId },
    ] }));
    assignmentId = await must(superC.rpc('assign_onboarding', { p_franchise: fa, p_version: versionId }));
    expect((await superC.rpc('assign_onboarding', { p_franchise: fa, p_version: versionId })).error).not.toBeNull();
    const steps = await must(superC.from('onboarding_steps').select('id,title').eq('version_id', versionId));
    const by = (t: string) => steps.find((s: { title: string }) => s.title === t).id as string;
    [manualStep, evidenceStep, courseStep] = [by('Kickoff'), by('Alvará'), by('Curso base')];
  });

  it('franquia B não vê a jornada; equipe vê, mas não conclui etapas', async () => {
    expect(await must(titularB.from('onboarding_assignments').select('id').eq('id', assignmentId))).toHaveLength(0);
    expect((await titularB.rpc('onboarding_overview', { p_assignment: assignmentId })).data ?? []).toHaveLength(0);
    expect((await titularB.rpc('complete_onboarding_step', { p_assignment: assignmentId, p_step: manualStep })).error).not.toBeNull();
    expect(await must(equipeA.from('onboarding_assignments').select('id').eq('id', assignmentId))).toHaveLength(1);
    expect((await equipeA.rpc('complete_onboarding_step', { p_assignment: assignmentId, p_step: manualStep })).error).not.toBeNull();
  });

  it('etapa de curso aparece concluída pelo certificado já emitido; etapa com evidência não aceita conclusão manual', async () => {
    const ov = await must(titularA.rpc('onboarding_overview', { p_assignment: assignmentId }));
    expect(ov.find((s: { step_id: string }) => s.step_id === courseStep).status).toBe('done');
    expect((await titularA.rpc('complete_onboarding_step', { p_assignment: assignmentId, p_step: evidenceStep })).error).not.toBeNull();
    await must(titularA.rpc('complete_onboarding_step', { p_assignment: assignmentId, p_step: manualStep }));
  });

  it('evidência: B não envia para A; recusa exige motivo; validação conclui a jornada', async () => {
    const path = `${assignmentId}/${evidenceStep}/${crypto.randomUUID()}/alvara.pdf`;
    expect((await titularB.storage.from('onboarding').upload(path, pdf, { contentType: 'application/pdf' })).error).not.toBeNull();
    await must(titularA.storage.from('onboarding').upload(path, pdf, { contentType: 'application/pdf' }));
    expect((await titularB.storage.from('onboarding').createSignedUrl(path, 60)).error).not.toBeNull();
    await must(titularA.rpc('submit_onboarding_evidence', { p_assignment: assignmentId, p_step: evidenceStep, p_path: path, p_file_name: 'alvara.pdf' }));
    expect((await superC.rpc('review_onboarding_evidence', { p_assignment: assignmentId, p_step: evidenceStep, p_approve: false })).error).not.toBeNull();
    expect((await titularA.rpc('review_onboarding_evidence', { p_assignment: assignmentId, p_step: evidenceStep, p_approve: true })).error).not.toBeNull();
    expect((await superC.storage.from('onboarding').createSignedUrl(path, 60)).error).toBeNull();
    await must(superC.rpc('review_onboarding_evidence', { p_assignment: assignmentId, p_step: evidenceStep, p_approve: true, p_note: 'ok' }));
    const a = await must(superC.from('onboarding_assignments').select('status,completed_at').eq('id', assignmentId).single());
    expect(a.status).toBe('completed');
    const summary = await must(superC.rpc('onboarding_assignments_summary'));
    expect(summary.find((s: { assignment_id: string }) => s.assignment_id === assignmentId)).toMatchObject({ required_total: 3, required_done: 3, awaiting_validation: 0 });
  });
});
