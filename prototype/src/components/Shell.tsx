import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, BookOpen, Bot, Building2, ChevronsLeft, ChevronsRight, ClipboardCheck, FileText, Home, LayoutDashboard,
  LifeBuoy, Lightbulb, LogOut, Map, Megaphone, Menu, Palette, Rss, ScrollText, Search, Settings,
  Shield, Sparkles, Users, Wand2, X, BarChart3, Route, SwatchBook,
} from 'lucide-react';
import logoBranco from '../assets/logo-branco.webp';
import icone from '../assets/icone.webp';
import { demoAdmin, demoUser, notifications } from '../data/demo';

type Item = { to: string; label: string; icon: typeof Home; badge?: string; end?: boolean };
type Section = { title?: string; items: Item[] };

const portalNav: Section[] = [
  { items: [
    { to: '/portal', label: 'Início', icon: Home, end: true },
    { to: '/portal/jornada', label: 'Minha jornada', icon: Route },
  ] },
  { title: 'Recursos', items: [
    { to: '/portal/oportunidades', label: 'Oportunidades', icon: Map },
    { to: '/portal/documentos', label: 'Documentos', icon: FileText, badge: '1' },
    { to: '/portal/marketing', label: 'Marketing', icon: Megaphone },
    { to: '/portal/studio', label: 'Marketing Studio', icon: Wand2 },
    { to: '/portal/ensina', label: 'Boi Ensina', icon: BookOpen },
    { to: '/portal/ia', label: 'Boi IA', icon: Bot },
  ] },
  { title: 'Suporte', items: [
    { to: '/portal/atendimento', label: 'Atendimento', icon: LifeBuoy },
    { to: '/portal/sugestoes', label: 'Sugestões', icon: Lightbulb },
  ] },
];

const adminNav: Section[] = [
  { items: [{ to: '/admin', label: 'Visão geral', icon: LayoutDashboard, end: true }] },
  { title: 'Rede', items: [
    { to: '/admin/franquias', label: 'Franquias', icon: Building2 },
    { to: '/admin/territorios', label: 'Territórios', icon: Map },
    { to: '/admin/usuarios', label: 'Usuários e convites', icon: Users },
  ] },
  { title: 'Conteúdo', items: [
    { to: '/admin/home', label: 'Home e banners', icon: Home },
    { to: '/admin/conecta', label: 'Boi Conecta', icon: Rss, badge: '1' },
    { to: '/admin/documentos', label: 'Documentos', icon: FileText },
    { to: '/admin/marketing', label: 'Marketing', icon: Megaphone, badge: '1' },
    { to: '/admin/brand-kit', label: 'Brand Kit', icon: Palette },
    { to: '/admin/studio/aprovacoes', label: 'Aprovações Studio', icon: ClipboardCheck, badge: '1' },
    { to: '/admin/ensina', label: 'Boi Ensina', icon: BookOpen },
    { to: '/admin/onboarding', label: 'Onboarding', icon: Route },
  ] },
  { title: 'Relacionamento', items: [
    { to: '/admin/atendimento', label: 'Atendimento', icon: LifeBuoy },
    { to: '/admin/sugestoes', label: 'Sugestões', icon: Lightbulb },
    { to: '/admin/notificacoes', label: 'Notificações', icon: Bell },
  ] },
  { title: 'Plataforma', items: [
    { to: '/admin/ia', label: 'Boi IA', icon: Sparkles },
    { to: '/admin/relatorios', label: 'Relatórios', icon: BarChart3 },
    { to: '/admin/configuracoes', label: 'Configurações', icon: Settings },
    { to: '/admin/auditoria', label: 'Auditoria', icon: ScrollText },
  ] },
];

export default function Shell({ area }: { area: 'portal' | 'admin' }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const menuBtn = useRef<HTMLButtonElement>(null);
  const sections = area === 'admin' ? adminNav : portalNav;
  const user = area === 'admin' ? demoAdmin : demoUser;
  const unread = notifications.filter((n) => n.unread).length;

  // Fecha drawer e popovers ao navegar (padrão recomendado: ajuste de estado durante render).
  const [lastPath, setLastPath] = useState(loc.pathname);
  if (lastPath !== loc.pathname) {
    setLastPath(loc.pathname);
    setDrawer(false); setNotifOpen(false); setProfileOpen(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setNotifOpen(false); setProfileOpen(false);
      setDrawer((d) => { if (d) menuBtn.current?.focus(); return false; });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <div className="demo-bar" role="note">Protótipo P0 · dados fictícios · sem backend · {area === 'admin' ? 'painel da franqueadora' : 'portal do franqueado'}</div>
      <div className={`shell${collapsed ? ' collapsed' : ''}${drawer ? ' drawer-open' : ''}`}>
        <aside className="sidebar" id="menu-principal" aria-label="Menu principal">
          <div className="sidebar-brand">
            <Link to={area === 'admin' ? '/admin' : '/portal'} aria-label="Boi Delivery — início">
              <img src={collapsed ? icone : logoBranco} alt="Boi Delivery" />
            </Link>
            <button className="icon-btn collapse-btn" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!collapsed} aria-controls="menu-principal">
              {collapsed ? <ChevronsRight size={18} aria-hidden="true" /> : <ChevronsLeft size={18} aria-hidden="true" />}
            </button>
            {drawer && <button className="icon-btn" onClick={() => { setDrawer(false); menuBtn.current?.focus(); }} aria-label="Fechar menu"><X size={20} aria-hidden="true" /></button>}
          </div>
          <nav aria-label={area === 'admin' ? 'Administração' : 'Portal'}>
            {sections.map((s, i) => (
              <div key={i}>
                {s.title && <div className="sidebar-section">{s.title}</div>}
                {s.items.map((it) => (
                  <NavLink key={it.to} to={it.to} end={it.end} className="nav-link" title={collapsed ? it.label : undefined}>
                    <it.icon size={18} aria-hidden="true" />
                    <span className="nav-label">{it.label}</span>
                    {it.badge && <span className="nav-badge" aria-label={`${it.badge} pendente`}>{it.badge}</span>}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="sidebar-foot">
            <NavLink to="/design-system" className="nav-link" title={collapsed ? 'Design system' : undefined}>
              <SwatchBook size={18} aria-hidden="true" /><span className="nav-label">Design system (P0)</span>
            </NavLink>
            <p className="sidebar-foot-text" style={{ padding: '8px 12px 0' }}>Identidade visual provisória — aguarda aprovação.</p>
          </div>
        </aside>
        <button className="scrim" aria-label="Fechar menu" tabIndex={-1} onClick={() => setDrawer(false)} />

        <div className="main">
          <header className="header">
            <button ref={menuBtn} className="icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Abrir menu" aria-expanded={drawer} aria-controls="menu-principal"><Menu size={22} aria-hidden="true" /></button>
            <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
              <Search size={18} aria-hidden="true" />
              <label htmlFor="busca-global" className="sr-only">Buscar no portal</label>
              <input id="busca-global" type="search" placeholder={area === 'admin' ? 'Buscar franquias, conteúdos, usuários…' : 'Buscar documentos, campanhas, cursos…'} />
            </form>
            <div className="header-right">
              <div style={{ position: 'relative' }}>
                <button className="icon-btn" aria-label={`Notificações, ${unread} não lidas`} aria-expanded={notifOpen} aria-haspopup="true" onClick={() => { setNotifOpen((o) => !o); setProfileOpen(false); }}>
                  <Bell size={20} aria-hidden="true" />
                  {unread > 0 && <span className="dot" aria-hidden="true">{unread}</span>}
                </button>
                {notifOpen && (
                  <div className="card" role="dialog" aria-label="Notificações recentes" style={{ position: 'absolute', right: 0, top: 48, width: 'min(360px, calc(100vw - 32px))', zIndex: 30, boxShadow: 'var(--shadow-2)' }}>
                    <div className="card-head"><h4>Notificações</h4><button className="btn btn-ghost btn-sm">Marcar todas como lidas</button></div>
                    <ul className="list-plain" style={{ padding: '0 20px' }}>
                      {notifications.slice(0, 4).map((n) => (
                        <li key={n.id}>
                          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, background: n.unread ? 'var(--brand-primary)' : 'transparent', flex: 'none' }} />
                          <div className="grow"><Link to={n.link}>{n.title}</Link><div className="xs muted">{n.time}{n.unread ? ' · não lida' : ''}</div></div>
                        </li>
                      ))}
                    </ul>
                    <div className="card-body"><Link to="/portal/notificacoes" className="btn btn-secondary btn-sm btn-block">Ver todas</Link></div>
                  </div>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <button className="profile" aria-expanded={profileOpen} aria-haspopup="true" onClick={() => { setProfileOpen((o) => !o); setNotifOpen(false); }}>
                  <span className="avatar" aria-hidden="true">{user.initials}</span>
                  <span className="profile-text"><span className="small" style={{ fontWeight: 600, display: 'block' }}>{user.name}</span><span className="xs muted">{user.franchise}</span></span>
                </button>
                {profileOpen && (
                  <div className="card" role="menu" style={{ position: 'absolute', right: 0, top: 48, width: 260, zIndex: 30, boxShadow: 'var(--shadow-2)', padding: 8 }}>
                    <p className="xs muted" style={{ padding: '8px 12px' }}>{user.role}</p>
                    {area === 'portal' && <Link role="menuitem" className="nav-link" style={{ color: 'var(--text-primary)' }} to="/portal/perfil"><Users size={16} aria-hidden="true" />Perfil e equipe</Link>}
                    <button role="menuitem" className="nav-link btn-block" style={{ color: 'var(--text-primary)', border: 0, background: 'transparent', cursor: 'pointer' }} onClick={() => nav(area === 'admin' ? '/portal' : '/admin')}>
                      {area === 'admin' ? <Home size={16} aria-hidden="true" /> : <Shield size={16} aria-hidden="true" />}
                      Demo: ver {area === 'admin' ? 'portal do franqueado' : 'painel da franqueadora'}
                    </button>
                    <Link role="menuitem" className="nav-link" style={{ color: 'var(--text-primary)' }} to="/login"><LogOut size={16} aria-hidden="true" />Sair</Link>
                  </div>
                )}
              </div>
            </div>
          </header>
          <main id="conteudo" className="content" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
      </div>
    </>
  );
}

