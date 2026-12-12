// Automação editorial (PRD §7.1) — aba "Automação" de /admin/conecta e /admin/marketing.
// Configuração (editorial.automate), "Gerar rascunho agora", histórico de tarefas, cancelamento e nova tentativa (content.edit).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, RotateCcw, Sparkles, X } from 'lucide-react';
import { functionsUrl, supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, LoadingRows, QueryState, StateBox } from '../../../components/ui';
import AudienceEditor, { type AudienceValue } from '../../../components/AudienceEditor';

export type EditorialKind = 'feed_post' | 'marketing_campaign';
type Aud = { kind: string; target_id?: string | null; target_role?: string | null };
type Config = {
  kind: EditorialKind; enabled: boolean; weekdays: number[]; run_time: string; weekly_limit: number; themes: string[]; tone: string | null;
  instructions: string | null; audience: Aud[]; campaign_audience_type: string | null; template_ids: string[]; monthly_budget_usd: number; updated_at: string;
};
type Job = { id: string; trigger: string; status: string; phase: string; attempts: number; max_attempts: number; error: string | null; cost_usd: number;
  created_at: string; finished_at: string | null; next_attempt_at: string; feed_post_id: string | null; campaign_id: string | null; cancel_requested: boolean };

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const JOB_STATUS: Record<string, [string, string]> = {
  queued: ['Na fila', 'badge-info'], running: ['Gerando', 'badge-brand'], succeeded: ['Concluída', 'badge-success'], failed: ['Falhou', 'badge-danger'], cancelled: ['Cancelada', ''],
};
const LABEL: Record<EditorialKind, { what: string; plural: string }> = {
  feed_post: { what: 'publicação', plural: 'publicações' }, marketing_campaign: { what: 'campanha', plural: 'campanhas' },
};

const toValue = (a: Aud[]): AudienceValue => a.length === 0 ? { kind: 'all', targets: [] }
  : { kind: a[0]!.kind as AudienceValue['kind'], targets: a.map((x) => x.target_id ?? x.target_role ?? '').filter(Boolean) };
const fromValue = (v: AudienceValue): Aud[] => v.kind === 'all' ? [{ kind: 'all' }]
  : v.targets.map((t) => (v.kind === 'role' ? { kind: 'role', target_role: t } : { kind: v.kind, target_id: t }));

async function generateNow(kind: EditorialKind): Promise<string> {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/editorial-worker`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, 'x-correlation-id': crypto.randomUUID() },
    body: JSON.stringify({ action: 'generate', kind }),
  });
  const body = (await res.json().catch(() => ({}))) as { job_id?: string; error?: string };
  if (!res.ok || !body.job_id) throw new Error(body.error ?? 'Não foi possível pedir o rascunho agora.');
  return body.job_id;
}

/** Próxima janela agendada (horário de Brasília), para orientar o administrador. */
function nextRun(c: Config): string {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  const [h, m] = c.run_time.split(':').map(Number);
  for (let d = 0; d < 8; d++) {
    const t = new Date(now); t.setDate(now.getDate() + d); t.setHours(h!, m!, 0, 0);
    if (c.weekdays.includes(t.getDay()) && t > now) return `${DAY_NAMES[t.getDay()]}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return '—';
}

export default function Automacao({ kind }: { kind: EditorialKind }) {
  const auth = useAuth();
  const qc = useQueryClient();
  const canConfigure = auth.can('editorial.automate');
  const canGenerate = auth.can('content.edit');
  const [notice, setNotice] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const cfg = useQuery({
    queryKey: ['editorial-config', kind],
    queryFn: async () => { const { data, error } = await supabase.from('editorial_configs').select('*').eq('kind', kind).single(); if (error) throw error; return data as unknown as Config; },
  });
  const jobs = useQuery({
    queryKey: ['editorial-jobs', kind],
    queryFn: async () => {
      const { data, error } = await supabase.from('generation_jobs').select('id,trigger,status,phase,attempts,max_attempts,error,cost_usd,created_at,finished_at,next_attempt_at,feed_post_id,campaign_id,cancel_requested')
        .eq('kind', kind).order('created_at', { ascending: false }).limit(30);
      if (error) throw error;
      return data as unknown as Job[];
    },
    // Enquanto houver tarefa na fila ou gerando, atualiza a cada 3 s.
    refetchInterval: (q) => ((q.state.data ?? []).some((j) => j.status === 'queued' || j.status === 'running') ? 3000 : false),
  });
  const spend = useQuery({
    queryKey: ['editorial-spend', kind],
    queryFn: async () => { const { data, error } = await supabase.rpc('editorial_month_spend', { p_kind: kind }); if (error) throw error; return Number(data); },
  });
  const refresh = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['editorial-jobs', kind] }), qc.invalidateQueries({ queryKey: ['editorial-spend', kind] }),
      qc.invalidateQueries({ queryKey: [kind === 'feed_post' ? 'admin-feed' : 'admin-campaigns'] })]);
  };
  const gen = useMutation({ mutationFn: () => generateNow(kind), onSuccess: async () => { setNotice(`Pedido registrado. O rascunho aparece na fila de revisão em instantes.`); await refresh(); } });
  const cancel = useMutation({
    mutationFn: async (id: string) => { const { data, error } = await supabase.rpc('editorial_cancel_job', { p_job: id }); if (error) throw error; return data as string; },
    onSuccess: async (r) => { setNotice(r === 'cancelled' ? 'Tarefa cancelada.' : 'Cancelamento pedido: a tarefa em execução para sem gravar rascunho.'); await refresh(); },
  });
  const retry = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc('editorial_retry_job', { p_job: id }); if (error) throw error; },
    onSuccess: async () => { setNotice('Nova tentativa na fila. O agendador retoma em até 1 minuto.'); await refresh(); },
  });

  if (cfg.isPending) return <div className="card"><LoadingRows /></div>;
  if (cfg.error || !cfg.data) return <div className="card"><StateBox kind="error" title="Não foi possível carregar a automação" text="Verifique se sua sessão tem verificação em duas etapas ativa." action={<button className="btn btn-secondary" onClick={() => cfg.refetch()}>Tentar novamente</button>} /></div>;
  const c = cfg.data;
  const pending = (jobs.data ?? []).filter((j) => j.status === 'queued' || j.status === 'running').length;
  const err = gen.error ?? cancel.error ?? retry.error;
  return (
    <div className="stack">
      <section className="card card-pad stack-sm" aria-labelledby="auto-status">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div className="stack-sm">
            <h2 id="auto-status" style={{ fontSize: 'var(--text-md)' }}><Bot size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />Automação editorial</h2>
            <p className="small" style={{ margin: 0 }}>
              <span className={`badge ${c.enabled ? 'badge-success' : ''}`}>{c.enabled ? 'Ligada' : 'Desligada'}</span>{' '}
              {c.enabled ? <>Próxima geração: <strong>{nextRun(c)}</strong> (Brasília) · até {c.weekly_limit} por semana</> : 'Nenhuma tarefa é criada enquanto estiver desligada.'}
            </p>
            <p className="small muted" style={{ margin: 0 }} aria-live="polite">
              Gasto no mês: <strong>US$ {(spend.data ?? 0).toFixed(4)}</strong> de US$ {Number(c.monthly_budget_usd).toFixed(2)}{pending > 0 && ` · ${pending} tarefa(s) em andamento`}
            </p>
          </div>
          {canGenerate && (
            <button className="btn btn-primary" disabled={!c.enabled || gen.isPending} onClick={() => { setNotice(''); gen.mutate(); }}
              title={c.enabled ? undefined : 'Ligue a automação para gerar rascunhos'}>
              <Sparkles size={16} aria-hidden="true" />{gen.isPending ? 'Pedindo…' : 'Gerar rascunho agora'}
            </button>
          )}
        </div>
        <p className="hint" style={{ margin: 0 }}>Tudo o que a automação gera entra como rascunho em revisão. Nada é publicado sem aprovação humana da versão.</p>
        {err && <Alert tone="danger">{friendlyError(err)}</Alert>}
        {notice && !err && <Alert tone="success">{notice}</Alert>}
      </section>

      <section className="card" aria-labelledby="auto-hist">
        <div className="card-head"><h2 id="auto-hist" style={{ fontSize: 'var(--text-md)' }}>Histórico de tarefas</h2></div>
        <QueryState isPending={jobs.isPending} error={jobs.error} onRetry={() => jobs.refetch()} empty={(jobs.data ?? []).length === 0} emptyTitle="Nenhuma tarefa ainda"
          emptyText={c.enabled ? 'As tarefas agendadas e os pedidos manuais aparecem aqui.' : 'Ligue a automação para começar.'}>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Tarefas da automação">
            <table>
              <caption className="sr-only">Tarefas da automação de {LABEL[kind].plural}</caption>
              <thead><tr><th scope="col">Criada</th><th scope="col">Origem</th><th scope="col">Situação</th><th scope="col">Tentativas</th><th scope="col">Custo</th><th scope="col">Resultado</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>{(jobs.data ?? []).map((j) => {
                const [l, t] = JOB_STATUS[j.status] ?? [j.status, ''];
                const out = j.feed_post_id ? `/admin/conecta/${j.feed_post_id}` : j.campaign_id ? `/admin/marketing/${j.campaign_id}` : null;
                return (
                  <tr key={j.id}>
                    <td className="small">{fmtDateTime(j.created_at)}</td>
                    <td className="small">{j.trigger === 'manual' ? 'Pedido manual' : 'Agendada'}</td>
                    <td><span className={`badge ${t}`}>{l}</span>{j.status === 'running' && j.phase === 'pieces' && <div className="xs muted">gerando peças</div>}
                      {j.status === 'queued' && j.attempts > 0 && <div className="xs muted">nova tentativa {fmtDateTime(j.next_attempt_at)}</div>}
                      {j.cancel_requested && j.status === 'running' && <div className="xs muted">cancelamento pedido</div>}</td>
                    <td className="small">{j.attempts}/{j.max_attempts}</td>
                    <td className="small">US$ {Number(j.cost_usd).toFixed(4)}</td>
                    <td className="small">{out ? <Link to={out}>Abrir rascunho</Link> : j.error ? <span className="muted">{j.error}</span> : '—'}{out && j.error && <div className="xs muted">{j.error}</div>}</td>
                    <td>{canGenerate && (j.status === 'queued' || (j.status === 'running' && !j.cancel_requested)) &&
                        <button className="btn btn-ghost btn-sm" disabled={cancel.isPending} onClick={() => { setNotice(''); cancel.mutate(j.id); }}><X size={14} aria-hidden="true" />Cancelar</button>}
                      {canGenerate && j.status === 'failed' && c.enabled &&
                        <button className="btn btn-ghost btn-sm" disabled={retry.isPending} onClick={() => { setNotice(''); retry.mutate(j.id); }}><RotateCcw size={14} aria-hidden="true" />Repetir</button>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </QueryState>
      </section>

      {/* A chave remonta o formulário com os dados novos; o aviso de salvo fica aqui para não sumir na remontagem. */}
      <ConfigForm key={c.updated_at} initial={c} readOnly={!canConfigure} saved={savedAt === c.updated_at} onEdit={() => setSavedAt(null)}
        onSaved={async (at) => { setSavedAt(at); await qc.invalidateQueries({ queryKey: ['editorial-config', kind] }); await refresh(); }} />
    </div>
  );
}

function ConfigForm({ initial, readOnly, saved, onEdit, onSaved }: { initial: Config; readOnly: boolean; saved: boolean; onEdit: () => void; onSaved: (updatedAt: string) => Promise<void> }) {
  const kind = initial.kind;
  const [s, setS] = useState({ ...initial, themesText: initial.themes.join('\n'), aud: toValue(initial.audience), run: initial.run_time.slice(0, 5) });
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => { onEdit(); setS((p) => ({ ...p, [k]: v })); };
  const templates = useQuery({
    queryKey: ['templates-published'], enabled: kind === 'marketing_campaign',
    queryFn: async () => (await supabase.from('templates').select('id,title').eq('status', 'published').order('title')).data ?? [],
  });
  const save = useMutation({
    mutationFn: async () => {
      const themes = s.themesText.split('\n').map((t) => t.trim()).filter(Boolean);
      const { data, error } = await supabase.from('editorial_configs').update({
        enabled: s.enabled, weekdays: [...s.weekdays].sort(), run_time: s.run, weekly_limit: Number(s.weekly_limit), themes,
        tone: s.tone?.trim() || null, instructions: s.instructions?.trim() || null, audience: fromValue(s.aud),
        campaign_audience_type: kind === 'marketing_campaign' ? s.campaign_audience_type : null,
        template_ids: kind === 'marketing_campaign' ? s.template_ids : [], monthly_budget_usd: Number(s.monthly_budget_usd),
      }).eq('kind', kind).select('updated_at').single();
      if (error) throw error;
      return data.updated_at;
    },
    onSuccess: async (at) => { await onSaved(at); },
  });
  return (
    <form className="card card-pad stack" aria-labelledby="auto-cfg" onSubmit={(e) => { e.preventDefault(); if (!readOnly) save.mutate(); }}>
      <h2 id="auto-cfg" style={{ fontSize: 'var(--text-md)' }}>Configuração</h2>
      {readOnly && <Alert tone="info">Somente leitura: alterar a automação exige a permissão de configuração editorial.</Alert>}
      {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
      {saved && <Alert tone="success">Configuração salva.</Alert>}
      <fieldset disabled={readOnly} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <label className="toggle"><input type="checkbox" checked={s.enabled} onChange={(e) => set('enabled', e.target.checked)} />Automação ligada</label>
        <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Dias da semana</legend>
          <div className="chips">
            {DAYS.map((d, i) => (
              <label key={d} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={s.weekdays.includes(i)} onChange={(e) => set('weekdays', e.target.checked ? [...s.weekdays, i] : s.weekdays.filter((x) => x !== i))} />
                <span aria-hidden="true">{d}</span><span className="sr-only">{DAY_NAMES[i]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="form-grid">
          <div className="field"><label htmlFor="ed-time">Horário (Brasília)</label><input id="ed-time" type="time" className="input" value={s.run} onChange={(e) => set('run', e.target.value)} /></div>
          <div className="field"><label htmlFor="ed-limit">Limite por semana</label><input id="ed-limit" type="number" className="input" min={1} max={21} value={String(s.weekly_limit)} onChange={(e) => set('weekly_limit', e.target.value as never)} aria-describedby="ed-limit-h" />
            <span id="ed-limit-h" className="hint">Conta as tarefas agendadas e os pedidos manuais da semana.</span></div>
          <div className="field"><label htmlFor="ed-budget">Orçamento mensal (US$)</label><input id="ed-budget" type="number" className="input" min={0} step={0.01} value={String(s.monthly_budget_usd)} onChange={(e) => set('monthly_budget_usd', e.target.value as never)} aria-describedby="ed-budget-h" />
            <span id="ed-budget-h" className="hint">Usa os preços do modelo de texto configurados no Boi IA. Ao atingir, a geração é recusada antes de chamar o provedor.</span></div>
          {kind === 'marketing_campaign' && (
            <div className="field"><label htmlFor="ed-pub">Público das campanhas</label>
              <select id="ed-pub" className="select" value={s.campaign_audience_type ?? 'B2C'} onChange={(e) => set('campaign_audience_type', e.target.value)}>
                <option value="B2C">B2C (consumidor)</option><option value="B2B">B2B (estabelecimentos)</option><option value="institucional">Institucional / franquia</option>
              </select></div>
          )}
        </div>
        <div className="field"><label htmlFor="ed-themes">Temas permitidos (um por linha)</label><textarea id="ed-themes" className="textarea" rows={4} value={s.themesText} onChange={(e) => set('themesText', e.target.value)} aria-describedby="ed-themes-h" />
          <span id="ed-themes-h" className="hint">Até 12 temas. O conteúdo gerado fora desses temas é recusado pela validação.</span></div>
        <div className="field"><label htmlFor="ed-tone">Tom</label><input id="ed-tone" className="input" maxLength={300} placeholder="Ex.: próximo, objetivo e otimista" value={s.tone ?? ''} onChange={(e) => set('tone', e.target.value)} /></div>
        <div className="field"><label htmlFor="ed-instr">Instruções</label><textarea id="ed-instr" className="textarea" maxLength={2000} value={s.instructions ?? ''} onChange={(e) => set('instructions', e.target.value)} aria-describedby="ed-instr-h" />
          <span id="ed-instr-h" className="hint">Orientações da franqueadora. A automação nunca inventa preço, promoção, cupom, disponibilidade, alegação nutricional ou parceiro.</span></div>
        {kind === 'marketing_campaign' && (
          <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Templates oficiais para as peças (até 4)</legend>
            {(templates.data ?? []).length === 0 ? <span className="small muted">Nenhum template publicado. Sem template, a campanha é gerada só com os textos e as peças são enviadas manualmente.</span>
              : (templates.data ?? []).map((t) => (
                <label key={t.id} className="toggle"><input type="checkbox" checked={s.template_ids.includes(t.id)} disabled={!s.template_ids.includes(t.id) && s.template_ids.length >= 4}
                  onChange={(e) => set('template_ids', e.target.checked ? [...s.template_ids, t.id] : s.template_ids.filter((x) => x !== t.id))} />{t.title}</label>
              ))}
            <span className="hint">O texto gerado entra só nos campos editáveis do template; logotipo e Brand Kit vêm da composição oficial.</span>
          </fieldset>
        )}
        <AudienceEditor value={s.aud} onChange={(v) => set('aud', v)} disabled={readOnly} />
        {!readOnly && <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={save.isPending || s.weekdays.length === 0}>Salvar configuração</button>}
      </fieldset>
      <p className="hint" style={{ margin: 0 }}>Última alteração: {fmtDateTime(initial.updated_at)}.</p>
    </form>
  );
}
