import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { fmtSize } from '../../../lib/storage';
import { Alert, LoadingRows, Modal, PageHead, StateBox, StatusBadge } from '../../../components/ui';
import AudienceEditor, { describeAudience, loadAudience, saveAudience, type AudienceValue } from '../../../components/AudienceEditor';
import { GALLERY_COLUMNS, Thumb, type GalleryItem } from '../../galeria/Galeria';
import { CATEGORIES, KIND_LABEL } from '../../galeria/shared';
import { parseTags } from './AdminGaleria';
import { useSignedUrl } from '../../home/useSignedUrl';
import '../../../styles/galeria.css';

type Row = GalleryItem & { status: string; scan_status: string; created_at: string };

export default function AdminGaleriaItem() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const auth = useAuth();
  const canEdit = auth.can('content.edit');
  const canPublish = auth.can('content.publish');
  const [f, setF] = useState({ title: '', description: '', category: 'outros', format: '', tags: '' });
  const [aud, setAud] = useState<AudienceValue>({ kind: 'all', targets: [] });
  const [msg, setMsg] = useState('');
  const [del, setDel] = useState(false);
  const q = useQuery({
    queryKey: ['admin-gallery', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('gallery_items').select(`${GALLERY_COLUMNS},status,scan_status,created_at`).eq('id', id).maybeSingle();
      if (error) throw error;
      return data ? { item: data as Row, audience: await loadAudience('gallery_item', id) } : null;
    },
  });
  const [synced, setSynced] = useState<unknown>(null);
  if (q.data && q.data !== synced) {
    setSynced(q.data);
    const i = q.data.item;
    setF({ title: i.title, description: i.description ?? '', category: i.category, format: i.format ?? '', tags: i.tags.join(', ') });
    setAud(q.data.audience);
  }
  const file = useSignedUrl('gallery', q.data?.item.kind === 'video' ? q.data.item.storage_path : null);
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['admin-gallery'] }); await qc.invalidateQueries({ queryKey: ['portal-gallery'] }); };

  const save = useMutation({
    mutationFn: async () => {
      if (f.title.trim().length < 2) throw new Error('Dê um título ao item.');
      const { error } = await supabase.from('gallery_items').update({ title: f.title.trim(), description: f.description.trim() || null, category: f.category, format: f.format.trim() || null, tags: parseTags(f.tags) }).eq('id', id);
      if (error) throw error;
      await saveAudience('gallery_item', id, aud);
    },
    onSuccess: async () => { setMsg('Alterações salvas.'); await inv(); },
  });
  const publish = useMutation({
    mutationFn: async () => { await save.mutateAsync(); const { error } = await supabase.rpc('publish_gallery_item', { p_item: id }); if (error) throw error; },
    onSuccess: async () => { setMsg('Publicado: as franquias da audiência já veem este item na galeria.'); await inv(); },
  });
  const archive = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('archive_gallery_item', { p_item: id }); if (error) throw error; },
    onSuccess: async () => { setMsg('Item arquivado: saiu da galeria das franquias.'); await inv(); },
  });
  const remove = useMutation({
    mutationFn: async () => {
      const i = q.data!.item;
      const { error } = await supabase.from('gallery_items').delete().eq('id', id); if (error) throw error;
      await supabase.storage.from('gallery').remove([i.storage_path, ...(i.poster_path ? [i.poster_path] : [])]);
    },
    onSuccess: async () => { await inv(); nav('/admin/galeria'); },
  });

  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (!q.data) return <div className="card"><StateBox kind="empty" title="Item não encontrado" text="Ele pode ter sido excluído." /></div>;
  const i = q.data.item;
  const err = save.error ?? publish.error ?? archive.error ?? remove.error;
  return (
    <>
      <PageHead title={i.title} crumbs={[{ to: '/admin/galeria', label: 'Galeria' }, { label: i.title }]}
        actions={<><StatusBadge status={i.status} />
          {canPublish && i.status !== 'published' && <button className="btn btn-primary btn-sm" disabled={publish.isPending} onClick={() => { setMsg(''); publish.mutate(); }}>{i.status === 'archived' ? 'Publicar de novo' : 'Publicar'}</button>}
          {canPublish && i.status === 'published' && <button className="btn btn-secondary btn-sm" onClick={() => { setMsg(''); archive.mutate(); }}>Arquivar</button>}</>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      {msg && !err && <div style={{ marginBottom: 12 }}><Alert tone="success">{msg}</Alert></div>}
      <div className="layout-main-aside">
        <div className="stack">
          <section className="card card-pad stack" aria-labelledby="gi-dados">
            <h2 id="gi-dados" style={{ fontSize: 'var(--text-md)' }}>Dados do item</h2>
            <div className="field"><label htmlFor="gi-t">Título</label><input id="gi-t" className="input" maxLength={120} value={f.title} disabled={!canEdit} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
            <div className="grid grid-2">
              <div className="field"><label htmlFor="gi-c">Categoria</label><select id="gi-c" className="select" value={f.category} disabled={!canEdit} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
              <div className="field"><label htmlFor="gi-f">Formato</label><input id="gi-f" className="input" maxLength={60} value={f.format} disabled={!canEdit} onChange={(e) => setF({ ...f, format: e.target.value })} /></div>
            </div>
            <div className="field"><label htmlFor="gi-g">Etiquetas (vírgula, até 8)</label><input id="gi-g" className="input" value={f.tags} disabled={!canEdit} onChange={(e) => setF({ ...f, tags: e.target.value })} /></div>
            <div className="field"><label htmlFor="gi-d">Descrição / como usar</label><textarea id="gi-d" className="textarea" rows={4} maxLength={1500} value={f.description} disabled={!canEdit} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          </section>
          <AudienceEditor value={aud} onChange={setAud} disabled={!canEdit} />
          {canEdit && <div className="row" style={{ justifyContent: 'space-between' }}>
            {i.status !== 'published' ? <button className="btn btn-ghost" onClick={() => setDel(true)}>Excluir item</button> : <span className="xs muted">Arquive o item para poder excluí-lo.</span>}
            <button className="btn btn-primary" disabled={save.isPending} onClick={() => { setMsg(''); save.mutate(); }}>Salvar</button>
          </div>}
        </div>
        <aside className="stack">
          <section className="card" aria-label="Prévia">
            <div style={{ maxHeight: 380, overflow: 'hidden' }}>
              {i.kind === 'video' && file.data ? <video controls preload="metadata" src={file.data} style={{ width: '100%', display: 'block' }} aria-label={`Vídeo: ${i.title}`} /> : <Thumb item={i} />}
            </div>
            <div className="card-body stack-sm small">
              <div><span className="muted">Tipo:</span> {KIND_LABEL[i.kind]}</div>
              <div style={{ overflowWrap: 'anywhere' }}><span className="muted">Arquivo:</span> {i.file_name} · {fmtSize(i.size_bytes)}</div>
              <div><span className="muted">Audiência:</span> {describeAudience(q.data.audience)}</div>
              <div><span className="muted">Criado em:</span> {fmtDateTime(i.created_at)}</div>
              {i.published_at && <div><span className="muted">Publicado em:</span> {fmtDateTime(i.published_at)}</div>}
              <div><span className="muted">Verificação de vírus:</span> {i.scan_status === 'not_configured' ? 'não configurada' : i.scan_status}</div>
            </div>
          </section>
        </aside>
      </div>
      <Modal open={del} onOpenChange={setDel} title="Excluir item?" description="O arquivo é apagado do armazenamento. Esta ação não pode ser desfeita.">
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={() => setDel(false)}>Cancelar</button>
          <button className="btn btn-danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Excluir definitivamente</button>
        </div>
      </Modal>
    </>
  );
}
