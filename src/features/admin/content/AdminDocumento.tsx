import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDate, fmtDateTime, todaySP } from '../../../lib/format';
import { downloadPrivate, fmtSize, uploadPrivate } from '../../../lib/storage';
import { Alert, LoadingRows, PageHead, StateBox, StatusBadge } from '../../../components/ui';
import AudienceEditor, { loadAudience, saveAudience, type AudienceValue } from '../../../components/AudienceEditor';

const MIMES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'];
type Version = { id: string; version: number; storage_path: string; file_name: string; size_bytes: number; valid_from: string; requires_read: boolean; notes: string | null; scan_status: string; created_at: string };

export default function AdminDocumento() {
  const { id = '' } = useParams();
  const auth = useAuth();
  const qc = useQueryClient();
  const canEdit = auth.can('content.edit');
  const canPublish = auth.can('content.publish');
  const doc = useQuery({
    queryKey: ['admin-document', id],
    queryFn: async () => {
      const [d, v] = await Promise.all([
        supabase.from('documents').select('id,title,description,category_id,meeting_date,status,current_version_id').eq('id', id).maybeSingle(),
        supabase.from('document_versions').select('id,version,storage_path,file_name,size_bytes,valid_from,requires_read,notes,scan_status,created_at').eq('document_id', id).order('version', { ascending: false }),
      ]);
      if (d.error) throw d.error;
      if (v.error) throw v.error;
      return { doc: d.data, versions: v.data as Version[], audience: d.data ? await loadAudience('document', id) : undefined };
    },
  });
  const cats = useQuery({ queryKey: ['document-categories'], queryFn: async () => (await supabase.from('document_categories').select('id,name').order('position')).data ?? [] });
  const stats = useQuery({
    queryKey: ['document-stats', id], enabled: !!doc.data?.doc?.current_version_id,
    queryFn: async () => { const { data, error } = await supabase.rpc('document_read_stats', { p_document: id }); if (error) throw error; return data; },
  });
  const [meta, setMeta] = useState({ title: '', description: '', category_id: '', meeting_date: '' });
  const isAta = (cats.data ?? []).find((c) => c.id === meta.category_id)?.name === 'Ata de reunião';
  const [aud, setAud] = useState<AudienceValue>({ kind: 'all', targets: [] });
  const [file, setFile] = useState<File | null>(null);
  const [nv, setNv] = useState({ valid_from: todaySP(), requires_read: false, notes: '' });
  const [msg, setMsg] = useState('');
  // Sincroniza o formulário quando chegam dados novos do servidor (ajuste de estado durante a renderização).
  const [synced, setSynced] = useState<unknown>(null);
  if (doc.data && doc.data !== synced) {
    setSynced(doc.data);
    if (doc.data?.doc) setMeta({ title: doc.data.doc.title, description: doc.data.doc.description ?? '', category_id: doc.data.doc.category_id ?? '', meeting_date: doc.data.doc.meeting_date ?? '' });
    if (doc.data?.audience) setAud(doc.data.audience);
  }
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['admin-document', id] }); await qc.invalidateQueries({ queryKey: ['admin-documents'] }); await qc.invalidateQueries({ queryKey: ['document-stats', id] }); };

  const saveMeta = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('documents').update({ title: meta.title.trim(), description: meta.description.trim() || null, category_id: meta.category_id || null, meeting_date: isAta && meta.meeting_date ? meta.meeting_date : null }).eq('id', id);
      if (error) throw error;
      await saveAudience('document', id, aud);
    },
    onSuccess: async () => { setMsg('Dados e audiência salvos.'); await inv(); },
  });
  const addVersion = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Escolha o arquivo.');
      if (!MIMES.includes(file.type)) throw new Error('Tipo não permitido: use PDF, imagem, Word, Excel ou PowerPoint.');
      if (file.size > 50 * 1024 * 1024) throw new Error('Arquivo acima de 50 MB.');
      const path = await uploadPrivate('documents', id, file);
      const { error } = await supabase.rpc('add_document_version', { p_document: id, p_path: path, p_file_name: file.name, p_mime: file.type, p_size: file.size,
        p_valid_from: nv.valid_from, p_requires_read: nv.requires_read, p_notes: nv.notes.trim() || undefined });
      if (error) throw error;
    },
    onSuccess: async () => { setFile(null); setNv({ ...nv, notes: '', requires_read: false }); setMsg('Nova versão registrada (ainda não vigente).'); await inv(); },
  });
  const publish = useMutation({
    mutationFn: async (versionId: string) => { const { error } = await supabase.rpc('publish_document', { p_document: id, p_version: versionId }); if (error) throw error; },
    onSuccess: async () => { setMsg('Versão publicada como vigente. A audiência foi notificada.'); await inv(); },
  });
  const setStatus = useMutation({
    mutationFn: async (s: 'archived' | 'published') => { const { error } = await supabase.rpc('set_document_status', { p_document: id, p_status: s }); if (error) throw error; },
    onSuccess: inv,
  });
  const dl = useMutation({ mutationFn: (v: Version) => downloadPrivate('documents', v.storage_path, v.file_name) });

  if (doc.isPending) return <div className="card"><LoadingRows /></div>;
  if (!doc.data?.doc) return <div className="card"><StateBox kind="empty" title="Documento não encontrado" text="Ele pode ter sido removido." /></div>;
  const d = doc.data.doc;
  const err = saveMeta.error ?? addVersion.error ?? publish.error ?? setStatus.error ?? dl.error;
  const current = stats.data?.[0];
  return (
    <>
      <PageHead title={d.title} crumbs={[{ to: '/admin/documentos', label: 'Documentos' }, { label: d.title }]}
        actions={<><StatusBadge status={d.status} />{canPublish && d.status !== 'archived' && <button className="btn btn-ghost btn-sm" onClick={() => setStatus.mutate('archived')}>Arquivar</button>}
          {canPublish && d.status === 'archived' && d.current_version_id && <button className="btn btn-secondary btn-sm" onClick={() => setStatus.mutate('published')}>Reativar</button>}</>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      {msg && !err && <div style={{ marginBottom: 12 }}><Alert tone="success">{msg}</Alert></div>}
      <div className="layout-split">
        <div className="stack">
          <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); saveMeta.mutate(); }}>
            <h2 style={{ fontSize: 'var(--text-md)' }}>Dados e audiência</h2>
            <fieldset disabled={!canEdit} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
              <div className="field"><label htmlFor="ad-t">Título</label><input id="ad-t" className="input" maxLength={160} value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></div>
              <div className="field"><label htmlFor="ad-d">Descrição</label><textarea id="ad-d" className="textarea" maxLength={1000} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
              <div className="field"><label htmlFor="ad-c">Categoria</label><select id="ad-c" className="select" value={meta.category_id} onChange={(e) => setMeta({ ...meta, category_id: e.target.value })}><option value="">Sem categoria</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
              {isAta && <div className="field"><label htmlFor="ad-dr">Data da reunião</label><input id="ad-dr" type="date" className="input" value={meta.meeting_date} onChange={(e) => setMeta({ ...meta, meeting_date: e.target.value })} /></div>}
              <AudienceEditor value={aud} onChange={setAud} />
              <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={saveMeta.isPending}>Salvar</button>
            </fieldset>
          </form>
          {canEdit && d.status !== 'archived' && (
            <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); addVersion.mutate(); }}>
              <h2 style={{ fontSize: 'var(--text-md)' }}>Nova versão</h2>
              <div className="field"><label htmlFor="nv-f">Arquivo (PDF, imagem, Word, Excel ou PowerPoint até 50 MB)</label><input id="nv-f" type="file" className="input" style={{ paddingTop: 10 }} accept={MIMES.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
              <div className="form-grid">
                <div className="field"><label htmlFor="nv-v">Vigente a partir de</label><input id="nv-v" type="date" className="input" value={nv.valid_from} onChange={(e) => setNv({ ...nv, valid_from: e.target.value })} /></div>
                <label className="toggle" style={{ alignSelf: 'end', minHeight: 44 }}><input type="checkbox" checked={nv.requires_read} onChange={(e) => setNv({ ...nv, requires_read: e.target.checked })} />Exigir confirmação de leitura</label>
              </div>
              <div className="field"><label htmlFor="nv-n">O que mudou (opcional)</label><input id="nv-n" className="input" maxLength={500} value={nv.notes} onChange={(e) => setNv({ ...nv, notes: e.target.value })} /></div>
              <button className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} disabled={!file || addVersion.isPending}><Upload size={16} aria-hidden="true" />{addVersion.isPending ? 'Enviando…' : 'Enviar versão'}</button>
            </form>
          )}
        </div>
        <div className="stack">
          <section className="card" aria-labelledby="ver-t">
            <div className="card-head"><h2 id="ver-t" style={{ fontSize: 'var(--text-md)' }}>Versões (imutáveis)</h2></div>
            {doc.data.versions.length === 0 ? <StateBox kind="empty" title="Nenhuma versão" text="Envie o arquivo para criar a versão 1." /> : (
              <ul className="list-plain" style={{ padding: '0 20px' }}>
                {doc.data.versions.map((v) => (
                  <li key={v.id}>
                    <span className="grow">
                      <strong>v{v.version}</strong> {v.id === d.current_version_id && <span className="badge badge-success">vigente</span>} {v.requires_read && <span className="badge badge-warning">leitura obrigatória</span>}
                      <span className="xs muted" style={{ display: 'block' }}>{v.file_name} · {fmtSize(v.size_bytes)} · desde {fmtDate(v.valid_from)} · enviada {fmtDateTime(v.created_at)}</span>
                      {v.notes && <span className="xs" style={{ display: 'block' }}>{v.notes}</span>}
                      {v.scan_status === 'not_configured' && <span className="xs muted" style={{ display: 'block' }}>Varredura antivírus não configurada (ADR-0006)</span>}
                    </span>
                    <div className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
                      <button className="icon-btn" aria-label={`Baixar versão ${v.version}`} onClick={() => dl.mutate(v)}><Download size={16} aria-hidden="true" /></button>
                      {canPublish && v.id !== d.current_version_id && d.status !== 'archived' && <button className="btn btn-primary btn-sm" disabled={publish.isPending} onClick={() => { setMsg(''); publish.mutate(v.id); }}>Publicar</button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {current && (
            <section className="card card-pad stack-sm" aria-labelledby="lei-t">
              <h2 id="lei-t" style={{ fontSize: 'var(--text-md)' }}>Leituras da versão vigente</h2>
              <p><strong style={{ fontSize: 'var(--text-xl)', fontFamily: 'var(--font-heading)' }}>{current.reads}</strong> de {current.audience} usuários da audiência</p>
              <p className="xs muted">Contagem real (usuários ativos das franquias da audiência).</p>
            </section>
          )}
          {!canPublish && <Alert tone="info">Publicar e arquivar exigem a permissão de publicação (content.publish).</Alert>}
        </div>
      </div>
    </>
  );
}
