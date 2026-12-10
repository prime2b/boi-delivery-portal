import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { Alert, LoadingRows, PageHead, StateBox } from '../../components/ui';
import { fetchCourse } from './Curso';

type Result = { score: number; passed: boolean; attempts_used: number; max_attempts: number; certificate_code: string | null };

export default function Avaliacao() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const course = useQuery({ queryKey: ['course', id], queryFn: () => fetchCourse(id) });
  const a = course.data?.assessments.find((x) => x.status === 'published');
  // Questões sem gabarito (a coluna correct_index não é legível pelo aluno).
  const questions = useQuery({
    queryKey: ['assessment-q', a?.id], enabled: !!a,
    queryFn: async () => { const { data, error } = await supabase.from('assessment_questions').select('id,position,prompt,options').eq('assessment_id', a!.id).order('position'); if (error) throw error; return data as { id: string; position: number; prompt: string; options: string[] }[]; },
  });
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<Result | null>(null);
  const submit = useMutation({
    mutationFn: async () => {
      const qs = questions.data ?? [];
      const arr = qs.map((q) => answers[q.position] ?? -1);
      const { data, error } = await supabase.rpc('submit_assessment', { p_assessment: a!.id, p_answers: arr });
      if (error) throw error;
      return (data as Result[])[0]!;
    },
    onSuccess: async (r) => { setResult(r); setAnswers({}); await qc.invalidateQueries({ queryKey: ['my-learning'] }); await qc.invalidateQueries({ queryKey: ['my-attempts'] }); },
  });

  if (course.isPending) return <div className="card"><LoadingRows /></div>;
  if (!course.data || !a) return <div className="card"><StateBox kind="forbidden" title="Avaliação indisponível" text="Este curso não tem avaliação publicada para você." /></div>;
  const qs = questions.data ?? [];
  const complete = qs.length > 0 && qs.every((q) => answers[q.position] !== undefined);
  return (
    <>
      <PageHead title={a.title} crumbs={[{ to: '/portal/ensina', label: 'Boi Ensina' }, { to: `/portal/ensina/${id}`, label: course.data.title }, { label: 'Avaliação' }]}
        desc={`Nota mínima ${a.min_score}. Até ${a.max_attempts} tentativa(s). A correção é feita no servidor.`} />
      {result && (
        <div style={{ marginBottom: 16 }}>
          {result.passed ? (
            <Alert tone="success" title={`Aprovado com nota ${result.score}!`}>{result.certificate_code && <>Seu certificado foi emitido. <Link to={`/portal/certificados/${result.certificate_code}`}>Ver certificado</Link></>}</Alert>
          ) : (
            <Alert tone="warning" title={`Nota ${result.score}: abaixo do mínimo (${a.min_score}).`}>{result.attempts_used < result.max_attempts ? `Você ainda tem ${result.max_attempts - result.attempts_used} tentativa(s). Revise as aulas antes de tentar de novo.` : 'Limite de tentativas atingido. Fale com a franqueadora pelo Atendimento.'}</Alert>
          )}
        </div>
      )}
      {submit.error && <div style={{ marginBottom: 16 }}><Alert tone="danger">{friendlyError(submit.error)}</Alert></div>}
      {!result?.passed && (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (complete) submit.mutate(); }}>
          {questions.isPending ? <LoadingRows /> : qs.map((q) => (
            <fieldset key={q.id} className="card card-pad stack-sm" style={{ margin: 0 }}>
              <legend className="sr-only">Questão {q.position}</legend>
              <p style={{ fontWeight: 600 }}>{q.position}. {q.prompt}</p>
              {q.options.map((o, i) => (
                <label key={i} className="toggle"><input type="radio" name={`q${q.position}`} checked={answers[q.position] === i} onChange={() => setAnswers((s) => ({ ...s, [q.position]: i }))} />{o}</label>
              ))}
            </fieldset>
          ))}
          <div className="row"><button className="btn btn-primary" disabled={!complete || submit.isPending}>{submit.isPending ? 'Enviando…' : 'Enviar respostas'}</button>
            {!complete && <span className="xs muted">Responda todas as questões para enviar.</span>}</div>
        </form>
      )}
    </>
  );
}
