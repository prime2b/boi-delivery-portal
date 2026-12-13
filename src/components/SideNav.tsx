import { useId, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; soon?: string; disabled?: boolean };
/**
 * Sem `title`: links diretos, sempre visíveis.
 * Com `title`: seção com rótulo fixo ou, com `collapsible` (+ `icon`), grupo que abre e fecha. `defaultOpen`: grupo aberto
 * quando a página atual não pertence a nenhum grupo (ex.: o início do portal).
 */
export type NavSection = { title?: string; icon?: LucideIcon; collapsible?: boolean; defaultOpen?: boolean; items: NavItem[] };

const matches = (it: NavItem, pathname: string) => (it.end ? pathname === it.to : pathname === it.to || pathname.startsWith(`${it.to}/`));

/**
 * Navegação lateral. No painel (muitos itens) os itens ficam em grupos que abrem e fecham, um por vez, e o grupo da
 * página atual abre sozinho: a lista cabe na altura da tela sem barra de rolagem. Com o menu recolhido (só ícones),
 * cada grupo vira um ícone que abre um submenu ao lado.
 */
export default function SideNav({ sections, rail }: { sections: NavSection[]; rail: boolean }) {
  const { pathname } = useLocation();
  const uid = useId();
  // A página atual é o item de caminho mais longo que combina (ex.: "/admin/studio/aprovacoes" não acende "/admin/studio").
  const activeTo = sections.flatMap((s) => s.items).filter((i) => !i.disabled && matches(i, pathname)).sort((a, b) => b.to.length - a.to.length)[0]?.to;
  const activeGroup = sections.find((s) => s.collapsible && s.items.some((i) => i.to === activeTo))?.title ?? null;

  const [open, setOpen] = useState<string | null>(activeGroup ?? sections.find((s) => s.collapsible && s.defaultOpen)?.title ?? null);
  const [seen, setSeen] = useState<string | null>(activeGroup);
  if (seen !== activeGroup) { setSeen(activeGroup); if (activeGroup) setOpen(activeGroup); }

  const badge = (it: NavItem) => it.soon && <span className="nav-badge" aria-label={`disponível na fase ${it.soon}`}>{it.soon}</span>;
  // Módulo ainda não liberado: nome e selo "Em breve", sem link e fora da ordem de foco.
  const row = (it: NavItem, cls: string, withIcon: boolean) => it.disabled ? (
    <span key={it.to} className={`${cls} is-disabled`} aria-disabled="true" role="link" title="Em breve">
      {withIcon && <it.icon size={18} aria-hidden="true" />}
      <span className="nav-label">{it.label}</span>
      <span className="nav-badge nav-badge-soon">Em breve</span>
    </span>
  ) : (
    <Link key={it.to} to={it.to} className={cls} aria-current={it.to === activeTo ? 'page' : undefined} aria-label={rail ? it.label : undefined} title={rail ? it.label : undefined}>
      {withIcon && <it.icon size={18} aria-hidden="true" />}
      <span className="nav-label">{it.label}</span>
      {badge(it)}
    </Link>
  );

  return (
    <>
      {sections.map((s, i) => {
        if (!s.title) return <div key={i}>{s.items.map((it) => row(it, 'nav-link', true))}</div>;
        if (!s.collapsible || !s.icon) {
          return (
            <div key={i}>
              <div className="sidebar-section">{s.title}</div>
              {s.items.map((it) => row(it, 'nav-link', true))}
            </div>
          );
        }
        const Icon = s.icon;
        const hasActive = activeGroup === s.title;
        if (rail) {
          return (
            <Menu.Root key={i} modal={false}>
              <Menu.Trigger className={`nav-link nav-group-btn${hasActive ? ' has-active' : ''}`} aria-label={s.title} title={s.title}>
                <Icon size={18} aria-hidden="true" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content className="menu-content nav-flyout" side="right" align="start" sideOffset={14}>
                  <Menu.Label className="menu-label">{s.title}</Menu.Label>
                  {s.items.map((it) => (
                    it.disabled ? (
                      <Menu.Item key={it.to} disabled className="menu-item is-disabled" aria-label={`${it.label}, em breve`}>
                        <it.icon size={16} aria-hidden="true" />{it.label}<span className="nav-badge nav-badge-soon" aria-hidden="true">Em breve</span>
                      </Menu.Item>
                    ) : <Menu.Item key={it.to} asChild>
                      <Link to={it.to} className={`menu-item${it.to === activeTo ? ' is-active' : ''}`} aria-current={it.to === activeTo ? 'page' : undefined}>
                        <it.icon size={16} aria-hidden="true" />{it.label}
                      </Link>
                    </Menu.Item>
                  ))}
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          );
        }
        const isOpen = open === s.title;
        const id = `${uid}-g${i}`;
        return (
          <div key={i} className={`nav-group${isOpen ? ' open' : ''}${hasActive ? ' has-active' : ''}`}>
            <button type="button" id={`${id}-b`} className="nav-link nav-group-btn" aria-expanded={isOpen} aria-controls={`${id}-p`} onClick={() => setOpen(isOpen ? null : s.title!)}>
              <Icon size={18} aria-hidden="true" />
              <span className="nav-label">{s.title}</span>
              {hasActive && !isOpen && <><span className="nav-dot" aria-hidden="true" /><span className="sr-only">, contém a página atual</span></>}
              <ChevronDown className="nav-chev" size={16} aria-hidden="true" />
            </button>
            <div id={`${id}-p`} role="group" aria-labelledby={`${id}-b`} className="nav-sub" inert={!isOpen}>
              <div className="nav-sub-inner">{s.items.map((it) => row(it, 'nav-sublink', false))}</div>
            </div>
          </div>
        );
      })}
    </>
  );
}
