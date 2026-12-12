import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bot, Pin, Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { fmtDateTime } from '../../../lib/format';
import { PageHead, QueryState } from '../../../components/ui';
import Automacao from './Automacao';

export const FEED_STATUS: Record<string, [string, string]> = {
  draft: ['Rascunho', ''], in_review: ['Em revisão', 'badge-info'], changes_requested: ['Ajustes solicitados', 'badge-warning'], approved: ['Aprovado', 'badge-success'],
  scheduled: ['Agendado', 'badge-brand'], published: ['Publicado', 'badge-success'], rejected: ['Rejeitado', 'badge-danger'], archived: ['Arquivado', ''],
};
const TABS = [['fila', 'Fila editorial', ['draft', 'in_review', 'changes_requested', 'approved']], ['agendados', 'Agendados', ['scheduled']], ['publicados', 'Publicados', ['published']], ['encerrados', 'Arquivados e rejeitados', ['archived', 'rejected']]] as const;

type Row = { id: string; status: string; pinned: boolean; origin: string; updated_at: string; publish_at: string | null; published_at: string | null; current: { title: string; version: number } | null; published_version_id: string | null; current_version_id: string | null };

export default function AdminConecta() {
  const auth = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number][0] | 'automacao'>('fila');
  const q = useQuery({
    queryKey: ['admin-feed'],
    queryFn: async () => {
      const { data, error } = await supabase.from('feed_posts').select('id,status,pinned,origin,updated_at,publish_at,published_at,published_version_id,current_version_id,current:feed_post_versions!feed_posts_current_fk(title,version)').order('updated_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Row[];
    },
  });
  const statuses = (TABS.find((t) => t[0] === tab)?.[2] ?? []) as readonly string[];
  const rows = (q.data ?? []).filter((r) => statuses.includes(r.status) || (tab === 'fila' && r.status === 'published' && r.current_version_id !== r.published_version_id));
  return (
    <>
      <PageHead title="Boi Conecta" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Boi Conecta' }]} desc="Feed oficial e unilateral. Toda publicação passa por aprovação humana da versão."
        actions={auth.can('content.edit') && <Link to="/admin/conecta/novo" className="btn btn-primary"><Plus size={16} aria-hidden="true" />Nova publicação</Link>} />
      <div className="tabs" role="tablist" aria-label="Situação">
        {TABS.map(([k, l]) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
        {(auth.can('content.edit') || auth.can('editorial.automate')) && <button role="tab" className="tab" aria-selected={tab === 'automacao'} onClick={() => setTab('automacao')}>Automação</button>}
      </div>
      {tab === 'automacao' ? <Automacao kind="feed_post" /> : <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={rows.length === 0} emptyTitle="Nada por aqui" emptyText="Nenhuma publicação nesta situação.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Publicações">
            <table>
              <caption className="sr-only">Publicações do Boi Conecta</caption>
              <thead><tr><th scope="col">Publicação</th><th scope="col">Situação</th><th scope="col">Data</th></tr></thead>
              <tbody>{rows.map((r) => {
                const [l, t] = FEED_STATUS[r.status] ?? [r.status, ''];
                const pendingEdit = r.status === 'published' && r.current_version_id !== r.published_version_id;
                return (
                  <tr key={r.id}>
                    <td><Link to={`/admin/conecta/${r.id}`} style={{ fontWeight: 600 }}>{r.current?.title ?? '(sem título)'}</Link>
                      <div className="row xs muted" style={{ gap: 6 }}>v{r.current?.version}{r.pinned && <span className="badge badge-brand"><Pin size={10} aria-hidden="true" />fixado</span>}{r.origin === 'ia' && <span className="badge badge-info"><Bot size={10} aria-hidden="true" />IA</span>}</div></td>
                    <td><span className={`badge ${t}`}>{l}</span>{pendingEdit && <div className="xs muted">nova versão em edição</div>}</td>
                    <td className="small">{r.status === 'scheduled' ? `agendado ${fmtDateTime(r.publish_at)}` : r.published_at ? `publicado ${fmtDateTime(r.published_at)}` : `editado ${fmtDateTime(r.updated_at)}`}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </QueryState>
      </div>}
    </>
  );
}
