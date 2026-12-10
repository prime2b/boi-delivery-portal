import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Route } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { Progress } from '../../components/ui';
import { fetchMyAssignment, fetchOverview } from '../jornada/Jornada';
import { courseStats, fetchCatalog, fetchMyLearning } from '../ensina/api';

export function JourneyCard() {
  const a = useQuery({ queryKey: ['onboarding', 'mine'], queryFn: fetchMyAssignment });
  const steps = useQuery({ queryKey: ['onboarding', 'overview', a.data?.id], enabled: !!a.data, queryFn: () => fetchOverview(a.data!.id) });
  if (!a.data) return null;
  const req = (steps.data ?? []).filter((s) => s.required);
  const done = req.filter((s) => s.status === 'done').length;
  const next = req.find((s) => s.status !== 'done');
  return (
    <section className="card card-pad stack-sm" aria-labelledby="jornada-home">
      <div className="row-between"><h2 id="jornada-home" style={{ fontSize: 'var(--text-md)' }}><Route size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> Minha jornada</h2><span className="small muted">{done} de {req.length}</span></div>
      <Progress value={req.length ? Math.round((done / req.length) * 100) : 0} label="Progresso do onboarding" />
      {a.data.status === 'completed' ? <p className="small">Jornada concluída.</p> : next && <p className="small">Próxima: <strong>{next.title}</strong></p>}
      <Link to="/portal/jornada" className="small">Ver jornada completa</Link>
    </section>
  );
}

export function LearningCard() {
  const uid = useAuth().session?.user.id;
  const catalog = useQuery({ queryKey: ['catalog', uid], queryFn: fetchCatalog });
  const learning = useQuery({ queryKey: ['my-learning', uid], enabled: !!uid, queryFn: () => fetchMyLearning(uid!) });
  const pending = (catalog.data ?? []).map((c) => ({ c, s: courseStats(c, learning.data) })).filter(({ s }) => !s.cert)
    .sort((x, y) => Number(y.c.required) - Number(x.c.required) || y.s.pct - x.s.pct).slice(0, 3);
  if (!catalog.data || pending.length === 0) return null;
  return (
    <section className="card card-pad" aria-labelledby="aprender-home">
      <h2 id="aprender-home" style={{ fontSize: 'var(--text-md)' }}><BookOpen size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> Continue aprendendo</h2>
      <ul className="list-plain">
        {pending.map(({ c, s }) => (
          <li key={c.id} style={{ display: 'block' }}>
            <Link to={`/portal/ensina/${c.id}`} className="small" style={{ fontWeight: 600 }}>{c.title}</Link>
            <span className="xs muted" style={{ display: 'block', margin: '2px 0 6px' }}>{s.done}/{s.total} aulas{c.required ? ' · obrigatório' : ''}</span>
            <Progress value={s.pct} label={`Progresso em ${c.title}`} />
          </li>
        ))}
      </ul>
    </section>
  );
}
