import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDate } from '../../../lib/format';
import { Alert, Modal, PageHead, QueryState, StatusBadge } from '../../../components/ui';

export default function AdminMarketing() {
  const auth = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', audience_type: 'B2C' });
  const list = useQuery({
    queryKey: ['admin-campaigns'],
    queryFn: async () => { const { data, error } = await supabase.from('campaigns').select('id,title,audience_type,status,starts_at,ends_at,campaign_assets(count)').order('updated_at', { ascending: false }); if (error) throw error; return data as unknown as { id: string; title: string; audience_type: string; status: string; starts_at: string; ends_at: string | null; campaign_assets: { count: number }[] }[]; },
  });
  const create = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.from('campaigns').insert({ title: f.title.trim(), audience_type: f.audience_type }).select('id').single(); if (error) throw error; return data.id; },
    onSuccess: (id) => nav(`/admin/marketing/${id}`),
  });
  return (
    <>
      <PageHead title="Central de Marketing" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Marketing' }]} desc="Campanhas oficiais com peças, vigência e audiência. Publicação manual."
        actions={auth.can('content.edit') && <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Nova campanha</button>} />
      <div className="card">
        <QueryState isPending={list.isPending} error={list.error} onRetry={() => list.refetch()} empty={(list.data ?? []).length === 0} emptyTitle="Nenhuma campanha" emptyText="Crie a primeira campanha oficial.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Campanhas">
            <table>
              <caption className="sr-only">Campanhas</caption>
              <thead><tr><th scope="col">Campanha</th><th scope="col">Público</th><th scope="col">Status</th><th scope="col">Peças</th><th scope="col">Vigência</th></tr></thead>
              <tbody>{(list.data ?? []).map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/admin/marketing/${c.id}`} style={{ fontWeight: 600 }}>{c.title}</Link></td>
                  <td>{c.audience_type === 'institucional' ? 'Institucional' : c.audience_type}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>{c.campaign_assets[0]?.count ?? 0}</td>
                  <td className="small">{fmtDate(c.starts_at)} → {c.ends_at ? fmtDate(c.ends_at) : 'sem fim'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Nova campanha">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (f.title.trim().length >= 2) create.mutate(); }}>
          {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
          <div className="field"><label htmlFor="nc-t">Título</label><input id="nc-t" className="input" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="field"><label htmlFor="nc-a">Público</label><select id="nc-a" className="select" value={f.audience_type} onChange={(e) => setF({ ...f, audience_type: e.target.value })}><option value="B2C">B2C (consumidor)</option><option value="B2B">B2B (estabelecimentos)</option><option value="institucional">Institucional / franquia</option></select></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={f.title.trim().length < 2 || create.isPending}>Criar</button></div>
        </form>
      </Modal>
    </>
  );
}
