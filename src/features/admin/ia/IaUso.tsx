import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../../lib/supabase';
import { fmtDate, todaySP } from '../../../lib/format';
import { Progress, QueryState } from '../../../components/ui';

const usd = (n: number) => `US$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const int = (n: number) => n.toLocaleString('pt-BR');

export default function IaUso() {
  const [days, setDays] = useState(30);
  const usage = useQuery({
    queryKey: ['ai-usage', days],
    queryFn: async () => { const { data, error } = await supabase.rpc('ai_usage_summary', { p_days: days }); if (error) throw error; return data; },
  });
  const month = useQuery({
    queryKey: ['ai-usage-month'],
    queryFn: async () => {
      const [u, s] = await Promise.all([supabase.rpc('ai_usage_summary', { p_days: 31 }), supabase.from('ai_settings').select('monthly_budget_usd').single()]);
      if (u.error) throw u.error; if (s.error) throw s.error;
      const prefix = todaySP().slice(0, 7);
      return { spent: u.data.filter((r) => r.day.startsWith(prefix)).reduce((n, r) => n + Number(r.cost_usd), 0), budget: Number(s.data.monthly_budget_usd) };
    },
  });
  const fb = useQuery({
    queryKey: ['ai-feedback'],
    queryFn: async () => { const { data, error } = await supabase.rpc('ai_feedback_summary'); if (error) throw error; return data[0] ?? { positive: 0, negative: 0, total_answers: 0 }; },
  });
  const rows = usage.data ?? [];
  const t = rows.reduce((a, r) => ({ q: a.q + r.questions, ns: a.ns + r.no_source, f: a.f + r.failed, cost: a.cost + Number(r.cost_usd) }), { q: 0, ns: 0, f: 0, cost: 0 });
  const pct = month.data && month.data.budget > 0 ? Math.round((month.data.spent / month.data.budget) * 100) : 0;
  return (
    <div className="stack">
      <section className="card card-pad stack-sm" aria-labelledby="orc-t">
        <h2 id="orc-t" style={{ fontSize: 'var(--text-md)' }}>Orçamento do mês</h2>
        {month.data ? <>
          <p className="small">{usd(month.data.spent)} de {usd(month.data.budget)} ({pct}%)</p>
          <Progress value={pct} label="Consumo do orçamento mensal" />
          <p className="hint">Custo estimado a partir dos tokens informados pelo provedor e dos preços configurados. Confira a fatura oficial do provedor.</p>
        </> : <p className="small muted">{month.error ? 'Não foi possível calcular.' : 'Calculando…'}</p>}
      </section>
      <div className="row-between">
        <h2 style={{ fontSize: 'var(--text-md)' }}>Uso por dia</h2>
        <div className="chips" role="group" aria-label="Período">
          {[7, 30, 90].map((d) => <button key={d} type="button" className="chip" aria-pressed={days === d} onClick={() => setDays(d)}>{d} dias</button>)}
        </div>
      </div>
      <div className="grid grid-4">
        <div className="card kpi"><span className="xs muted">Perguntas</span><strong>{int(t.q)}</strong></div>
        <div className="card kpi"><span className="xs muted">Sem fonte</span><strong>{int(t.ns)}</strong></div>
        <div className="card kpi"><span className="xs muted">Falhas</span><strong>{int(t.f)}</strong></div>
        <div className="card kpi"><span className="xs muted">Custo estimado</span><strong>{usd(t.cost)}</strong></div>
      </div>
      <div className="card">
        <QueryState isPending={usage.isPending} error={usage.error} onRetry={() => usage.refetch()} empty={rows.length === 0} emptyTitle="Sem uso no período" emptyText="Nenhuma pergunta ou indexação registrada.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Uso por dia">
            <table>
              <caption className="sr-only">Uso do Boi IA por dia</caption>
              <thead><tr><th scope="col">Dia</th><th scope="col">Perguntas</th><th scope="col">Sem fonte</th><th scope="col">Falhas</th><th scope="col">Tokens (entrada / saída)</th><th scope="col">Custo</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.day}><td>{fmtDate(r.day)}</td><td>{int(r.questions)}</td><td>{int(r.no_source)}</td><td>{int(r.failed)}</td>
                  <td>{int(Number(r.input_tokens))} / {int(Number(r.output_tokens))}</td><td>{usd(Number(r.cost_usd))}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <section className="card card-pad stack-sm" aria-labelledby="fb-t">
        <h2 id="fb-t" style={{ fontSize: 'var(--text-md)' }}>Avaliação das respostas</h2>
        {fb.data ? <p className="small">{int(fb.data.positive)} úteis · {int(fb.data.negative)} não ajudaram · {int(fb.data.total_answers)} respostas no total. O conteúdo das conversas é privado e não aparece aqui.</p>
          : <p className="small muted">{fb.error ? 'Não foi possível carregar.' : 'Carregando…'}</p>}
      </section>
    </div>
  );
}
