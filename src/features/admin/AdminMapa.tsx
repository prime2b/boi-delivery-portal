// P6 · Painel do mapa de oportunidades: liga/desliga, preços, orçamento, limite diário, sobreposição de territórios,
// categorias de busca e uso. A chave do provedor fica nos segredos das Edge Functions e nunca aparece aqui.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { friendlyError } from '../../lib/errors';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { Alert, LoadingRows, PageHead, Progress, QueryState, StateBox } from '../../components/ui';

const usd = (n: number) => `US$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
type Tab = 'config' | 'categorias' | 'uso';

export default function AdminMapa() {
  const [tab, setTab] = useState<Tab>('config');
  return (
    <>
      <PageHead title="Mapa de oportunidades" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Mapa' }]}
        desc="Configuração do provedor de lugares, limites de custo, categorias de busca e uso. As áreas ficam em Territórios." />
      <div className="tabs" role="tablist" aria-label="Seções do mapa">
        {([['config', 'Configuração'], ['categorias', 'Categorias'], ['uso', 'Uso e custos']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'config' && <Config />}
        {tab === 'categorias' && <Categories />}
        {tab === 'uso' && <Usage />}
      </div>
    </>
  );
}

type Settings = { enabled: boolean; search_price_usd: number; details_price_usd: number; monthly_budget_usd: number; daily_budget_usd: number | string | null; user_daily_requests: number;
  overlap_mode: 'independent' | 'flag_shared'; updated_at: string };

function Config() {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const q = useQuery({ queryKey: ['map-settings'], queryFn: async () => { const { data, error } = await supabase.from('map_settings').select('*').single(); if (error) throw error; return data as unknown as Settings; } });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (q.error || !q.data) return <div className="card"><StateBox kind="error" title="Não foi possível carregar" text="Verifique se sua sessão tem verificação em duas etapas ativa." action={<button className="btn btn-secondary" onClick={() => q.refetch()}>Tentar novamente</button>} /></div>;
  return <ConfigForm key={q.data.updated_at} initial={q.data} saved={saved} onChange={() => setSaved(false)} onSaved={() => { setSaved(true); void qc.invalidateQueries({ queryKey: ['map-settings'] }); void qc.invalidateQueries({ queryKey: ['map-status'] }); }} />;
}

function ConfigForm({ initial, saved, onChange, onSaved }: { initial: Settings; saved: boolean; onChange: () => void; onSaved: () => void }) {
  const [s, setS] = useState(initial);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { onChange(); setS((p) => ({ ...p, [k]: v })); };
  const noPrices = Number(s.search_price_usd) <= 0 || Number(s.details_price_usd) <= 0;
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('map_settings').update({ enabled: s.enabled, search_price_usd: Number(s.search_price_usd), details_price_usd: Number(s.details_price_usd),
        monthly_budget_usd: Number(s.monthly_budget_usd),
        daily_budget_usd: s.daily_budget_usd === null || String(s.daily_budget_usd).trim() === '' ? null : Number(s.daily_budget_usd), user_daily_requests: Number(s.user_daily_requests), overlap_mode: s.overlap_mode }).eq('id', true);
      if (error) throw error;
    },
    onSuccess: onSaved,
  });
  const num = (k: 'search_price_usd' | 'details_price_usd' | 'monthly_budget_usd' | 'daily_budget_usd' | 'user_daily_requests', label: string, props: { min: number; max?: number; step?: number }, hint?: string) => (
    <div className="field">
      <label htmlFor={`mp-${k}`}>{label}</label>
      <input id={`mp-${k}`} type="number" className="input" {...props} value={s[k] === null ? '' : String(s[k])} onChange={(e) => set(k, e.target.value as never)} aria-describedby={hint ? `mp-${k}-h` : undefined} />
      {hint && <span id={`mp-${k}-h`} className="hint">{hint}</span>}
    </div>
  );
  return (
    <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); if (!(s.enabled && noPrices)) save.mutate(); }}>
      {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
      {saved && <Alert tone="success">Configuração salva.</Alert>}
      <label className="toggle"><input type="checkbox" checked={s.enabled} onChange={(e) => set('enabled', e.target.checked)} />Mapa de oportunidades ligado para a rede</label>
      {s.enabled && noPrices && <Alert tone="warning" title="Informe os preços antes de ligar.">Sem preço por consulta, o orçamento mensal não consegue limitar o gasto.</Alert>}
      <p className="hint" style={{ marginTop: -8 }}>A chave do provedor fica nos segredos das Edge Functions (GOOGLE_MAPS_API_KEY) e nunca aparece aqui. Última alteração: {fmtDateTime(initial.updated_at)}.</p>

      <h2 style={{ fontSize: 'var(--text-md)' }}>Custos e limites</h2>
      <div className="form-grid">
        {num('search_price_usd', 'Preço por busca (US$)', { min: 0, step: 0.0001 }, 'Text Search Enterprise: US$ 35 por 1.000 = 0,035. Confira a tabela oficial do Google.')}
        {num('details_price_usd', 'Preço por ficha (US$)', { min: 0, step: 0.0001 }, 'Place Details Enterprise: US$ 20 por 1.000 = 0,02.')}
        {num('monthly_budget_usd', 'Orçamento mensal (US$)', { min: 0, step: 0.01 }, 'Ao atingir, novas consultas são recusadas até o mês seguinte. Conta o preço cheio, sem descontar a cota gratuita.')}
        {num('daily_budget_usd', 'Orçamento diário da rede (US$)', { min: 0, step: 0.01 }, 'Teto de gasto por dia (horário de Brasília). Deixe em branco para não ter teto diário.')}
        {num('user_daily_requests', 'Consultas por usuário por dia', { min: 1, max: 2000 })}
      </div>

      <h2 style={{ fontSize: 'var(--text-md)' }}>Territórios compartilhados</h2>
      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="sr-only">Regra de sobreposição</legend>
        <label className="row" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'flex-start' }}><input type="radio" name="mp-overlap" checked={s.overlap_mode === 'independent'} onChange={() => set('overlap_mode', 'independent')} />
          <span className="small"><strong>Independente</strong> — cada franquia prospecta sem ver o planejamento das outras.</span></label>
        <label className="row" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'flex-start' }}><input type="radio" name="mp-overlap" checked={s.overlap_mode === 'flag_shared'} onChange={() => set('overlap_mode', 'flag_shared')} />
          <span className="small"><strong>Avisar</strong> — no território compartilhado, a busca indica que o lugar já está em lista de visitas de outra franquia (sem dizer qual).</span></label>
      </fieldset>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" disabled={save.isPending || (s.enabled && noPrices)}>Salvar configuração</button>
      </div>
    </form>
  );
}

function Categories() {
  const qc = useQueryClient();
  const [f, setF] = useState({ label: '', query: '' });
  const q = useQuery({ queryKey: ['map-categories-admin'], queryFn: async () => { const { data, error } = await supabase.from('map_categories').select('id,label,query,position,active').order('position'); if (error) throw error; return data; } });
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['map-categories-admin'] }); await qc.invalidateQueries({ queryKey: ['map-categories'] }); };
  const add = useMutation({
    mutationFn: async () => { const pos = Math.max(0, ...(q.data ?? []).map((c) => c.position)) + 10; const { error } = await supabase.from('map_categories').insert({ label: f.label.trim(), query: f.query.trim(), position: pos }); if (error) throw error; },
    onSuccess: async () => { setF({ label: '', query: '' }); await inv(); },
  });
  const toggle = useMutation({ mutationFn: async (c: { id: string; active: boolean }) => { const { error } = await supabase.from('map_categories').update({ active: c.active }).eq('id', c.id); if (error) throw error; }, onSuccess: inv });
  const err = add.error ?? toggle.error;
  return (
    <div className="stack">
      <form className="card card-pad row" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (f.label.trim().length >= 2 && f.query.trim().length >= 2) add.mutate(); }}>
        <div className="field" style={{ flex: '1 1 200px', margin: 0 }}><label htmlFor="mc-label">Nome exibido</label><input id="mc-label" className="input" maxLength={60} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></div>
        <div className="field" style={{ flex: '1 1 200px', margin: 0 }}><label htmlFor="mc-query">Texto enviado à busca</label><input id="mc-query" className="input" maxLength={80} value={f.query} placeholder="Ex.: empório de carnes" onChange={(e) => setF({ ...f, query: e.target.value })} /></div>
        <button className="btn btn-primary" disabled={f.label.trim().length < 2 || f.query.trim().length < 2 || add.isPending}>Adicionar categoria</button>
      </form>
      {err && <Alert tone="danger">{friendlyError(err)}</Alert>}
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhuma categoria" emptyText="Cadastre as categorias de estabelecimentos que as franquias podem buscar.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Categorias de busca">
            <table>
              <caption className="sr-only">Categorias de busca</caption>
              <thead><tr><th scope="col">Categoria</th><th scope="col">Texto da busca</th><th scope="col">Situação</th></tr></thead>
              <tbody>{(q.data ?? []).map((c) => (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600 }}>{c.label}</td><td className="small">{c.query}</td>
                  <td><button className="btn btn-secondary btn-sm" aria-pressed={c.active} disabled={toggle.isPending} onClick={() => toggle.mutate({ id: c.id, active: !c.active })}>{c.active ? 'Ativa · desativar' : 'Inativa · ativar'}</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
    </div>
  );
}

function Usage() {
  const [days, setDays] = useState(30);
  const usage = useQuery({ queryKey: ['map-usage', days], queryFn: async () => { const { data, error } = await supabase.rpc('map_usage_summary', { p_days: days }); if (error) throw error; return data; } });
  const month = useQuery({
    queryKey: ['map-month'],
    queryFn: async () => {
      const [m, s] = await Promise.all([supabase.rpc('map_month_spend'), supabase.from('map_settings').select('monthly_budget_usd').single()]);
      if (m.error) throw m.error; if (s.error) throw s.error;
      return { spent: Number(m.data), budget: Number(s.data.monthly_budget_usd) };
    },
  });
  const rows = usage.data ?? [];
  const t = rows.reduce((a, r) => ({ s: a.s + r.searches, d: a.d + r.details, f: a.f + r.failed, c: a.c + Number(r.cost_usd) }), { s: 0, d: 0, f: 0, c: 0 });
  const pct = month.data && month.data.budget > 0 ? Math.min(100, Math.round((month.data.spent / month.data.budget) * 100)) : 0;
  return (
    <div className="stack">
      <section className="card card-pad stack-sm" aria-labelledby="mo-t">
        <h2 id="mo-t" style={{ fontSize: 'var(--text-md)' }}>Orçamento do mês</h2>
        {month.data ? <>
          <p className="small">{usd(month.data.spent)} de {usd(month.data.budget)} ({pct}%)</p>
          <Progress value={pct} label="Consumo do orçamento mensal do mapa" />
          <p className="hint">Estimativa interna pelo preço configurado (sem descontar a cota gratuita). A fatura oficial está no console do Google Cloud. O carregamento do mapa no navegador é cobrado à parte pelo Google.</p>
        </> : <p className="small muted">{month.error ? 'Não foi possível calcular.' : 'Calculando…'}</p>}
      </section>
      <section className="card card-pad stack-sm" aria-labelledby="mu-t">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id="mu-t" style={{ fontSize: 'var(--text-md)' }}>Consultas por dia</h2>
          <div className="field" style={{ margin: 0 }}><label htmlFor="mu-days" className="sr-only">Período</label>
            <select id="mu-days" className="select" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option></select></div>
        </div>
        <p className="small">{t.s} buscas · {t.d} fichas · {t.f} falhas · {usd(t.c)}</p>
        <QueryState isPending={usage.isPending} error={usage.error} onRetry={() => usage.refetch()} empty={rows.length === 0} emptyTitle="Sem consultas no período" emptyText="As consultas aparecem aqui assim que as franquias usarem o mapa.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Consultas por dia">
            <table>
              <caption className="sr-only">Consultas ao mapa por dia</caption>
              <thead><tr><th scope="col">Dia</th><th scope="col">Buscas</th><th scope="col">Fichas</th><th scope="col">Falhas</th><th scope="col">Custo estimado</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.day}><td>{fmtDate(r.day)}</td><td>{r.searches}</td><td>{r.details}</td><td>{r.failed}</td><td>{usd(Number(r.cost_usd))}</td></tr>)}</tbody>
            </table>
          </div>
        </QueryState>
      </section>
      <p className="xs muted">Áreas de busca (centro e raio) são definidas em <Link to="/admin/territorios">Territórios</Link>.</p>
    </div>
  );
}
