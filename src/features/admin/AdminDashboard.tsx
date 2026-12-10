import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { Alert, PageHead } from '../../components/ui';

type Countable = 'franchises' | 'memberships' | 'banners';
async function count(table: Countable, status: string) {
  const { count: c, error } = await supabase.from(table).select('*', { count: 'exact', head: true }).eq('status', status);
  if (error) throw error;
  return c ?? 0;
}

export default function AdminDashboard() {
  const auth = useAuth();
  // Indicadores reais (contagens do banco sob RLS). Nada é estimado ou inventado.
  const stats = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const [franchises, members, pending, banners] = await Promise.all([
        count('franchises', 'active'),
        auth.can('users.manage') ? count('memberships', 'active') : Promise.resolve(null),
        auth.can('users.manage') ? count('memberships', 'pending') : Promise.resolve(null),
        auth.can('home.manage') ? count('banners', 'published') : Promise.resolve(null),
      ]);
      return { franchises, members, pending, banners };
    },
  });
  const kpis: [string, number | null | undefined, string, string?][] = [
    ['Franquias ativas', stats.data?.franchises, 'Cadastradas no portal', '/admin/franquias'],
    ['Vínculos ativos', stats.data?.members, 'Franqueadora + franquias', '/admin/usuarios'],
    ['Convites pendentes', stats.data?.pending, 'Aguardando aceite', '/admin/usuarios'],
    ['Banners publicados', stats.data?.banners, 'Inclui fora da vigência', '/admin/home'],
  ];

  return (
    <>
      <PageHead title="Visão geral da rede" desc="Indicadores reais do portal. Sem pedidos, receitas ou royalties." />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        {stats.error && <Alert tone="danger">Não foi possível carregar os indicadores.</Alert>}
        <div className="grid grid-4">
          {kpis.map(([label, value, note, to]) => (
            <div key={label} className="card kpi">
              <span className="small muted">{label}</span>
              <strong aria-busy={stats.isPending}>{stats.isPending ? '…' : value ?? '—'}</strong>
              <span className="xs muted">{value === null ? 'Sem permissão para este indicador' : note}{to && value !== null && <> · <Link to={to}>abrir</Link></>}</span>
            </div>
          ))}
        </div>
        <section className="card" aria-labelledby="saude">
          <div className="card-head"><h2 id="saude" style={{ fontSize: 'var(--text-md)' }}>Integrações</h2></div>
          <div className="card-body table-wrap" tabIndex={0} role="region" aria-label="Status das integrações">
            <table>
              <caption className="sr-only">Status das integrações</caption>
              <thead><tr><th scope="col">Serviço</th><th scope="col">Status</th></tr></thead>
              <tbody>
                <tr><td>Autenticação, banco e storage (Supabase)</td><td><span className="badge badge-success">Conectado</span></td></tr>
                {['IA de texto (P4)', 'IA visual — Nano Banana 3 (P5)', 'Mapas (P6)', 'Vídeo (P3)', 'E-mail transacional de produção'].map((n) => (
                  <tr key={n}><td>{n}</td><td><span className="badge badge-warning"><AlertTriangle size={12} aria-hidden="true" />Não configurado</span></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
