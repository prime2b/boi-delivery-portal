import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3, Bell, BookOpen, Bot, Building2, ChevronsLeft, ChevronsRight, FileText, Handshake, Home, Layers,
  LayoutDashboard, LayoutGrid, LifeBuoy, Lightbulb, LogOut, Map, MapPinned, Megaphone, Menu as MenuIcon, Palette, Route, Rss, ScrollText,
  Settings, Settings2, Shield, Sparkles, Store, UserCircle, Users, Wand2, X, Images, PenLine, Gem,
} from 'lucide-react';
import logoBranco from '../assets/logo-branco.webp';
import icone from '../assets/icone.webp';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { initials } from '../lib/format';
import { useMedia } from '../lib/useMedia';
import GlobalSearch from './GlobalSearch';
import SideNav, { type NavSection } from './SideNav';
import { LoadingRows } from './ui';

type Item = NavSection['items'][number] & { show?: boolean };
type Section = Omit<NavSection, 'items'> & { items: Item[] };

export default function Shell({ area }: { area: 'portal' | 'admin' }) {
  const auth = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const desktop = useMedia('(min-width: 1024px)');
  const rail = collapsed && desktop; // menu só de ícones existe apenas no desktop; no celular o menu é sempre completo
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const menuBtn = useRef<HTMLButtonElement>(null);
  const uid = auth.session?.user.id;

  const [lastPath, setLastPath] = useState(loc.pathname);
  if (lastPath !== loc.pathname) { setLastPath(loc.pathname); setDrawer(false); }

  // Ao trocar de página, se o foco ficou perdido (elemento removido), leva o leitor de tela e o teclado ao conteúdo.
  // Na primeira montagem (ex.: logo após o login), o foco volta ao início da página: o próximo Tab é "Pular para o conteúdo".
  const firstPath = useRef(true);
  const topRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = document.activeElement;
    const lost = !el || el === document.body;
    if (firstPath.current) { firstPath.current = false; if (lost) topRef.current?.focus({ preventScroll: true }); return; }
    if (lost) document.getElementById('conteudo')?.focus({ preventScroll: true });
  }, [loc.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer((d) => { if (d) menuBtn.current?.focus(); return false; }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const unread = useQuery({
    queryKey: ['notifications-unread', uid],
    enabled: !!uid,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const canMap = auth.active.some((m) => m.permissions.includes('map.use'));
  const canTeam = auth.active.some((m) => m.role_scope === 'franchise' && m.permissions.includes('team.manage'));
  const portalNav: Section[] = [
    { items: [
      { to: '/portal', label: 'Início', icon: Home, end: true },
      { to: '/portal/conecta', label: 'Boi Conecta', icon: Rss },
      { to: '/portal/jornada', label: 'Minha jornada', icon: Route },
    ] },
    { title: 'Recursos', icon: LayoutGrid, collapsible: true, defaultOpen: true, items: [
      { to: '/portal/oportunidades', label: 'Oportunidades', icon: Map, show: canMap },
      { to: '/portal/documentos', label: 'Documentos', icon: FileText },
      { to: '/portal/ensina', label: 'Boi Ensina', icon: BookOpen },
      { to: '/portal/ia', label: 'Boi IA', icon: Bot },
    ] },
    { title: 'Marketing', icon: Megaphone, collapsible: true, items: [
      { to: '/portal/marketing', label: 'Campanhas', icon: Megaphone },
      { to: '/portal/brand-kit', label: 'Brand Kit', icon: Gem },
      { to: '/portal/galeria', label: 'Galeria de criativos', icon: Images },
      { to: '/portal/solicitacoes', label: 'Solicitar material', icon: PenLine },
      { to: '/portal/studio', label: 'Marketing Studio', icon: Wand2, disabled: true },
    ] },
    { title: 'Minha franquia', icon: Store, collapsible: true, items: [
      { to: '/portal/equipe', label: 'Equipe', icon: Users, show: canTeam },
      { to: '/portal/atendimento', label: 'Atendimento', icon: LifeBuoy },
      { to: '/portal/sugestoes', label: 'Sugestões', icon: Lightbulb },
    ] },
  ];
  const adminNav: Section[] = [
    { items: [{ to: '/admin', label: 'Visão geral', icon: LayoutDashboard, end: true }] },
    { title: 'Rede', icon: Building2, collapsible: true, items: [
      { to: '/admin/franquias', label: 'Franquias', icon: Building2, show: auth.can('network.manage') },
      { to: '/admin/territorios', label: 'Territórios', icon: Map, show: auth.can('territories.manage') },
      { to: '/admin/mapa', label: 'Mapa de oportunidades', icon: MapPinned, show: auth.can('settings.manage') },
      { to: '/admin/usuarios', label: 'Usuários e convites', icon: Users, show: auth.can('users.manage') },
    ] },
    { title: 'Conteúdo', icon: Layers, collapsible: true, items: [
      { to: '/admin/home', label: 'Home e banners', icon: Home, show: auth.can('home.manage') },
      { to: '/admin/conecta', label: 'Boi Conecta', icon: Rss, show: auth.can('content.edit') || auth.can('content.approve') || auth.can('content.publish') },
      { to: '/admin/documentos', label: 'Documentos', icon: FileText, show: auth.can('content.edit') || auth.can('content.publish') },
      { to: '/admin/ensina', label: 'Boi Ensina', icon: BookOpen, show: auth.can('courses.manage') },
      { to: '/admin/onboarding', label: 'Onboarding', icon: Route, show: auth.can('onboarding.manage') },
    ] },
    { title: 'Marketing', icon: Megaphone, collapsible: true, items: [
      { to: '/admin/marketing', label: 'Campanhas', icon: Megaphone, show: auth.can('content.edit') || auth.can('content.publish') },
      { to: '/admin/brand-kit', label: 'Brand Kit', icon: Gem, show: auth.can('content.edit') || auth.can('content.publish') },
      { to: '/admin/galeria', label: 'Galeria de criativos', icon: Images, show: auth.can('content.edit') || auth.can('content.publish') },
      { to: '/admin/solicitacoes', label: 'Solicitações de material', icon: PenLine, show: auth.can('material_requests.manage') },
      { to: '/admin/studio', label: 'Marketing Studio', icon: Palette, disabled: true, show: auth.can('content.edit') || auth.can('content.publish') || auth.can('ai.configure') },
    ] },
    { title: 'Relacionamento', icon: Handshake, collapsible: true, items: [
      { to: '/admin/atendimento', label: 'Atendimento', icon: LifeBuoy, show: auth.can('tickets.manage') },
      { to: '/admin/sugestoes', label: 'Sugestões', icon: Lightbulb, show: auth.can('suggestions.manage') },
    ] },
    { title: 'Plataforma', icon: Settings2, collapsible: true, items: [
      { to: '/admin/ia', label: 'Boi IA', icon: Sparkles, show: auth.can('ai.configure') },
      { to: '/admin/relatorios', label: 'Relatórios', icon: BarChart3, show: auth.can('reports.view') },
      { to: '/admin/notificacoes', label: 'Notificações', icon: Bell, show: auth.can('audit.read') },
      { to: '/admin/auditoria', label: 'Auditoria', icon: ScrollText, show: auth.can('audit.read') },
      { to: '/admin/configuracoes', label: 'Configurações', icon: Settings, show: auth.can('settings.manage') },
    ] },
  ];
  const sections = (area === 'admin' ? adminNav : portalNav)
    .map((s) => ({ ...s, items: s.items.filter((i) => i.show !== false).map((it) => ({ to: it.to, label: it.label, icon: it.icon, end: it.end, soon: it.soon, disabled: it.disabled })) }))
    .filter((s) => s.items.length > 0);

  const primary = auth.active.find((m) => m.role_scope === (area === 'admin' ? 'network' : 'franchise')) ?? auth.active[0];
  const displayName = auth.profileName || auth.session?.user.email || 'Usuário';
  const count = unread.data ?? 0;

  return (
    <>
      <span ref={topRef} tabIndex={-1} className="focus-start" />
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <div className={`shell${rail ? ' collapsed' : ''}${drawer ? ' drawer-open' : ''}`}>
        <aside className="sidebar" id="menu-principal" aria-label="Menu principal">
          <div className="sidebar-brand">
            <Link to={area === 'admin' ? '/admin' : '/portal'} aria-label="Boi Delivery — início">
              <img src={rail ? icone : logoBranco} alt="Boi Delivery" />
            </Link>
            <button className="icon-btn collapse-btn" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!collapsed} aria-controls="menu-principal">
              {collapsed ? <ChevronsRight size={18} aria-hidden="true" /> : <ChevronsLeft size={18} aria-hidden="true" />}
            </button>
            {drawer && <button className="icon-btn" onClick={() => { setDrawer(false); menuBtn.current?.focus(); }} aria-label="Fechar menu"><X size={20} aria-hidden="true" /></button>}
          </div>
          <nav aria-label={area === 'admin' ? 'Administração' : 'Portal'}>
            <SideNav sections={sections} rail={rail} />
          </nav>
          <div className="sidebar-foot">
            {auth.isNetwork && auth.hasFranchise && (
              <NavLink to={area === 'admin' ? '/portal' : '/admin'} className="nav-link">
                {area === 'admin' ? <Home size={18} aria-hidden="true" /> : <Shield size={18} aria-hidden="true" />}
                <span className="nav-label">{area === 'admin' ? 'Ir ao portal' : 'Ir ao painel'}</span>
              </NavLink>
            )}
          </div>
        </aside>
        <button className="scrim" aria-label="Fechar menu" tabIndex={-1} onClick={() => setDrawer(false)} />

        <div className="main">
          <header className="header">
            <button ref={menuBtn} className="icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Abrir menu" aria-expanded={drawer} aria-controls="menu-principal"><MenuIcon size={22} aria-hidden="true" /></button>
            <div className="small muted header-area" style={{ fontWeight: 600 }}>
              {area === 'admin' ? 'Painel da franqueadora' : primary?.franchise_name ?? 'Portal do Franqueado'}
            </div>
            <GlobalSearch area={area} />
            <div className="header-right">
              <Link to="/portal/notificacoes" className="icon-btn" aria-label={`Notificações, ${count} não lidas`}>
                <Bell size={20} aria-hidden="true" />
                {count > 0 && <span className="dot" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
              </Link>
              <Menu.Root>
                <Menu.Trigger className="profile">
                  <span className="avatar" aria-hidden="true">{initials(displayName)}</span>
                  <span className="profile-text"><span className="small" style={{ fontWeight: 600, display: 'block' }}>{displayName}</span><span className="xs muted">{primary?.role_name ?? 'Sem vínculo ativo'}</span></span>
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Content className="menu-content" align="end" sideOffset={8}>
                    <Menu.Label className="menu-label">{auth.session?.user.email}</Menu.Label>
                    <Menu.Item className="menu-item" onSelect={() => nav('/portal/perfil')}><UserCircle size={16} aria-hidden="true" />Meu perfil e segurança</Menu.Item>
                    {auth.isNetwork && area === 'portal' && <Menu.Item className="menu-item" onSelect={() => nav('/admin')}><Shield size={16} aria-hidden="true" />Painel da franqueadora</Menu.Item>}
                    {auth.hasFranchise && area === 'admin' && <Menu.Item className="menu-item" onSelect={() => nav('/portal')}><Home size={16} aria-hidden="true" />Portal do franqueado</Menu.Item>}
                    <Menu.Separator style={{ height: 1, background: 'var(--border)', margin: '6px 0' }} />
                    <Menu.Item className="menu-item" onSelect={() => { void auth.signOut().then(() => nav('/login')); }}><LogOut size={16} aria-hidden="true" />Sair</Menu.Item>
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
            </div>
          </header>
          <main id="conteudo" className="content" tabIndex={-1}>
            <Suspense fallback={<LoadingRows rows={3} label="Carregando página" />}><Outlet /></Suspense>
          </main>
        </div>
      </div>
    </>
  );
}
