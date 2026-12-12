// Relatórios do painel (PRD §6): indicadores reais de uso pela RPC admin_usage_report, com período, denominadores
// explícitos e "sem dados" quando não há base. Equipe da franqueadora fica fora dos denominadores de uso.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { todaySP } from '../../lib/format';
import { PageHead, QueryState, StateBox } from '../../components/ui';

type Usage = { calls: number; failed: number; cost_usd: number };
type Report = {
  period: { from: string; to: string };
  users: { franchise_users: number; activated: number; active_in_period: number; staff_users: number; pending_invitations: number };
  required_reads: { documents: number; expected: number; done: number };
  feed: { published_in_period: number; reads_in_period: number; must_read_expected: number; must_read_done: number };
  downloads: { total: number; documents: number; campaign_assets: number; users: number };
  learning: { certificates: number; lessons_completed: number; learners: number };
  onboarding: { active: number; completed_in_period: number; evidence_pending: number };
  tickets: {
    opened: number; by_status: Record<string, number>; first_response_measured: number; first_response_on_time: number;
    resolution_measured: number; resolution_on_time: number; open_overdue_now: number; satisfaction_count: number; satisfaction_avg: number | null;
  };
  pending_now: { feed_in_review: number; campaigns_in_review: number; studio_in_review: number; suggestions_untriaged: number; documents_infected: number };
  costs: { boi_ia: Usage; studio: Usage; mapa: Usage; automacao: Usage } | null;
};

const TICKET_STATUS: Record<string, string> = { aberto: 'Aberto', em_atendimento: 'Em atendimento', aguardando_franqueado: 'Aguardando franqueado', resolvido: 'Resolvido', encerrado: 'Encerrado' };
const shift = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const pct = (num: number, den: number) => (den > 0 ? `${Math.round((num / den) * 100)}%` : 'sem dados');
const usd = (v: number) => `US$ ${Number(v).toFixed(4)}`;

function Kpi({ label, value, note, to }: { label: string; value: string | number; note: string; to?: string }) {
  return (
    <div className="card kpi">
      <span className="small muted">{label}</span>
      <strong>{value}</strong>
      <span className="xs muted">{note}{to && <> · <Link to={to}>abrir</Link></>}</span>
    </div>
  );
}

export default function AdminRelatorios() {
  const auth = useAuth();
  const today = todaySP();
  const [range, setRange] = useState({ from: shift(today, -29), to: today });
  const [draft, setDraft] = useState(range);
  const invalid = !draft.from || !draft.to || draft.to < draft.from;
  const q = useQuery({
    queryKey: ['admin-report', range.from, range.to],
    enabled: auth.can('reports.view'),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_usage_report', { p_from: range.from, p_to: range.to });
      if (error) throw error;
      return data as unknown as Report;
    },
  });
  const preset = (days: number) => { const r = { from: shift(today, -(days - 1)), to: today }; setDraft(r); setRange(r); };

  if (!auth.can('reports.view')) {
    return <><PageHead title="Relatórios" /><div className="card"><StateBox kind="forbidden" title="Sem permissão" text="Relatórios de uso exigem a permissão de consulta de relatórios." /></div></>;
  }
  const r = q.data;
  return (
    <>
      <PageHead title="Relatórios" desc="Uso real do portal pelas franquias. Sem pedidos, receitas ou royalties." />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        <form className="card card-pad" aria-label="Período" onSubmit={(e) => { e.preventDefault(); if (!invalid) setRange(draft); }}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'flex-end' }}>
            <div className="field"><label htmlFor="rp-de">De</label><input id="rp-de" type="date" className="input" max={today} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></div>
            <div className="field"><label htmlFor="rp-ate">Até</label><input id="rp-ate" type="date" className="input" max={today} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></div>
            <button className="btn btn-primary" disabled={invalid}>Aplicar</button>
            <div className="row" style={{ gap: 'var(--sp-2)' }} role="group" aria-label="Atalhos de período">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => preset(7)}>7 dias</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => preset(30)}>30 dias</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => preset(90)}>90 dias</button>
            </div>
          </div>
          {invalid && <p className="xs" role="alert" style={{ color: 'var(--danger)', marginTop: 8 }}>A data final precisa ser igual ou posterior à inicial.</p>}
          <p className="xs muted" style={{ marginTop: 8 }}>Datas no horário de Brasília. Usuários de franquia: vínculo ativo em franquia ativa. A equipe da franqueadora não entra nos percentuais de uso.</p>
        </form>

        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={false} emptyTitle="" emptyText="">
          {r && <>
            <section aria-labelledby="rp-uso" className="stack-sm">
              <h2 id="rp-uso" style={{ fontSize: 'var(--text-md)' }}>Uso e ativação</h2>
              <div className="grid grid-4">
                <Kpi label="Usuários de franquia" value={r.users.franchise_users} note={`Equipe da franqueadora: ${r.users.staff_users}`} to="/admin/usuarios" />
                <Kpi label="Ativação" value={pct(r.users.activated, r.users.franchise_users)} note={`${r.users.activated} de ${r.users.franchise_users} já entraram no portal`} />
                <Kpi label="Ativos no período" value={pct(r.users.active_in_period, r.users.franchise_users)} note={`${r.users.active_in_period} com acesso ou atividade registrada`} />
                <Kpi label="Convites pendentes" value={r.users.pending_invitations} note="Válidos, aguardando aceite" to="/admin/usuarios" />
              </div>
            </section>

            <section aria-labelledby="rp-conteudo" className="stack-sm">
              <h2 id="rp-conteudo" style={{ fontSize: 'var(--text-md)' }}>Conteúdo e leituras</h2>
              <div className="grid grid-4">
                <Kpi label="Leituras obrigatórias (documentos)" value={pct(r.required_reads.done, r.required_reads.expected)}
                  note={r.required_reads.documents ? `${r.required_reads.done} de ${r.required_reads.expected} confirmações em ${r.required_reads.documents} documento(s) vigente(s)` : 'Nenhum documento vigente exige leitura'} to="/admin/documentos" />
                <Kpi label="Leituras obrigatórias (Boi Conecta)" value={pct(r.feed.must_read_done, r.feed.must_read_expected)}
                  note={r.feed.must_read_expected ? `${r.feed.must_read_done} de ${r.feed.must_read_expected} confirmações` : 'Nenhuma publicação no ar exige leitura'} to="/admin/conecta" />
                <Kpi label="Publicações no período" value={r.feed.published_in_period} note={`${r.feed.reads_in_period} leituras de franquias no período`} />
                <Kpi label="Downloads no período" value={r.downloads.total}
                  note={`${r.downloads.documents} de documentos, ${r.downloads.campaign_assets} de peças, por ${r.downloads.users} usuário(s). Contados a partir desta versão do portal`} />
              </div>
            </section>

            <section aria-labelledby="rp-ensino" className="stack-sm">
              <h2 id="rp-ensino" style={{ fontSize: 'var(--text-md)' }}>Boi Ensina e onboarding</h2>
              <div className="grid grid-4">
                <Kpi label="Certificados emitidos" value={r.learning.certificates} note="No período" to="/admin/ensina" />
                <Kpi label="Aulas concluídas" value={r.learning.lessons_completed} note={`${r.learning.learners} pessoa(s) estudaram no período`} />
                <Kpi label="Jornadas de onboarding ativas" value={r.onboarding.active} note={`${r.onboarding.completed_in_period} concluída(s) no período`} to="/admin/onboarding" />
                <Kpi label="Evidências aguardando validação" value={r.onboarding.evidence_pending} note="Agora" to="/admin/onboarding" />
              </div>
            </section>

            <section aria-labelledby="rp-atend" className="stack-sm">
              <h2 id="rp-atend" style={{ fontSize: 'var(--text-md)' }}>Atendimento</h2>
              <div className="grid grid-4">
                <Kpi label="Chamados abertos no período" value={r.tickets.opened}
                  note={Object.entries(r.tickets.by_status).map(([k, n]) => `${TICKET_STATUS[k] ?? k}: ${n}`).join(' · ') || 'Nenhum chamado no período'} to="/admin/atendimento" />
                <Kpi label="Primeira resposta no prazo" value={pct(r.tickets.first_response_on_time, r.tickets.first_response_measured)} note={`${r.tickets.first_response_on_time} de ${r.tickets.first_response_measured} respondidos`} />
                <Kpi label="Resolução no prazo" value={pct(r.tickets.resolution_on_time, r.tickets.resolution_measured)} note={`${r.tickets.resolution_on_time} de ${r.tickets.resolution_measured} resolvidos · ${r.tickets.open_overdue_now} em aberto atrasado(s) agora`} />
                <Kpi label="Satisfação" value={r.tickets.satisfaction_avg != null ? `${String(r.tickets.satisfaction_avg).replace('.', ',')} / 5` : 'sem dados'} note={`${r.tickets.satisfaction_count} avaliação(ões) no período`} />
              </div>
            </section>

            <section aria-labelledby="rp-pend" className="stack-sm">
              <h2 id="rp-pend" style={{ fontSize: 'var(--text-md)' }}>Pendências agora</h2>
              <div className="grid grid-4">
                <Kpi label="Boi Conecta em revisão" value={r.pending_now.feed_in_review} note="Aguardando aprovação humana" to="/admin/conecta" />
                <Kpi label="Campanhas geradas em revisão" value={r.pending_now.campaigns_in_review} note="Automação editorial" to="/admin/marketing" />
                <Kpi label="Criações do Studio em revisão" value={r.pending_now.studio_in_review} note="Aguardando aprovação" to="/admin/studio/aprovacoes" />
                <Kpi label="Sugestões sem triagem" value={r.pending_now.suggestions_untriaged} note={r.pending_now.documents_infected ? `${r.pending_now.documents_infected} arquivo(s) bloqueado(s) pelo antivírus` : 'Recebidas, sem análise'} to="/admin/sugestoes" />
              </div>
            </section>

            {r.costs && (
              <section className="card" aria-labelledby="rp-custos">
                <div className="card-head"><h2 id="rp-custos" style={{ fontSize: 'var(--text-md)' }}>Custos e falhas de IA e mapa no período</h2></div>
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Custos por módulo">
                  <table>
                    <thead><tr><th scope="col">Módulo</th><th scope="col">Chamadas</th><th scope="col">Falhas</th><th scope="col">Custo registrado</th></tr></thead>
                    <tbody>
                      {([['Boi IA', r.costs.boi_ia, '/admin/ia'], ['Marketing Studio (imagens)', r.costs.studio, '/admin/studio/ia'], ['Mapa de oportunidades', r.costs.mapa, '/admin/mapa'], ['Automação editorial', r.costs.automacao, '/admin/conecta']] as [string, Usage, string][])
                        .map(([n, u, to]) => (
                          <tr key={n}><td><Link to={to}>{n}</Link></td><td>{u.calls}</td><td>{u.failed ? <span className="badge badge-danger">{u.failed}</span> : 0}</td><td>{usd(u.cost_usd)}</td></tr>
                        ))}
                      <tr><th scope="row">Total</th><td>{Object.values(r.costs).reduce((s, u) => s + u.calls, 0)}</td><td>{Object.values(r.costs).reduce((s, u) => s + u.failed, 0)}</td>
                        <td><strong>{usd(Object.values(r.costs).reduce((s, u) => s + Number(u.cost_usd), 0))}</strong></td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="xs muted card-pad" style={{ paddingTop: 0 }}>Custo calculado com os preços configurados em cada módulo; confira a fatura de cada provedor.</p>
              </section>
            )}
          </>}
        </QueryState>
      </div>
    </>
  );
}
