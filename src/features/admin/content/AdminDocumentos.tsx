import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDate, fmtDateTime, todaySP } from '../../../lib/format';
import { saveAudience } from '../../../components/AudienceEditor';
import { Alert, Modal, PageHead, QueryState, StatusBadge } from '../../../components/ui';

export const ATA = 'Ata de reunião';
type Doc = { id: string; title: string; meeting_date: string | null; status: string; updated_at: string; document_categories: { name: string } | null; version: { version: number; requires_read: boolean } | null };

export default function AdminDocumentos() {
  const auth = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [meetingDate, setMeetingDate] = useState(todaySP());
  const [withWho, setWithWho] = useState('all');   // 'all' = toda a rede, ou o id de uma franquia
  const list = useQuery({
    queryKey: ['admin-documents'],
    queryFn: async () => {
      const { data, error } = await supabase.from('documents').select('id,title,meeting_date,status,updated_at,document_categories(name),version:document_versions!documents_current_version_fk(version,requires_read)').order('updated_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Doc[];
    },
  });
  const cats = useQuery({ queryKey: ['document-categories'], queryFn: async () => (await supabase.from('document_categories').select('id,name').order('position')).data ?? [] });
  const franchises = useQuery({ queryKey: ['franchises-pick'], queryFn: async () => (await supabase.from('franchises').select('id,name').order('name')).data ?? [] });
  const isAta = (cats.data ?? []).find((c) => c.id === category)?.name === ATA;
  const create = useMutation({
    mutationFn: async () => {
      // Ata: título sugerido (data + franquia) quando em branco; a audiência já nasce definida (a franquia escolhida ou toda a rede).
      const fr = (franchises.data ?? []).find((f) => f.id === withWho);
      const t = title.trim() || `Ata de reunião – ${fmtDate(meetingDate)}${fr ? ` – ${fr.name}` : ''}`;
      const { data, error } = await supabase.from('documents').insert({ title: t, category_id: category || null, ...(isAta ? { meeting_date: meetingDate } : {}) }).select('id').single(); if (error) throw error;
      if (isAta) await saveAudience('document', data.id, withWho === 'all' ? { kind: 'all', targets: [] } : { kind: 'franchise', targets: [withWho] });
      return data.id;
    },
    onSuccess: (id) => nav(`/admin/documentos/${id}`),
  });
  const canCreate = isAta ? !!meetingDate : title.trim().length >= 2;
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
              <thead><tr><th scope="col">Documento</th><th scope="col">Categoria</th><th scope="col">Reunião</th><th scope="col">Status</th><th scope="col">Versão vigente</th><th scope="col">Atualizado</th></tr></thead>
              <tbody>{rows.map((d) => (
                <tr key={d.id}>
                  <td><Link to={`/admin/documentos/${d.id}`} style={{ fontWeight: 600 }}>{d.title}</Link></td>
                  <td>{d.document_categories?.name ?? '—'}</td>
                  <td className="small">{d.meeting_date ? fmtDate(d.meeting_date) : '—'}</td>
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
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (canCreate) create.mutate(); }}>
          {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
          <div className="field"><label htmlFor="nd-t">Título{isAta ? ' (opcional: sugerimos data e franquia)' : ''}</label><input id="nd-t" className="input" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="field"><label htmlFor="nd-c">Categoria</label><select id="nd-c" className="select" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Sem categoria</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          {isAta && (
            <>
              <div className="field"><label htmlFor="nd-dr">Data da reunião</label><input id="nd-dr" type="date" className="input" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} /></div>
              <div className="field"><label htmlFor="nd-fr">Reunião com</label>
                <select id="nd-fr" className="select" value={withWho} onChange={(e) => setWithWho(e.target.value)}><option value="all">Toda a rede de franquias</option>{(franchises.data ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
                <span className="hint">Só os membros dessa franquia (ou da rede toda) veem a ata. Depois de criar, envie o arquivo da ata (PDF ou Word) e publique.</span></div>
            </>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={!canCreate || create.isPending}>Criar</button></div>
        </form>
      </Modal>
    </>
  );
}
