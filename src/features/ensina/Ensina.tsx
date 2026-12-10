import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, Lock } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { PageHead, Progress, QueryState } from '../../components/ui';
import { useSignedUrl } from '../home/useSignedUrl';
import { courseStats, fetchCatalog, fetchMyLearning, prereqsMet, type CourseCard } from './api';

function Cover({ c }: { c: CourseCard }) {
  const url = useSignedUrl('lesson-media', c.cover_path);
  return url.data ? <img className="thumb thumb-wide" src={url.data} alt="" loading="lazy" /> : <div className="thumb thumb-wide" style={{ display: 'grid', placeItems: 'center', background: 'var(--cream)', color: 'var(--brand-primary)' }}><BookOpen size={36} aria-hidden="true" /></div>;
}

export default function Ensina() {
  const uid = useAuth().session?.user.id;
  const [track, setTrack] = useState('');
  const catalog = useQuery({ queryKey: ['catalog', uid], queryFn: fetchCatalog });
  const learning = useQuery({ queryKey: ['my-learning', uid], enabled: !!uid, queryFn: () => fetchMyLearning(uid!) });
  const tracks = useMemo(() => [...new Set((catalog.data ?? []).map((c) => c.track).filter(Boolean))] as string[], [catalog.data]);
  const list = (catalog.data ?? []).filter((c) => !track || c.track === track);

  return (
    <>
      <PageHead title="Boi Ensina" desc="Cursos e trilhas oficiais da rede. Seu progresso é salvo automaticamente." />
      <div className="stack">
        {tracks.length > 0 && (
          <div className="chips" role="group" aria-label="Filtrar por trilha">
            <button className="chip" aria-pressed={!track} onClick={() => setTrack('')}>Todas</button>
            {tracks.map((t) => <button key={t} className="chip" aria-pressed={track === t} onClick={() => setTrack(t)}>{t}</button>)}
          </div>
        )}
        <div className="card" style={{ background: 'transparent', border: 0, boxShadow: 'none' }}>
          <QueryState isPending={catalog.isPending} error={catalog.error} onRetry={() => catalog.refetch()} empty={list.length === 0} emptyTitle="Nenhum curso disponível" emptyText="Quando a franqueadora publicar cursos para você, eles aparecem aqui.">
            <div className="grid grid-auto">
              {list.map((c) => {
                const s = courseStats(c, learning.data);
                const locked = !prereqsMet(c, learning.data);
                return (
                  <article key={c.id} className="card media-card" aria-labelledby={`curso-${c.id}`}>
                    <Cover c={c} />
                    <div className="card-body">
                      <div className="row" style={{ gap: 6 }}>
                        {c.track && <span className="badge">{c.track}</span>}
                        {c.required && <span className="badge badge-warning">Obrigatório</span>}
                        {s.cert && <span className="badge badge-success"><Award size={12} aria-hidden="true" />Concluído</span>}
                        {locked && <span className="badge"><Lock size={12} aria-hidden="true" />Pré-requisito</span>}
                      </div>
                      <h3 id={`curso-${c.id}`} style={{ fontSize: 'var(--text-md)' }}><Link to={`/portal/ensina/${c.id}`}>{c.title}</Link></h3>
                      <Progress value={s.pct} label={`Progresso em ${c.title}`} />
                      <p className="xs muted">{s.done} de {s.total} aulas</p>
                      <Link to={`/portal/ensina/${c.id}`} className="btn btn-secondary btn-sm" style={{ marginTop: 'auto', alignSelf: 'flex-start' }}>{s.cert ? 'Rever' : s.done ? 'Continuar' : 'Começar'}</Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </QueryState>
        </div>
      </div>
    </>
  );
}
