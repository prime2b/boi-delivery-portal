import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDateTime } from '../../lib/format';
import { PageHead, QueryState, StateBox } from '../../components/ui';

const CATEGORIA: Record<string, string> = {
  conecta: 'Boi Conecta', documentos: 'Documentos', marketing: 'Marketing', ensina: 'Boi Ensina', atendimento: 'Atendimento',
  sugestoes: 'Sugestões', onboarding: 'Onboarding', studio: 'Studio', automacao: 'Automação editorial', conta: 'Conta', outros: 'Outros',
};

/** FR-12 / §6: canais configurados e histórico de entrega agregado por evento (sem conteúdo por pessoa). */
export default function AdminNotificacoes() {
  const auth = useAuth();
  const [days, setDays] = useState(30);
  const q = useQuery({
    queryKey: ['admin-notification-history', days],
    enabled: auth.can('audit.read'),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_notification_history', { p_days: days });
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!auth.can('audit.read')) return <StateBox kind="forbidden" title="Sem permissão" text="O histórico de notificações é restrito à gestão da rede." />;

  return (
    <>
      <PageHead title="Notificações" desc="Canais de entrega e histórico de envio por evento." />
      <section className="card card-pad stack-sm" style={{ marginBottom: 'var(--sp-5)' }} aria-labelledby="canais">
        <h2 id="canais" style={{ fontSize: 'var(--text-md)' }}>Canais</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Canais de notificação">
          <table>
            <thead><tr><th scope="col">Canal</th><th scope="col">Situação</th><th scope="col">Observação</th></tr></thead>
            <tbody>
              <tr><td>Caixa de entrada do portal</td><td><span className="badge badge-success">Ativo</span></td><td className="small">Uma notificação por evento e pessoa elegível. Cada pessoa pode desligar só as categorias informativas.</td></tr>
              <tr><td>E-mail transacional</td><td><span className="badge badge-warning">Não configurado</span></td><td className="small">Depende de provedor autorizado. Os e-mails de acesso (convite e senha) saem pelo serviço de autenticação.</td></tr>
              <tr><td>Push no navegador</td><td><span className="badge badge-warning">Não configurado</span></td><td className="small">Opcional no PRD; exige consentimento do usuário.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="stack-sm" aria-labelledby="historico">
        <div className="row-between">
          <h2 id="historico" style={{ fontSize: 'var(--text-md)' }}>Histórico de entrega</h2>
          <label className="row small">Período
            <select className="input" value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ width: 'auto' }}>
              <option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option>
            </select>
          </label>
        </div>
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Sem envios no período" emptyText="Nenhuma notificação foi gerada no período escolhido.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Histórico de entrega por evento">
            <table>
              <thead><tr><th scope="col">Data</th><th scope="col">Categoria</th><th scope="col">Evento</th><th scope="col">Entregues</th><th scope="col">Lidas</th><th scope="col">Desligadas pelo usuário</th></tr></thead>
              <tbody>
                {(q.data ?? []).map((r) => (
                  <tr key={r.event_key}>
                    <td className="small">{fmtDateTime(r.first_at)}</td>
                    <td className="small">{CATEGORIA[r.category] ?? r.category}</td>
                    <td className="small">{r.title ?? '—'}</td>
                    <td>{r.delivered}</td>
                    <td>{r.read}{r.delivered > 0 ? <span className="xs muted"> ({Math.round((r.read / r.delivered) * 100)}%)</span> : null}</td>
                    <td>{r.skipped}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </QueryState>
      </section>
    </>
  );
}
