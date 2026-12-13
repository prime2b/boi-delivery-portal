import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { Building2, Mail, ImageIcon, Users } from 'lucide-react';
import { Alert, PageHead } from '../../components/ui';
import { AdminQuickLinks } from '../../components/QuickLinks';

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
  const kpis: [string, number | null | undefined, string, string, typeof Building2][] = [
    ['Franquias ativas', stats.data?.franchises, 'Cadastradas no portal', '/admin/franquias', Building2],
    ['Vínculos ativos', stats.data?.members, 'Franqueadora + franquias', '/admin/usuarios', Users],
    ['Convites pendentes', stats.data?.pending, 'Aguardando aceite', '/admin/usuarios', Mail],
    ['Banners publicados', stats.data?.banners, 'Inclui fora da vigência', '/admin/home', ImageIcon],
  ];

  return (
    <>
      <PageHead title="Visão geral da rede" desc="Indicadores reais do portal. Sem pedidos, receitas ou royalties." />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        {stats.error && <Alert tone="danger">Não foi possível carregar os indicadores.</Alert>}
        <div className="grid grid-4">
          {kpis.map(([label, value, note, to, Icon]) => (
            <div key={label} className="card kpi">
              <span className="kpi-icon"><Icon size={22} aria-hidden="true" /></span>
              <span className="small muted">{label}</span>
              <strong aria-busy={stats.isPending}>{stats.isPending ? '…' : value ?? '—'}</strong>
              <span className="xs muted">{value === null ? 'Sem permissão para este indicador' : note}{to && value !== null && <> · <Link to={to}>abrir</Link></>}</span>
            </div>
          ))}
        </div>
        <AdminQuickLinks />
        {/* Estado real das integrações e agendamentos fica em Configurações (consulta ao servidor, sem segredos). */}
        {(auth.can('reports.view') || auth.can('settings.manage')) && <section className="card card-pad row-between" aria-labelledby="saude">
          <div><h2 id="saude" style={{ fontSize: 'var(--text-md)' }}>Integrações e relatórios</h2>
            <p className="small muted">Uso da rede, custos de IA e estado de cada integração consultados no servidor.</p></div>
          <div className="row">
            {auth.can('reports.view') && <Link className="btn btn-secondary btn-sm" to="/admin/relatorios">Ver relatórios</Link>}
            {auth.can('settings.manage') && <Link className="btn btn-secondary btn-sm" to="/admin/configuracoes">Ver integrações</Link>}
          </div>
        </section>}
      </div>
    </>
  );
}
