import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, Modal, QueryState } from '../../../components/ui';
import type { Json } from '../../../lib/database.types';
import { aiErrorText, evalQuestion, type Citation } from '../../ia/api';
import { AnswerText } from '../../ia/AnswerText';
import { useKnowledge } from './IaIndice';

type Result = { passed: boolean; status: string; answer: string; citations: Citation[]; retrieved: string[]; error?: string };
type Case = { id: string; question: string; expected_source_type: string | null; expected_source_id: string | null; expect_no_source: boolean; last_result: Result | null; last_run_at: string | null };

// Aprovação objetiva e auditável: a fonte esperada precisa ser citada (ou a resposta deve ser "sem fonte").
// Nenhum modelo avalia a própria resposta.
async function runCase(c: Case): Promise<Result> {
  try {
    const r = await evalQuestion(c.question) as { answer: string; citations: Citation[]; status: string; sources?: { source_id: string }[] };
    const retrieved = (r.sources ?? []).map((s) => s.source_id);
    const passed = c.expect_no_source ? r.status === 'no_source' : r.status === 'complete' && r.citations.some((x) => x.source_id === c.expected_source_id);
    return { passed, status: r.status, answer: r.answer, citations: r.citations, retrieved };
  } catch (e) {
    return { passed: false, status: 'error', answer: '', citations: [], retrieved: [], error: aiErrorText(e) };
  }
}

export default function IaTestes() {
  const qc = useQueryClient();
  const sources = useKnowledge();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ question: '', source: '', noSource: false });
  const [running, setRunning] = useState<string | null>(null);
  const [detail, setDetail] = useState<Case | null>(null);
  const q = useQuery({
    queryKey: ['ai-evals'],
    queryFn: async () => { const { data, error } = await supabase.from('ai_eval_cases').select('id,question,expected_source_type,expected_source_id,expect_no_source,last_result,last_run_at').order('created_at'); if (error) throw error; return data as unknown as Case[]; },
  });
  const titleOf = (type: string | null, id: string | null) => sources.data?.find((s) => s.source_type === type && s.source_id === id)?.title ?? 'fonte não publicada';
  const create = useMutation({
    mutationFn: async () => {
      const [type, id] = form.noSource ? [null, null] : form.source.split(':');
      const { error } = await supabase.from('ai_eval_cases').insert({ question: form.question.trim(), expect_no_source: form.noSource, expected_source_type: type ?? null, expected_source_id: id ?? null });
      if (error) throw error;
    },
    onSuccess: () => { setOpen(false); setForm({ question: '', source: '', noSource: false }); void qc.invalidateQueries({ queryKey: ['ai-evals'] }); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from('ai_eval_cases').delete().eq('id', id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-evals'] }),
  });
  const [runError, setRunError] = useState<string | null>(null);
  const run = async (list: Case[]) => {
    setRunError(null);
    for (let i = 0; i < list.length; i++) {
      const c = list[i]!;
      setRunning(list.length > 1 ? `Executando ${i + 1} de ${list.length}…` : c.id);
      const result = await runCase(c);
      const { error } = await supabase.from('ai_eval_cases').update({ last_result: result as unknown as Json, last_run_at: new Date().toISOString() }).eq('id', c.id);
      if (error) setRunError(friendlyError(error));
      await qc.invalidateQueries({ queryKey: ['ai-evals'] });
      if (result.error && /limite|desligado|configurado/i.test(result.error)) { setRunError(result.error); break; }
    }
    setRunning(null);
  };
  const cases = q.data ?? [];
  const passed = cases.filter((c) => c.last_result?.passed).length;
  const ran = cases.filter((c) => c.last_result).length;
  const valid = form.question.trim().length >= 5 && (form.noSource || form.source);
  return (
    <div className="stack">
      <div className="row-between">
        <p className="small muted" style={{ maxWidth: 680 }}>Perguntas de referência para validar a qualidade antes e depois de mudanças. O teste passa quando a resposta cita a fonte esperada, ou quando informa que não há fonte. Cada execução consome a cota e o orçamento do provedor.</p>
        <div className="row">
          <button className="btn btn-secondary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Nova pergunta</button>
          <button className="btn btn-primary" disabled={cases.length === 0 || !!running} onClick={() => void run(cases)}><Play size={16} aria-hidden="true" />{running && running.startsWith('Exec') ? running : 'Executar todos'}</button>
        </div>
      </div>
      <div className="sr-only" role="status" aria-live="polite">{running?.startsWith('Exec') ? running : ''}</div>
      {ran > 0 && <Alert tone={passed === ran ? 'success' : 'warning'}>{passed} de {ran} testes executados passaram.</Alert>}
      {runError && <Alert tone="danger">{runError}</Alert>}
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={cases.length === 0} emptyTitle="Nenhuma pergunta de teste" emptyText="Cadastre perguntas com a fonte esperada, incluindo perguntas sem resposta oficial e tentativas de manipulação.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Perguntas de teste">
            <table>
              <caption className="sr-only">Perguntas de teste do Boi IA</caption>
              <thead><tr><th scope="col">Pergunta</th><th scope="col">Esperado</th><th scope="col">Resultado</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>{cases.map((c) => (
                <tr key={c.id}>
                  <td style={{ maxWidth: 360 }}>{c.question}</td>
                  <td className="small">{c.expect_no_source ? 'Sem fonte' : titleOf(c.expected_source_type, c.expected_source_id)}</td>
                  <td>{c.last_result ? <button type="button" className={`badge ${c.last_result.passed ? 'badge-success' : 'badge-danger'}`} style={{ border: 0, cursor: 'pointer' }} onClick={() => setDetail(c)} aria-label={`Ver resultado: ${c.last_result.passed ? 'passou' : 'falhou'}`}>{c.last_result.passed ? 'Passou' : 'Falhou'}</button> : <span className="muted small">não executado</span>}
                    {c.last_run_at && <div className="xs muted">{fmtDateTime(c.last_run_at)}</div>}</td>
                  <td><div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" disabled={!!running} onClick={() => void run([c])} aria-label={`Executar: ${c.question}`}>{running === c.id ? 'Executando…' : 'Executar'}</button>
                    <button className="icon-btn" disabled={!!running || remove.isPending} onClick={() => remove.mutate(c.id)} aria-label={`Excluir: ${c.question}`}><Trash2 size={16} aria-hidden="true" /></button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Nova pergunta de teste">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }}>
          {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
          <div className="field"><label htmlFor="ev-q">Pergunta</label><textarea id="ev-q" className="textarea" maxLength={500} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} /></div>
          <label className="toggle"><input type="checkbox" checked={form.noSource} onChange={(e) => setForm({ ...form, noSource: e.target.checked })} />Não há fonte oficial: a resposta deve informar a limitação</label>
          {!form.noSource && (
            <div className="field"><label htmlFor="ev-s">Fonte esperada</label>
              <select id="ev-s" className="select" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                <option value="">Selecione…</option>
                {(sources.data ?? []).map((s) => <option key={`${s.source_type}:${s.source_id}`} value={`${s.source_type}:${s.source_id}`}>{s.title}</option>)}
              </select></div>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={!valid || create.isPending}>Salvar</button></div>
        </form>
      </Modal>
      <Modal open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title="Resultado do teste" wide>
        {detail?.last_result && (
          <div className="stack">
            <p className="small"><strong>Pergunta:</strong> {detail.question}</p>
            <p className="small"><strong>Esperado:</strong> {detail.expect_no_source ? 'sem fonte' : titleOf(detail.expected_source_type, detail.expected_source_id)} · <strong>Status:</strong> {detail.last_result.status}</p>
            {detail.last_result.error ? <Alert tone="danger">{detail.last_result.error}</Alert>
              : <div className="msg-bubble" style={{ background: 'var(--surface-muted)', borderRadius: 'var(--radius-md)' }}><AnswerText text={detail.last_result.answer} citations={detail.last_result.citations} /></div>}
            {detail.last_result.citations.length > 0 && <p className="xs muted">Citadas: {detail.last_result.citations.map((c) => `[${c.n}] ${c.title}${c.page ? ` p. ${c.page}` : ''}`).join(' · ')}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
