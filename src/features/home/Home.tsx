import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bell, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDateTime } from '../../lib/format';
import { LoadingRows, StateBox } from '../../components/ui';
import { useSignedUrl } from './useSignedUrl';
import FeedList from '../conecta/FeedList';
import { PortalQuickLinks } from '../../components/QuickLinks';
import { JourneyCard, LearningCard } from './LearningCards';
import { FranchiseAvatar } from '../admin/franquias/logo';

type Banner = { id: string; title: string; subtitle: string | null; image_path: string | null; link_route: string | null; link_label: string | null };

function BannerHero({ b }: { b: Banner }) {
  const img = useSignedUrl('banners', b.image_path);
  return (
    <section className="banner-hero" aria-labelledby={`banner-${b.id}`}>
      <div className="hero-text">
        <span className="badge badge-accent" style={{ alignSelf: 'flex-start' }}>Destaque da franqueadora</span>
        <h2 id={`banner-${b.id}`}>{b.title}</h2>
        {b.subtitle && <p>{b.subtitle}</p>}
        {b.link_route && <div className="row"><Link to={b.link_route} className="btn btn-accent">{b.link_label || 'Saiba mais'}<ArrowRight size={16} aria-hidden="true" /></Link></div>}
      </div>
      {b.image_path && (img.data ? <img src={img.data} alt="" /> : <div aria-hidden="true" style={{ background: 'var(--brand-primary-hover)' }} />)}
    </section>
  );
}

export default function Home() {
  const auth = useAuth();
  const uid = auth.session?.user.id;
  const franchise = auth.active.find((m) => m.role_scope === 'franchise');

  // Imagem da própria franquia (RLS: só enxerga a linha de quem é membro). Franqueadora sem franquia mostra o monograma da marca.
  const logo = useQuery({
    queryKey: ['home-franchise-logo', franchise?.franchise_id], enabled: !!franchise?.franchise_id,
    queryFn: async () => { const { data, error } = await supabase.from('franchises').select('logo_path').eq('id', franchise!.franchise_id!).maybeSingle(); if (error) throw error; return data?.logo_path ?? null; },
  });

  // RLS devolve somente banners publicados, vigentes e da audiência do usuário.
  const banners = useQuery({
    queryKey: ['home-banners', uid],
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data, error } = await supabase.from('banners')
        .select('id,title,subtitle,image_path,link_route,link_label')
        .eq('status', 'published').lte('starts_at', now).or(`ends_at.is.null,ends_at.gt.${now}`)
        .order('position').order('starts_at', { ascending: false }).limit(5);
      if (error) throw error;
      return data as Banner[];
    },
  });

  const notifications = useQuery({
    queryKey: ['home-notifications', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('notifications').select('id,title,deep_link,created_at,read_at').order('created_at', { ascending: false }).limit(5);
      if (error) throw error;
      return data;
    },
  });

  const first = auth.profileName?.split(' ')[0];
  const [hero, ...others] = banners.data ?? [];

  return (
    <div className="stack" style={{ gap: 'var(--sp-5)' }}>
      <div className="home-id">
        <FranchiseAvatar name={franchise?.franchise_name ?? 'Boi Delivery'} logoPath={logo.data} size="lg" verified={!!franchise} />
        <div>
          <h1>Olá{first ? `, ${first}` : ''}</h1>
          <p className="muted">{franchise?.franchise_name ?? 'Franqueadora'} · {franchise?.role_name ?? auth.active[0]?.role_name}</p>
        </div>
      </div>

      {/* Sem espaço reservado durante o carregamento: a rede pode não ter banner, e o cartão de carregamento sumindo empurrava a página (CLS). */}
      {banners.isPending ? null
        : banners.error ? <div className="card"><StateBox kind="error" title="Destaques indisponíveis" text="Não foi possível carregar os destaques agora." action={<button className="btn btn-secondary" onClick={() => banners.refetch()}>Tentar novamente</button>} /></div>
        : hero ? <BannerHero b={hero} /> : null}

      <PortalQuickLinks />

      <div className="layout-main-aside">
        <div className="stack">
          {others.length > 0 && (
            <section className="card" aria-labelledby="destaques-titulo">
              <div className="card-head"><h2 id="destaques-titulo" style={{ fontSize: 'var(--text-lg)' }}>Outros destaques</h2></div>
              <ul className="list-plain" style={{ padding: '0 20px' }}>
                {others.map((b) => <li key={b.id}><span className="grow"><strong>{b.title}</strong>{b.subtitle && <span className="xs muted" style={{ display: 'block' }}>{b.subtitle}</span>}</span>{b.link_route && <Link to={b.link_route} className="small">{b.link_label || 'Abrir'}</Link>}</li>)}
              </ul>
            </section>
          )}
          <section className="card" aria-labelledby="conecta-titulo">
            <div className="card-head"><div><h2 id="conecta-titulo" style={{ fontSize: 'var(--text-lg)' }}>Boi Conecta</h2><p className="xs muted">Canal oficial da franqueadora · somente leitura</p></div><Link to="/portal/conecta" className="small">Ver todas</Link></div>
            <FeedList limit={6} compact />
          </section>
        </div>

        <aside className="stack">
          <JourneyCard />
          <LearningCard />
          <section className="card card-pad" aria-labelledby="notif-titulo">
            <div className="row-between"><h2 id="notif-titulo" style={{ fontSize: 'var(--text-md)' }}>Notificações</h2><Link to="/portal/notificacoes" className="small">Ver todas</Link></div>
            {notifications.isPending ? <LoadingRows rows={2} /> : (notifications.data ?? []).length === 0 ? <p className="small muted" style={{ marginTop: 8 }}>Tudo em dia.</p> : (
              <ul className="list-plain">
                {notifications.data!.map((n) => (
                  <li key={n.id}>
                    <Bell size={16} aria-hidden="true" style={{ color: n.read_at ? 'var(--text-muted)' : 'var(--brand-primary)', marginTop: 2, flex: 'none' }} />
                    <span className="grow">{n.deep_link ? <Link to={n.deep_link}>{n.title}</Link> : n.title}<span className="xs muted" style={{ display: 'block' }}>{fmtDateTime(n.created_at)}{n.read_at ? '' : ' · não lida'}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {franchise?.permissions.includes('team.manage') && (
            <section className="card card-pad stack-sm">
              <h2 style={{ fontSize: 'var(--text-md)' }}>Equipe da franquia</h2>
              <p className="small muted">Convide colaboradores e gerencie acessos da sua equipe local.</p>
              <Link to="/portal/equipe" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}><Users size={14} aria-hidden="true" />Gerenciar equipe</Link>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
