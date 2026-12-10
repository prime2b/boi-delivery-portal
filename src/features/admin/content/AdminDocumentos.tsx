import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, Modal, PageHead, QueryState, StatusBadge } from '../../../components/ui';

type Doc = { id: string; title: string; status: string; updated_at: string; document_categories: { name: string } | null; version: { version: number; requires_read: boolean } | null };

export default function AdminDocumentos() {
  const auth = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const list = useQuery({
    queryKey: ['admin-documents'],
    queryFn: async () => {
      const { data, error } = await supabase.from('documents').select('id,title,status,updated_at,document_categories(name),version:document_versions!documents_current_version_fk(version,requires_read)').order('updated_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Doc[];
    },
  });
  const cats = useQuery({ queryKey: ['document-categories'], queryFn: async () => (await supabase.from('document_categories').select('id,name').order('position')).data ?? [] });
  const create = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.from('documents').insert({ title: title.trim(), category_id: category || null }).select('id').single(); if (error) throw error; return data.id; },
    onSuccess: (id) => nav(`/admin/documentos/${id}`),
  });
  const rows = (list.data ?? []).filter((d) => !status || d.status === status);
  return (
    <>
      <PageHead title="Documentos" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Documentos' }]} desc="Biblioteca oficial com versões imutáveis, vigência, audiência e confirmação de leitura."
        actions={auth.can('content.edit') && <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Novo documento</button>} />
      <div className="card">
        <div className="card-body row">
          <label htmlFor="d-st" className="small">Status</label>
          <select id="d-st" className="select" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos</option><option value="draft">Rascunho</option><option value="published">Publicado</option><option value="archived">Arquivado</option></select>
        </div>
        <QueryState isPending={list.isPending} error={list.error} onRetry={() => list.refetch()} empty={rows.length === 0} emptyTitle="Nenhum documento" emptyText="Cadastre o primeiro documento oficial.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Documentos">
            <table>
              <caption className="sr-only">Documentos</caption>
              <thead><tr><th scope="col">Documento</th><th scope="col">Categoria</th><th scope="col">Status</th><th scope="col">Versão vigente</th><th scope="col">Atualizado</th></tr></thead>
              <tbody>{rows.map((d) => (
                <tr key={d.id}>
                  <td><Link to={`/admin/documentos/${d.id}`} style={{ fontWeight: 600 }}>{d.title}</Link></td>
                  <td>{d.document_categories?.name ?? '—'}</td>
                  <td><StatusBadge status={d.status} /></td>
                  <td>{d.version ? <>v{d.version.version}{d.version.requires_read && <span className="badge badge-warning" style={{ marginLeft: 6 }}>leitura obrigatória</span>}</> : <span className="muted small">sem versão</span>}</td>
                  <td className="small">{fmtDateTime(d.updated_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Novo documento" description="Depois de criar, envie o arquivo, defina a audiência e publique.">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2) create.mutate(); }}>
          {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
          <div className="field"><label htmlFor="nd-t">Título</label><input id="nd-t" className="input" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="field"><label htmlFor="nd-c">Categoria</label><select id="nd-c" className="select" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Sem categoria</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={title.trim().length < 2 || create.isPending}>Criar</button></div>
        </form>
      </Modal>
    </>
  );
}
