import { Link } from 'react-router-dom';
import { AlertTriangle, ClipboardCheck, Rss } from 'lucide-react';
import { approvals, statusLabel } from '../../data/demo';
import { Alert, PageHead } from '../../components/ui';

const kpis = [
  { label: 'Usuários ativos (7 dias)', value: '—', note: 'Sem dados: requer eventos reais (P1)' },
  { label: 'Leituras obrigatórias concluídas', value: '—', note: 'Sem dados: requer P2' },
  { label: 'Chamados dentro do SLA', value: '—', note: 'Sem dados: requer P2' },
  { label: 'Aprovações pendentes', value: String(approvals.filter((a) => a.status !== 'approved').length), note: 'Fila fictícia do protótipo' },
];

export default function AdminDashboard() {
  return (
    <>
      <PageHead title="Visão geral da rede" desc="Indicadores reais de uso do portal. Sem pedidos, receitas ou royalties." actions={<select className="select" aria-label="Período" style={{ width: 'auto' }}><option>Últimos 7 dias</option><option>Últimos 30 dias</option></select>} />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        <Alert tone="info" title="Indicadores sem dados.">O protótipo não inventa números: métricas aparecem como “—” até existirem eventos reais e denominadores definidos.</Alert>
        <div className="grid grid-4">
          {kpis.map((k) => <div key={k.label} className="card kpi"><span className="small muted">{k.label}</span><strong>{k.value}</strong><span className="xs muted">{k.note}</span></div>)}
        </div>
        <div className="grid grid-2">
          <section className="card" aria-labelledby="fila-titulo">
            <div className="card-head"><h2 id="fila-titulo" style={{ fontSize: 'var(--text-md)' }}><ClipboardCheck size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> Fila de aprovação</h2><Link to="/admin/studio/aprovacoes" className="small">Ver todas</Link></div>
            {approvals.map((a) => (
              <div key={a.id} className="queue-item">
                <img src={a.image} alt="" />
                <div className="stack-sm" style={{ gap: 2 }}><strong className="small">{a.title}</strong><span className="xs muted">{a.origin} · {a.version}</span></div>
                <span className={`badge ${statusLabel[a.status].tone}`}>{statusLabel[a.status].label}</span>
              </div>
            ))}
          </section>
          <section className="card" aria-labelledby="saude-titulo">
            <div className="card-head"><h2 id="saude-titulo" style={{ fontSize: 'var(--text-md)' }}>Saúde das integrações</h2></div>
            <div className="card-body table-wrap" tabIndex={0} role="region" aria-label="Status dos provedores">
              <table>
                <caption className="sr-only">Status dos provedores</caption>
                <thead><tr><th scope="col">Provedor</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {[['Autenticação e banco (Supabase)', 'Não configurado'], ['IA de texto (OpenAI)', 'Não configurado'], ['IA visual (Nano Banana 3)', 'Não configurado'], ['Mapas (Google Places)', 'Não configurado'], ['Vídeo', 'Não definido'], ['E-mail transacional', 'Não configurado']].map(([n, s]) => (
                    <tr key={n}><td>{n}</td><td><span className="badge badge-warning"><AlertTriangle size={12} aria-hidden="true" />{s}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <Link to="/admin/conecta" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}><Rss size={16} aria-hidden="true" />Gerenciar Boi Conecta</Link>
      </div>
    </>
  );
}
