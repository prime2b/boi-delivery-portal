import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { downloadPrivate, fmtSize } from '../../lib/storage';
import { Alert, LoadingRows, PageHead, StateBox } from '../../components/ui';
import Favorite from '../../components/Favorite';
import AskAiButton from '../ia/AskAiButton';

export default function DocumentoDetalhe() {
  const { id = '' } = useParams();
  const uid = useAuth().session?.user.id;
  const qc = useQueryClient();
  const doc = useQuery({
    queryKey: ['portal-document', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('documents')
        .select('id,title,description,meeting_date,document_categories(name),version:document_versions!documents_current_version_fk(id,version,storage_path,file_name,mime,size_bytes,valid_from,requires_read,notes)')
        .eq('id', id).eq('status', 'published').maybeSingle();
      if (error) throw error;
      return data as unknown as { id: string; title: string; description: string | null; meeting_date: string | null; document_categories: { name: string } | null;
        version: { id: string; version: number; storage_path: string; file_name: string; size_bytes: number; valid_from: string; requires_read: boolean; notes: string | null } | null } | null;
    },
  });
  const read = useQuery({
    queryKey: ['doc-read', doc.data?.version?.id, uid],
    enabled: !!doc.data?.version,
    queryFn: async () => { const { data } = await supabase.from('document_reads').select('read_at').eq('document_version_id', doc.data!.version!.id).eq('user_id', uid!).maybeSingle(); return data?.read_at ?? null; },
  });
  const confirm = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('confirm_document_read', { p_version: doc.data!.version!.id }); if (error) throw error; },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['doc-read'] }); await qc.invalidateQueries({ queryKey: ['my-document-reads'] }); },
  });
  const dl = useMutation({ mutationFn: () => downloadPrivate('documents', doc.data!.version!.storage_path, doc.data!.version!.file_name, { type: 'document_version', id: doc.data!.version!.id }) });

  if (doc.isPending) return <div className="card"><LoadingRows /></div>;
  if (doc.error) return <div className="card"><StateBox kind="error" title="Não foi possível carregar" text="Tente novamente em instantes." /></div>;
  if (!doc.data || !doc.data.version) return <div className="card"><StateBox kind="forbidden" title="Documento indisponível" text="Este documento não existe ou não está liberado para você." /></div>;
  const d = doc.data; const v = d.version!;
  return (
    <>
      <PageHead title={d.title} crumbs={[{ to: '/portal/documentos', label: 'Documentos' }, { label: d.title }]} actions={<><AskAiButton type="document" id={d.id} /><Favorite type="document" id={d.id} label={d.title} /></>} />
      <div className="layout-main-aside">
        <section className="card card-pad stack">
          {d.description && <p>{d.description}</p>}
          <dl className="grid grid-2" style={{ margin: 0 }}>
            <div><dt className="xs muted">Categoria</dt><dd style={{ margin: 0 }}>{d.document_categories?.name ?? '—'}</dd></div>
            {d.meeting_date && <div><dt className="xs muted">Data da reunião</dt><dd style={{ margin: 0 }}>{fmtDate(d.meeting_date)}</dd></div>}
            <div><dt className="xs muted">Versão vigente</dt><dd style={{ margin: 0 }}>v{v.version} · desde {fmtDate(v.valid_from)}</dd></div>
            <div><dt className="xs muted">Arquivo</dt><dd style={{ margin: 0 }}>{v.file_name} · {fmtSize(v.size_bytes)}</dd></div>
          </dl>
          {v.notes && <Alert tone="info" title="Nesta versão:">{v.notes}</Alert>}
          {dl.error && <Alert tone="danger">{friendlyError(dl.error)}</Alert>}
          <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => dl.mutate()} disabled={dl.isPending}><Download size={16} aria-hidden="true" />Baixar arquivo</button>
        </section>
        <aside className="card card-pad stack-sm" aria-labelledby="leitura-t">
          <h2 id="leitura-t" style={{ fontSize: 'var(--text-md)' }}>Confirmação de leitura</h2>
          {!v.requires_read && <p className="small muted">Leitura opcional para esta versão.</p>}
          {read.data ? <Alert tone="success" title="Leitura confirmada">em {fmtDateTime(read.data)} (versão {v.version}).</Alert> : (
            <>
              {v.requires_read && <Alert tone="warning">Leitura obrigatória da versão {v.version}.</Alert>}
              {confirm.error && <Alert tone="danger">{friendlyError(confirm.error)}</Alert>}
              <button className="btn btn-secondary" onClick={() => confirm.mutate()} disabled={confirm.isPending}><CheckCircle2 size={16} aria-hidden="true" />Confirmo que li esta versão</button>
            </>
          )}
          <p className="xs muted">Registro por usuário e versão. Não equivale a assinatura digital.</p>
        </aside>
      </div>
    </>
  );
}
