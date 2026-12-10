import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Clock, Paperclip, Upload, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDate } from '../../lib/format';
import { uploadPrivate } from '../../lib/storage';
import { Alert, LoadingRows, PageHead, Progress, StateBox } from '../../components/ui';

export type Step = { step_id: string; phase: string; title: string; description: string | null; step_position: number; required: boolean; due_date: string | null;
  link_type: string; link_id: string | null; needs_evidence: boolean; status: string; evidence_name: string | null; note: string | null; review_note: string | null; completed_at: string | null };

export async function fetchMyAssignment() {
  const { data, error } = await supabase.from('onboarding_assignments').select('id,status,start_date,completed_at,franchise_id').in('status', ['active', 'completed']).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}
export async function fetchOverview(assignmentId: string) {
  const { data, error } = await supabase.rpc('onboarding_overview', { p_assignment: assignmentId });
  if (error) throw error;
  return (data ?? []) as Step[];
}
export function StepStatus({ s, today }: { s: Step; today: string }) {
  if (s.status === 'done') return <span className="badge badge-success"><CheckCircle2 size={12} aria-hidden="true" />Concluída</span>;
  if (s.status === 'submitted') return <span className="badge badge-info"><Clock size={12} aria-hidden="true" />Aguardando validação</span>;
  if (s.status === 'rejected') return <span className="badge badge-danger"><XCircle size={12} aria-hidden="true" />Evidência recusada</span>;
  if (s.due_date && s.due_date < today) return <span className="badge badge-warning">Atrasada</span>;
  return <span className="badge">Pendente</span>;
}
const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function StepActions({ a, s, canAct }: { a: string; s: Step; canAct: boolean }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const inv = () => qc.invalidateQueries({ queryKey: ['onboarding'] });
  const complete = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc('complete_onboarding_step', { p_assignment: a, p_step: s.step_id }); if (error) throw error; }, onSuccess: inv });
  const evidence = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Escolha o arquivo.');
      if (file.size > 20 * 1024 * 1024) throw new Error('Arquivo acima de 20 MB.');
      const path = await uploadPrivate('onboarding', `${a}/${s.step_id}`, file);
      const { error } = await supabase.rpc('submit_onboarding_evidence', { p_assignment: a, p_step: s.step_id, p_path: path, p_file_name: file.name });
      if (error) throw error;
    },
    onSuccess: async () => { setFile(null); await inv(); },
  });
  const err = complete.error ?? evidence.error;
  if (s.status === 'done') return null;
  if (s.link_type === 'document') return <Link className="btn btn-secondary btn-sm" to={`/portal/documentos/${s.link_id}`}>Abrir documento e confirmar leitura</Link>;
  if (s.link_type === 'course') return <Link className="btn btn-secondary btn-sm" to={`/portal/ensina/${s.link_id}`}>Ir para o curso</Link>;
  if (!canAct) return <span className="xs muted">O titular da franquia conclui esta etapa.</span>;
  return (
    <div className="stack-sm">
      {err && <Alert tone="danger">{friendlyError(err)}</Alert>}
      {s.needs_evidence ? (s.status === 'submitted' ? null : (
        <div className="row">
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Paperclip size={14} aria-hidden="true" />{file ? file.name : 'Escolher evidência'}
            <input type="file" className="sr-only" accept={ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
          <button className="btn btn-primary btn-sm" disabled={!file || evidence.isPending} onClick={() => evidence.mutate()}><Upload size={14} aria-hidden="true" />{evidence.isPending ? 'Enviando…' : 'Enviar para validação'}</button>
        </div>
      )) : <button className="btn btn-primary btn-sm" disabled={complete.isPending} onClick={() => complete.mutate()}>Marcar como concluída</button>}
    </div>
  );
}

export default function Jornada() {
  const auth = useAuth();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const assignment = useQuery({ queryKey: ['onboarding', 'mine'], queryFn: fetchMyAssignment });
  const steps = useQuery({ queryKey: ['onboarding', 'overview', assignment.data?.id], enabled: !!assignment.data, queryFn: () => fetchOverview(assignment.data!.id) });
  if (assignment.isPending) return <div className="card"><LoadingRows /></div>;
  if (!assignment.data) return <><PageHead title="Minha jornada" /><div className="card"><StateBox kind="empty" title="Nenhuma jornada atribuída" text="Quando a franqueadora iniciar sua jornada de onboarding, as etapas aparecem aqui." /></div></>;
  const a = assignment.data;
  const canAct = a.status === 'active' && auth.active.some((m) => m.franchise_id === a.franchise_id && m.permissions.includes('team.manage'));
  const req = (steps.data ?? []).filter((s) => s.required);
  const done = req.filter((s) => s.status === 'done').length;
  const phases = [...new Set((steps.data ?? []).map((s) => s.phase))];
  return (
    <>
      <PageHead title="Minha jornada" desc={`Onboarding iniciado em ${fmtDate(a.start_date)}. Sem pontuação: o objetivo é deixar sua operação pronta.`} />
      {a.status === 'completed' && <div style={{ marginBottom: 16 }}><Alert tone="success" title="Jornada concluída!">Todas as etapas obrigatórias foram finalizadas em {fmtDate(a.completed_at)}.</Alert></div>}
      <div className="card card-pad stack-sm" style={{ marginBottom: 16 }}>
        <div className="row-between"><strong>{done} de {req.length} etapas obrigatórias concluídas</strong><span className="small muted">{(steps.data ?? []).length - req.length} opcional(is)</span></div>
        <Progress value={req.length ? Math.round((done / req.length) * 100) : 0} label="Progresso da jornada" />
      </div>
      {steps.isPending ? <LoadingRows /> : (
        <div className="grid grid-2">
          {phases.map((ph) => (
            <section key={ph} className="card card-pad" aria-labelledby={`fase-${ph}`}>
              <h2 id={`fase-${ph}`} style={{ fontSize: 'var(--text-md)' }}>{ph}</h2>
              <ul className="list-plain">
                {(steps.data ?? []).filter((s) => s.phase === ph).map((s) => (
                  <li key={s.step_id} style={{ display: 'block' }}>
                    <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                      {s.status === 'done' ? <CheckCircle2 size={18} aria-hidden="true" style={{ color: 'var(--success)', flex: 'none', marginTop: 2 }} /> : <Circle size={18} aria-hidden="true" style={{ color: 'var(--text-muted)', flex: 'none', marginTop: 2 }} />}
                      <div className="grow stack-sm" style={{ gap: 4 }}>
                        <div className="row-between"><strong className="small">{s.title}</strong><StepStatus s={s} today={today} /></div>
                        {s.description && <span className="xs muted">{s.description}</span>}
                        <span className="xs muted">{s.required ? 'Obrigatória' : 'Opcional'}{s.due_date ? ` · prazo ${fmtDate(s.due_date)}` : ''}{s.needs_evidence ? ' · requer evidência validada' : ''}{s.link_type !== 'none' ? ' · conclusão automática' : ''}</span>
                        {s.evidence_name && <span className="xs">Evidência: {s.evidence_name}</span>}
                        {s.status === 'rejected' && s.review_note && <Alert tone="warning" title="Motivo da recusa:">{s.review_note}</Alert>}
                        {a.status === 'active' && <StepActions a={a.id} s={s} canAct={canAct} />}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
