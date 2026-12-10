import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { Alert, Modal, PageHead, QueryState, StatusBadge } from '../../../components/ui';

export default function AdminEnsina() {
  const auth = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const q = useQuery({
    queryKey: ['admin-courses'],
    queryFn: async () => { const { data, error } = await supabase.from('courses').select('id,title,track,required,status,position,lessons(count),assessments(version,status)').order('position').order('title'); if (error) throw error;
      return data as unknown as { id: string; title: string; track: string | null; required: boolean; status: string; lessons: { count: number }[]; assessments: { version: number; status: string }[] }[]; },
  });
  const create = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.from('courses').insert({ title: title.trim() }).select('id').single(); if (error) throw error; return data.id; },
    onSuccess: (id) => nav(`/admin/ensina/${id}`),
  });
  return (
    <>
      <PageHead title="Boi Ensina" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Boi Ensina' }]} desc="Cursos, aulas, avaliações versionadas, certificados e relatórios."
        actions={auth.can('courses.manage') && <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Novo curso</button>} />
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhum curso" emptyText="Crie o primeiro curso da rede.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Cursos">
            <table>
              <caption className="sr-only">Cursos</caption>
              <thead><tr><th scope="col">Curso</th><th scope="col">Trilha</th><th scope="col">Status</th><th scope="col">Aulas</th><th scope="col">Avaliação</th></tr></thead>
              <tbody>{(q.data ?? []).map((c) => {
                const a = c.assessments.find((x) => x.status === 'published');
                return (
                  <tr key={c.id}>
                    <td><Link to={`/admin/ensina/${c.id}`} style={{ fontWeight: 600 }}>{c.title}</Link>{c.required && <span className="badge badge-warning" style={{ marginLeft: 6 }}>obrigatório</span>}</td>
                    <td>{c.track ?? '—'}</td><td><StatusBadge status={c.status} /></td><td>{c.lessons[0]?.count ?? 0}</td>
                    <td>{a ? `v${a.version}` : <span className="muted small">sem avaliação</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Novo curso">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2) create.mutate(); }}>
          {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
          <div className="field"><label htmlFor="nc-t">Título</label><input id="nc-t" className="input" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={title.trim().length < 2 || create.isPending}>Criar</button></div>
        </form>
      </Modal>
    </>
  );
}
