import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity, ArrowRight, ArrowUpRight, Building2, CheckCircle2, FilePenLine, LifeBuoy, Lightbulb, Mail, PenLine, Sparkles,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDateTime, todaySP } from '../../lib/format';
import { Alert } from '../../components/ui';
import { AdminLauncher } from '../../components/QuickLinks';
import { listMembers } from '../members/api';
import '../../styles/dashboard.css';

const OPEN = ['nova', 'em_analise', 'aguardando_informacoes', 'em_producao'];
const ENTITY: Record<string, string> = {
  franchises: 'franquia', memberships: 'vínculo de usuário', invitations: 'convite', territories: 'território', franchise_territories: 'território de franquia',
  banners: 'banner', content_audiences: 'audiência', campaigns: 'campanha', gallery_items: 'item da galeria', material_requests: 'solicitação de material',
  documents: 'documento', feed_posts: 'publicação', suggestions: 'sugestão', tickets: 'chamado', regions: 'região',
};
const VERB: Record<string, string> = { insert: 'criou', update: 'alterou', delete: 'removeu' };

async function head(q: PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Contagem que anima ao aparecer (desligada com movimento reduzido). */
function useCountUp(target: number | null | undefined) {
  const [v, setV] = useState(0);
  const still = target === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (target == null || still) return;
    let raf = 0; const t0 = performance.now(); const dur = 700;
    const tick = (t: number) => { const p = Math.min(1, (t - t0) / dur); setV(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, still]);
  return target == null ? null : still ? target : v;
}

function Num({ value, loading }: { value: number | null | undefined; loading: boolean }) {
  const n = useCountUp(value);
  return <>{loading ? '…' : n ?? '—'}</>;
}

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `há ${Math.floor(s / 86400)} d`;
  return fmtDateTime(iso);
};

function Ring({ value, total, label, tone }: { value: number; total: number; label: string; tone: 'accent' | 'brand' }) {
  const r = 34, c = 2 * Math.PI * r, pct = total ? value / total : 0;
  return (
    <div className="ring" role="img" aria-label={`${label}: ${value} de ${total}`}>
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <circle cx="44" cy="44" r={r} className="ring-bg" />
        <circle cx="44" cy="44" r={r} className={`ring-fg ring-${tone}`} strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 44 44)" />
      </svg>
      <strong aria-hidden="true">{total ? Math.round(pct * 100) : 0}%</strong>
      <span className="small" aria-hidden="true">{label}</span>
      <span className="xs muted" aria-hidden="true">{value} de {total}</span>
    </div>
  );
}

type Task = { key: string; label: string; hint: string; count: number; to: string; icon: LucideIcon; urgent?: boolean };

export default function AdminDashboard() {
  const auth = useAuth();
  const c = auth.can;
  const first = auth.profileName?.split(' ')[0];
  const hour = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const dateLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date());
  const canMembers = c('users.manage'), canNet = c('network.manage'), canEdit = c('content.edit') || c('content.publish') || c('content.approve');

  // Tudo abaixo é lido do banco sob RLS; cada bloco só aparece para quem tem a permissão. Nada é estimado.
  const net = useQuery({
    queryKey: ['dash-net'],
    queryFn: async () => {
      const [fr, members, active, pending] = await Promise.all([
        supabase.from('franchises').select('id,status,franchise_territories(territory_id)').then((r) => { if (r.error) throw r.error; return r.data; }),
        canMembers ? listMembers() : Promise.resolve(null),
        canMembers ? head(supabase.from('memberships').select('id', { count: 'exact', head: true }).eq('status', 'active')) : Promise.resolve(null),
        canMembers ? head(supabase.from('memberships').select('id', { count: 'exact', head: true }).eq('status', 'pending')) : Promise.resolve(null),
      ]);
      const act = fr.filter((f) => f.status === 'active');
      const withTerr = act.filter((f) => f.franchise_territories.length > 0).length;
      let withTitular: number | null = null;
      if (members) {
        const ok = new Set(members.filter((m) => m.role_key === 'titular' && m.franchise_id && (m.status === 'active' || m.invitation_status === 'pending')).map((m) => m.franchise_id));
        withTitular = act.filter((f) => ok.has(f.id)).length;
      }
      return { active: act.length, withTerr, withTitular, users: active, pending };
    },
  });

  const tasks = useQuery({
    queryKey: ['dash-tasks'],
    queryFn: async () => {
      const today = todaySP();
      const [mat, feed, camp, tickets, sugg] = await Promise.all([
        c('material_requests.manage') ? supabase.from('material_requests').select('status,deadline').in('status', OPEN).then((r) => { if (r.error) throw r.error; return r.data; }) : Promise.resolve(null),
        canEdit ? head(supabase.from('feed_posts').select('id', { count: 'exact', head: true }).eq('status', 'in_review')) : Promise.resolve(null),
        canEdit ? head(supabase.from('campaigns').select('id', { count: 'exact', head: true }).eq('origin', 'ia').eq('review_status', 'in_review').neq('status', 'archived')) : Promise.resolve(null),
        c('tickets.manage') ? head(supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('status', 'aberto')) : Promise.resolve(null),
        c('suggestions.manage') ? head(supabase.from('suggestions').select('id', { count: 'exact', head: true }).eq('status', 'recebida')) : Promise.resolve(null),
      ]);
      return {
        novas: mat?.filter((m) => m.status === 'nova').length ?? null,
        vencidas: mat?.filter((m) => m.deadline < today).length ?? 0,
        emProducao: mat?.filter((m) => m.status === 'em_producao').length ?? null,
        feed, camp, tickets, sugg,
      };
    },
  });

  const activity = useQuery({
    queryKey: ['dash-activity'],
    enabled: c('audit.read'),
    queryFn: async () => {
      const { data, error } = await supabase.from('audit_logs').select('id,actor_id,action,entity,created_at').order('created_at', { ascending: false }).limit(60);
      if (error) throw error;
      const rows = (data ?? []).filter((r) => ENTITY[r.entity]).slice(0, 7);
      const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
      const names = ids.length ? (await supabase.from('profiles').select('id,full_name').in('id', ids)).data ?? [] : [];
      return { rows, names: Object.fromEntries(names.map((n) => [n.id, n.full_name])) as Record<string, string | null> };
    },
  });

  const t = tasks.data;
  const list = ((): Task[] => {
    if (!t) return [];
    const out: Task[] = [];
    if (t.novas) out.push({ key: 'mat', label: 'Solicitações de material novas', hint: t.vencidas ? `${t.vencidas} com prazo vencido` : 'Aguardando análise da equipe', count: t.novas, to: '/admin/solicitacoes', icon: PenLine, urgent: t.vencidas > 0 });
    else if (t.vencidas) out.push({ key: 'mat-v', label: 'Solicitações com prazo vencido', hint: 'Em andamento depois da data pedida', count: t.vencidas, to: '/admin/solicitacoes', icon: PenLine, urgent: true });
    if (t.tickets) out.push({ key: 'tk', label: 'Chamados abertos', hint: 'Sem atendimento iniciado', count: t.tickets, to: '/admin/atendimento', icon: LifeBuoy });
    if (t.feed) out.push({ key: 'fd', label: 'Publicações em revisão', hint: 'Boi Conecta aguardando aprovação', count: t.feed, to: '/admin/conecta', icon: FilePenLine });
    if (t.camp) out.push({ key: 'cp', label: 'Campanhas de IA em revisão', hint: 'Rascunhos que precisam de olho humano', count: t.camp, to: '/admin/marketing', icon: Sparkles });
    if (t.sugg) out.push({ key: 'sg', label: 'Sugestões a triar', hint: 'Recebidas e ainda sem resposta', count: t.sugg, to: '/admin/sugestoes', icon: Lightbulb });
    if (net.data?.pending) out.push({ key: 'cv', label: 'Convites pendentes', hint: 'Aguardando aceite do usuário', count: net.data.pending, to: '/admin/usuarios', icon: Mail });
    return out;
  })();
  const total = list.reduce((n, x) => n + x.count, 0);
  const err = net.error ?? tasks.error;
  const loading = net.isPending || tasks.isPending;
  const n = net.data;

  return (
    <div className="dash">
      <header className="dash-hero">
        <svg className="dash-chev" viewBox="0 0 220 120" aria-hidden="true"><path d="M10 10h40l40 50-40 50H10l40-50z" /><path d="M80 10h40l40 50-40 50H80l40-50z" /><path d="M150 10h40l30 38-30 38" /></svg>
        <div className="dash-hello">
          <p className="dash-date">{dateLabel}</p>
          <h1>{greet}{first ? `, ${first}` : ''}.</h1>
          <p className="dash-sum" role="status">
            {loading ? 'Carregando o painel…' : total > 0 ? <>Há <strong>{total} {total === 1 ? 'item esperando' : 'itens esperando'}</strong> por você hoje.</> : <>Tudo em dia por aqui. <CheckCircle2 size={16} aria-hidden="true" style={{ verticalAlign: '-3px' }} /></>}
          </p>
        </div>
        <dl className="dash-stats">
          <div><dt>Franquias ativas</dt><dd><Num value={n?.active} loading={net.isPending} /></dd></div>
          {canMembers && <div><dt>Usuários ativos</dt><dd><Num value={n?.users} loading={net.isPending} /></dd></div>}
          {c('material_requests.manage') && <div><dt>Pedidos em produção</dt><dd><Num value={t?.emProducao} loading={tasks.isPending} /></dd></div>}
        </dl>
      </header>

      {err && <Alert tone="danger">Não foi possível carregar parte dos indicadores. Atualize a página para tentar de novo.</Alert>}

      <div className="dash-grid">
        <div className="dash-col">
          <section className="card dash-card" aria-labelledby="dq-t">
            <div className="dash-card-head"><h2 id="dq-t">Precisa de você</h2>{total > 0 && <span className="badge badge-accent">{total}</span>}</div>
            {tasks.isPending ? <div className="card-body"><p className="small muted" aria-busy="true">Carregando…</p></div> : list.length === 0 ? (
              <div className="dash-empty"><CheckCircle2 size={28} aria-hidden="true" /><strong>Nenhuma pendência</strong><span className="small muted">Pedidos, chamados, revisões e convites estão em dia.</span></div>
            ) : (
              <ul className="queue">
                {list.map((x, i) => (
                  <li key={x.key} style={{ '--i': i } as React.CSSProperties}>
                    <Link to={x.to} className={`queue-row${x.urgent ? ' is-urgent' : ''}`}>
                      <span className="queue-ico"><x.icon size={18} aria-hidden="true" /></span>
                      <span className="queue-txt"><strong>{x.label}</strong><span className="xs">{x.hint}</span></span>
                      <span className="queue-count" aria-label={`${x.count} ${x.count === 1 ? 'item' : 'itens'}`}>{x.count}</span>
                      <ArrowRight className="queue-go" size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card dash-card" aria-labelledby="dl-t">
            <div className="dash-card-head"><h2 id="dl-t">Ir para</h2><span className="xs muted">Ou use a busca no topo</span></div>
            <div className="card-body"><AdminLauncher /></div>
          </section>
        </div>

        <div className="dash-col">
          {(canNet || canMembers) && (
            <section className="card dash-card" aria-labelledby="dr-t">
              <div className="dash-card-head"><h2 id="dr-t">Cobertura da rede</h2>{canNet && <Link to="/admin/franquias" className="xs">Ver franquias <ArrowUpRight size={12} aria-hidden="true" /></Link>}</div>
              <div className="card-body">
                {net.isPending ? <p className="small muted" aria-busy="true">Carregando…</p> : n && n.active > 0 ? (
                  <div className="rings">
                    {n.withTitular != null && <Ring value={n.withTitular} total={n.active} label="Com titular" tone="brand" />}
                    <Ring value={n.withTerr} total={n.active} label="Com território" tone="accent" />
                  </div>
                ) : <p className="small muted">Nenhuma franquia ativa cadastrada.</p>}
                {n && n.active > 0 && (n.withTitular != null ? n.withTitular < n.active : false) && <p className="xs muted" style={{ margin: 'var(--sp-3) 0 0' }}><Building2 size={12} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> {n.active - n.withTitular!} franquia(s) ativa(s) ainda sem titular.</p>}
              </div>
            </section>
          )}

          {c('audit.read') && (
            <section className="card dash-card" aria-labelledby="da-t">
              <div className="dash-card-head"><h2 id="da-t">Atividade recente</h2><Link to="/admin/auditoria" className="xs">Auditoria <ArrowUpRight size={12} aria-hidden="true" /></Link></div>
              {activity.isPending ? <div className="card-body"><p className="small muted" aria-busy="true">Carregando…</p></div> : (activity.data?.rows ?? []).length === 0 ? (
                <div className="card-body"><p className="small muted">Sem atividade registrada ainda.</p></div>
              ) : (
                <ol className="feed">
                  {activity.data!.rows.map((r) => (
                    <li key={r.id}>
                      <Activity size={14} aria-hidden="true" />
                      <span className="grow small"><strong>{r.actor_id ? (activity.data!.names[r.actor_id] ?? 'Usuário') : 'Sistema'}</strong> {VERB[r.action] ?? r.action} {ENTITY[r.entity]}</span>
                      <time className="xs muted" dateTime={r.created_at} title={fmtDateTime(r.created_at)}>{ago(r.created_at)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}

          {(c('reports.view') || c('settings.manage')) && (
            <section className="dash-strip" aria-label="Integrações e relatórios">
              <span className="small">Uso da rede, custos de IA e estado das integrações.</span>
              <span className="row">
                {c('reports.view') && <Link className="btn btn-secondary btn-sm" to="/admin/relatorios">Relatórios</Link>}
                {c('settings.manage') && <Link className="btn btn-secondary btn-sm" to="/admin/configuracoes">Integrações</Link>}
              </span>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
