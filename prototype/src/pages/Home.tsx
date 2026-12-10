import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Bot, CheckCircle2, Circle, FileText, LifeBuoy, Map, Megaphone, Pin, Wand2 } from 'lucide-react';
import { courses, demoUser, feed, img, tickets } from '../data/demo';
import { Progress } from '../components/ui';

const quick = [
  { to: '/portal/studio', label: 'Criar peça no Studio', icon: Wand2 },
  { to: '/portal/oportunidades', label: 'Buscar oportunidades', icon: Map },
  { to: '/portal/ia', label: 'Perguntar à Boi IA', icon: Bot },
  { to: '/portal/atendimento', label: 'Abrir chamado', icon: LifeBuoy },
];

export default function Home() {
  const [read, setRead] = useState<Record<string, boolean>>({});
  const sorted = [...feed].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

  return (
    <div className="stack" style={{ gap: 'var(--sp-5)' }}>
      <div>
        <h1>Olá, {demoUser.name.split(' ')[0]}</h1>
        <p className="muted">{demoUser.franchise} · região Interior SP</p>
      </div>

      <section className="hero" aria-labelledby="destaque-titulo">
        <div className="hero-text">
          <span className="badge badge-accent" style={{ alignSelf: 'flex-start' }}>Destaque da franqueadora</span>
          <h2 id="destaque-titulo">Campanha de Dezembro chegou</h2>
          <p>Peças oficiais prontas para feed e stories. Personalize sua região em minutos com o template protegido.</p>
          <div className="row"><Link to="/portal/marketing" className="btn btn-accent"><Megaphone size={18} aria-hidden="true" />Ver campanha</Link></div>
        </div>
        <img src={img.fixado} alt="Mascote Boi Delivery em uma moto de entrega com a chamada “Direto na sua porta”" />
      </section>

      <section aria-labelledby="atalhos-titulo">
        <h2 id="atalhos-titulo" className="sr-only">Atalhos</h2>
        <div className="grid grid-4">
          {quick.map((q) => (
            <Link key={q.to} to={q.to} className="card quick">
              <span className="quick-icon"><q.icon size={20} aria-hidden="true" /></span>
              <span className="small" style={{ fontWeight: 600 }}>{q.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="layout-main-aside">
        <section className="card" aria-labelledby="feed-titulo">
          <div className="card-head">
            <div><h2 id="feed-titulo" style={{ fontSize: 'var(--text-lg)' }}>Boi Conecta</h2><p className="xs muted">Canal oficial da franqueadora · somente leitura</p></div>
          </div>
          <div className="card-body" style={{ paddingTop: 0, paddingBottom: 0 }}>
            {sorted.map((p) => {
              const isRead = p.read || read[p.id];
              return (
                <article key={p.id} className="feed-item" aria-labelledby={`post-${p.id}`}>
                  <img src={p.image} alt="" />
                  <div className="stack-sm">
                    <div className="row" style={{ gap: 6 }}>
                      {p.pinned && <span className="badge badge-brand"><Pin size={12} aria-hidden="true" />Fixado</span>}
                      <span className="badge">{p.type}</span>
                      {p.mustRead && <span className={`badge ${isRead ? 'badge-success' : 'badge-warning'}`}>{isRead ? 'Leitura confirmada' : 'Leitura obrigatória'}</span>}
                      <span className="xs muted">{p.date} · Franqueadora</span>
                    </div>
                    <h3 id={`post-${p.id}`} style={{ fontSize: 'var(--text-md)' }}>{p.title}</h3>
                    <p className="small muted">{p.excerpt}</p>
                    <div className="row">
                      {p.cta && <button className="btn btn-secondary btn-sm">{p.cta}</button>}
                      {p.mustRead && !isRead && <button className="btn btn-primary btn-sm" onClick={() => setRead((r) => ({ ...r, [p.id]: true }))}>Confirmar leitura</button>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="stack">
          <section className="card card-pad stack-sm" aria-labelledby="onb-titulo">
            <div className="row-between"><h2 id="onb-titulo" style={{ fontSize: 'var(--text-md)' }}>Minha jornada</h2><span className="small muted">4 de 8 etapas</span></div>
            <Progress value={50} label="Progresso do onboarding" />
            <p className="small">Próxima: <strong>Concluir “Prospecção de estabelecimentos”</strong></p>
            <Link to="/portal/jornada" className="small">Ver jornada completa</Link>
          </section>

          <section className="card card-pad" aria-labelledby="pend-titulo">
            <h2 id="pend-titulo" style={{ fontSize: 'var(--text-md)' }}>Pendências</h2>
            <ul className="list-plain">
              <li><FileText size={16} aria-hidden="true" style={{ color: 'var(--warning)', marginTop: 2 }} /><span className="grow"><Link to="/portal/documentos">Guia de abordagem v3</Link><span className="xs muted" style={{ display: 'block' }}>Leitura obrigatória</span></span></li>
              <li><LifeBuoy size={16} aria-hidden="true" style={{ color: 'var(--info)', marginTop: 2 }} /><span className="grow"><Link to="/portal/atendimento">Chamado {tickets[0].id}</Link><span className="xs muted" style={{ display: 'block' }}>{tickets[0].status}</span></span></li>
              <li><Wand2 size={16} aria-hidden="true" style={{ color: 'var(--text-muted)', marginTop: 2 }} /><span className="grow"><Link to="/portal/studio">Criação em revisão</Link><span className="xs muted" style={{ display: 'block' }}>Aguardando aprovação da franqueadora</span></span></li>
            </ul>
          </section>

          <section className="card card-pad" aria-labelledby="aprender-titulo">
            <h2 id="aprender-titulo" style={{ fontSize: 'var(--text-md)' }}>Continue aprendendo</h2>
            <ul className="list-plain">
              {courses.filter((c) => c.done < c.lessons).slice(0, 3).map((c) => (
                <li key={c.id}>
                  {c.done > 0 ? <CheckCircle2 size={16} aria-hidden="true" style={{ color: 'var(--success)', marginTop: 2 }} /> : <Circle size={16} aria-hidden="true" style={{ color: 'var(--text-muted)', marginTop: 2 }} />}
                  <span className="grow"><Link to="/portal/ensina">{c.title}</Link><span className="xs muted" style={{ display: 'block' }}>{c.done}/{c.lessons} aulas{c.required ? ' · obrigatório' : ''}</span></span>
                </li>
              ))}
            </ul>
            <Link to="/portal/ensina" className="btn btn-ghost btn-sm"><BookOpen size={16} aria-hidden="true" />Abrir Boi Ensina</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
