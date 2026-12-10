import { useState } from 'react';
import { CheckCircle2, Circle, FileText, PlayCircle, Star } from 'lucide-react';
import { courses } from '../data/demo';
import { Alert, PageHead, Progress } from '../components/ui';

const lessons = ['Por que prospectar com método', 'Mapeando estabelecimentos do território', 'Preparando a primeira visita', 'Apresentando a plataforma', 'Objeções frequentes', 'Credenciamento passo a passo', 'Acompanhamento pós-visita', 'Avaliação do curso'];

export default function Ensina() {
  const [open, setOpen] = useState<string | null>(null);
  const [track, setTrack] = useState('Todas');
  const course = courses.find((c) => c.id === open);
  const tracks = ['Todas', ...Array.from(new Set(courses.map((c) => c.track)))];

  if (course) {
    return (
      <>
        <PageHead title={course.title} crumbs={[{ to: '/portal/ensina', label: 'Boi Ensina' }, { label: course.title }]} actions={<button className="btn btn-secondary" onClick={() => setOpen(null)}>Voltar ao catálogo</button>} />
        <div className="layout-main-aside">
          <div className="stack">
            <div className="player">
              <img src={course.image} alt="" />
              <div>
                <PlayCircle size={56} aria-hidden="true" />
                <p style={{ fontWeight: 700, marginTop: 8 }}>Aula {course.done + 1}: {lessons[course.done] ?? lessons[0]}</p>
                <p className="xs" style={{ opacity: 0.85 }}>Player ilustrativo · provedor de vídeo (Mux ou Cloudflare Stream) a definir</p>
              </div>
            </div>
            <div className="card card-pad stack-sm">
              <h2 style={{ fontSize: 'var(--text-lg)' }}>Sobre esta aula</h2>
              <p className="small muted">Conteúdo fictício para demonstração do layout. Legendas e transcrição aparecerão aqui quando disponíveis.</p>
              <div className="row"><button className="btn btn-secondary btn-sm"><FileText size={14} aria-hidden="true" />Material complementar</button><button className="btn btn-ghost btn-sm">Perguntar ao tutor Boi IA</button></div>
            </div>
          </div>
          <aside className="card">
            <div className="card-head"><h2 style={{ fontSize: 'var(--text-md)' }}>Aulas</h2><span className="xs muted">{course.done}/{course.lessons}</span></div>
            <div className="card-body" style={{ paddingTop: 8 }}>
              <Progress value={Math.round((course.done / course.lessons) * 100)} label={`Progresso em ${course.title}`} />
              <ol className="list-plain" style={{ marginTop: 8 }}>
                {lessons.slice(0, course.lessons).map((l, i) => (
                  <li key={l} aria-current={i === course.done ? 'step' : undefined} style={i === course.done ? { fontWeight: 700 } : undefined}>
                    {i < course.done ? <CheckCircle2 size={16} aria-label="concluída" style={{ color: 'var(--success)', flex: 'none' }} /> : <Circle size={16} aria-label="não concluída" style={{ color: 'var(--text-muted)', flex: 'none' }} />}
                    <span>{i + 1}. {l}</span>
                  </li>
                ))}
              </ol>
              <Alert tone="info">Avaliação com correção no servidor; certificado emitido só após os critérios serem verificados.</Alert>
            </div>
          </aside>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead title="Boi Ensina" desc="Cursos e trilhas oficiais da rede. Seu progresso é salvo automaticamente." />
      <div className="stack">
        <div className="chips" role="group" aria-label="Filtrar por trilha">
          {tracks.map((t) => <button key={t} className="chip" aria-pressed={track === t} onClick={() => setTrack(t)}>{t}</button>)}
        </div>
        <div className="grid grid-auto">
          {courses.filter((c) => track === 'Todas' || c.track === track).map((c) => {
            const pct = Math.round((c.done / c.lessons) * 100);
            return (
              <article key={c.id} className="card media-card" aria-labelledby={`curso-${c.id}`}>
                <img className="thumb thumb-wide" src={c.image} alt="" loading="lazy" />
                <div className="card-body">
                  <div className="row" style={{ gap: 6 }}>
                    <span className="badge">{c.track}</span>
                    {c.required && <span className="badge badge-warning">Obrigatório</span>}
                    {pct === 100 && <span className="badge badge-success"><Star size={12} aria-hidden="true" />Concluído</span>}
                  </div>
                  <h3 id={`curso-${c.id}`} style={{ fontSize: 'var(--text-md)' }}>{c.title}</h3>
                  <Progress value={pct} label={`Progresso em ${c.title}`} />
                  <p className="xs muted">{c.done} de {c.lessons} aulas</p>
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: 'auto', alignSelf: 'flex-start' }} onClick={() => setOpen(c.id)}>{c.done === 0 ? 'Começar' : pct === 100 ? 'Rever' : 'Continuar'}</button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
}
