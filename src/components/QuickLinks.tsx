import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BarChart3, Images, PenLine, Gem, BookOpen, Bot, Building2, FileText, Home, LifeBuoy, Lightbulb, Map, MapPinned, Megaphone, Palette,
  Rss, Route, Settings, Sparkles, Users, Wand2,
} from 'lucide-react';
import { useAuth } from '../lib/auth';

type Tile = { to: string; label: string; desc: string; icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; show?: boolean; soon?: boolean };

function Tiles({ tiles }: { tiles: Tile[] }) {
  const visible = tiles.filter((t) => t.show !== false);
  if (!visible.length) return null;
  return (
    <ul className="quick-grid list-plain" style={{ padding: 0, margin: 0, listStyle: 'none' }}>
      {visible.map((t) => (
        <li key={t.to} style={{ display: 'block', padding: 0, border: 0 }}>
          {t.soon ? (
            <div className="card quick is-soon" role="group" aria-label={`${t.label}, em breve`}>
              <span className="quick-ico"><t.icon size={22} aria-hidden /></span>
              <span><strong>{t.label} <span className="badge badge-accent">Em breve</span></strong><span className="xs">{t.desc}</span></span>
              <span />
            </div>
          ) : <Link to={t.to} className="card quick">
            <span className="quick-ico"><t.icon size={22} aria-hidden /></span>
            <span><strong>{t.label}</strong><span className="xs">{t.desc}</span></span>
            <ArrowRight className="quick-go" size={18} aria-hidden />
          </Link>}
        </li>
      ))}
    </ul>
  );
}

/** Atalhos da home do portal: só módulos que o usuário pode abrir. */
export function PortalQuickLinks() {
  const auth = useAuth();
  const canMap = auth.active.some((m) => m.permissions.includes('map.use'));
  return (
    <section aria-labelledby="atalhos">
      <h2 id="atalhos" className="section-title">Acesso rápido</h2>
      <Tiles tiles={[
        { to: '/portal/documentos', label: 'Documentos', desc: 'Manuais, contratos e materiais oficiais', icon: FileText },
        { to: '/portal/brand-kit', label: 'Brand Kit', desc: 'Logos, cores, mascote e Brand Book', icon: Gem },
        { to: '/portal/galeria', label: 'Galeria de criativos', desc: 'Artes e vídeos prontos para baixar', icon: Images },
        { to: '/portal/solicitacoes', label: 'Solicitar material', desc: 'Peça uma arte ou vídeo sob medida', icon: PenLine },
        { to: '/portal/marketing', label: 'Campanhas', desc: 'Campanhas oficiais da franqueadora', icon: Megaphone },
        { to: '/portal/studio', label: 'Marketing Studio', desc: 'Crie artes com a marca da rede', icon: Wand2, soon: true },
        { to: '/portal/ensina', label: 'Boi Ensina', desc: 'Cursos e trilhas de aprendizado', icon: BookOpen },
        { to: '/portal/ia', label: 'Boi IA', desc: 'Tire dúvidas com base nos manuais', icon: Bot },
        { to: '/portal/oportunidades', label: 'Oportunidades', desc: 'Pesquise lugares no mapa', icon: Map, show: canMap },
        { to: '/portal/atendimento', label: 'Atendimento', desc: 'Abra e acompanhe chamados', icon: LifeBuoy },
        { to: '/portal/sugestoes', label: 'Sugestões', desc: 'Envie ideias para a franqueadora', icon: Lightbulb },
      ]} />
    </section>
  );
}

function adminGroups(c: (k: string) => boolean): { title: string; tiles: Tile[] }[] {
  const edit = c('content.edit') || c('content.publish');
  return [
    { title: 'Rede', tiles: [
      { to: '/admin/franquias', label: 'Franquias', desc: 'Cadastro, titulares e contratos', icon: Building2, show: c('network.manage') },
      { to: '/admin/territorios', label: 'Territórios', desc: 'Exclusividade e áreas atendidas', icon: Map, show: c('territories.manage') },
      { to: '/admin/mapa', label: 'Mapa de oportunidades', desc: 'Uso e custo das buscas', icon: MapPinned, show: c('settings.manage') },
      { to: '/admin/usuarios', label: 'Usuários e convites', desc: 'Acessos da franqueadora e das franquias', icon: Users, show: c('users.manage') },
    ] },
    { title: 'Conteúdo', tiles: [
      { to: '/admin/home', label: 'Home e banners', desc: 'Destaques da tela inicial', icon: Home, show: c('home.manage') },
      { to: '/admin/conecta', label: 'Boi Conecta', desc: 'Fila editorial e publicações', icon: Rss, show: edit || c('content.approve') },
      { to: '/admin/documentos', label: 'Documentos', desc: 'Biblioteca oficial e versões', icon: FileText, show: edit },
      { to: '/admin/ensina', label: 'Boi Ensina', desc: 'Cursos, provas e relatórios', icon: BookOpen, show: c('courses.manage') },
      { to: '/admin/onboarding', label: 'Onboarding', desc: 'Modelos e jornadas dos novos franqueados', icon: Route, show: c('onboarding.manage') },
    ] },
    { title: 'Marketing e relacionamento', tiles: [
      { to: '/admin/marketing', label: 'Campanhas', desc: 'Campanhas e materiais', icon: Megaphone, show: edit },
      { to: '/admin/brand-kit', label: 'Brand Kit', desc: 'Ativos de marca, importação e aprovação', icon: Gem, show: edit },
      { to: '/admin/galeria', label: 'Galeria de criativos', desc: 'Artes e vídeos para as franquias', icon: Images, show: edit },
      { to: '/admin/solicitacoes', label: 'Solicitações de material', desc: 'Pedidos de arte das franquias', icon: PenLine, show: c('material_requests.manage') },
      { to: '/admin/studio', label: 'Marketing Studio', desc: 'Brand Kit e modelos', icon: Palette, show: edit || c('ai.configure'), soon: true },
      { to: '/admin/atendimento', label: 'Atendimento', desc: 'Fila de chamados', icon: LifeBuoy, show: c('tickets.manage') },
      { to: '/admin/sugestoes', label: 'Sugestões', desc: 'Ideias enviadas pela rede', icon: Lightbulb, show: c('suggestions.manage') },
    ] },
    { title: 'Plataforma', tiles: [
      { to: '/admin/ia', label: 'Boi IA', desc: 'Base de conhecimento e avaliação', icon: Sparkles, show: c('ai.configure') },
      { to: '/admin/relatorios', label: 'Relatórios', desc: 'Uso da rede e custos', icon: BarChart3, show: c('reports.view') },
      { to: '/admin/configuracoes', label: 'Configurações', desc: 'Integrações e limites', icon: Settings, show: c('settings.manage') },
    ] },
  ];
}

/** Lista compacta de módulos (visão geral do painel): só links, agrupados como no menu e filtrados por permissão. */
export function AdminLauncher() {
  const auth = useAuth();
  const groups = adminGroups(auth.can).map((g) => ({ ...g, tiles: g.tiles.filter((t) => t.show !== false) })).filter((g) => g.tiles.length);
  return (
    <div className="launch">
      {groups.map((g, i) => (
        <section key={g.title} aria-labelledby={`lg-${i}`}>
          <h3 id={`lg-${i}`} className="launch-title">{g.title}</h3>
          <ul className="launch-list">
            {g.tiles.map((t) => (
              <li key={t.to}>
                {t.soon
                  ? <span className="launch-link is-soon" role="group" aria-label={`${t.label}, em breve`}><t.icon size={16} aria-hidden /><span>{t.label}</span><span className="badge badge-accent">Em breve</span></span>
                  : <Link to={t.to} className="launch-link" title={t.desc}><t.icon size={16} aria-hidden /><span>{t.label}</span></Link>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
