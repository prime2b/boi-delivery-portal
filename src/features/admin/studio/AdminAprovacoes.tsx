// Painel · fila de aprovação do Studio (/admin/studio/aprovacoes). Decisão humana sobre a versão enviada, vista
// pela prévia renderizada no servidor (marca RASCUNHO). O autor nunca aprova a própria criação (regra no banco).
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MessageSquareWarning, RefreshCw, ShieldOff, XCircle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, QueryState, StateBox } from '../../../components/ui';
import { type ProjectStatus, renderPreview, STATUS_LABEL, studioErrorText } from '../../studio/api';
import '../../studio/studio.css';

type Row = { id: string; title: string; status: ProjectStatus; updated_at: string; owner_id: string; franchise_id: string | null; franchises: { name: string } | null };

export default function AdminAprovacoes() {
  const auth = useAuth();
  const [tab, setTab] = useState<'pending' | 'done'>('pending');
  const [open, setOpen] = useState<Row | null>(null);
  const q = useQuery({
    queryKey: ['studio-review-queue', tab],
    enabled: auth.can('studio.review'),
    queryFn: async () => {
      let qb = supabase.from('studio_projects').select('id,title,status,updated_at,owner_id,franchise_id,franchises(name)');
      qb = tab === 'pending' ? qb.eq('status', 'in_review').order('updated_at', { ascending: true }) : qb.in('status', ['approved', 'changes_requested', 'rejected', 'revoked']).order('updated_at', { ascending: false }).limit(100);
      const { data, error } = await qb;
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });
  if (!auth.can('studio.review')) {
    return (
      <>
        <PageHead title="Aprovações do Studio" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Aprovações do Studio' }]} />
        <StateBox kind="forbidden" title="Sem permissão de revisão" text="A revisão de criações livres é delegada pelo superadmin (permissão studio.review)." />
      </>
    );
  }
  return (
    <>
      <PageHead title="Aprovações do Studio" crumbs={[{ to: '/admin', label: 'Administração' }, { to: '/admin/studio', label: 'Marketing Studio' }, { label: 'Aprovações' }]}
        desc="Criações livres só podem ser exportadas depois da sua decisão. Qualquer alteração posterior exige nova aprovação." />
      <div className="tabs" role="tablist" aria-label="Situação">
        <button type="button" role="tab" aria-selected={tab === 'pending'} className="tab" onClick={() => setTab('pending')}>Pendentes</button>
        <button type="button" role="tab" aria-selected={tab === 'done'} className="tab" onClick={() => setTab('done')}>Decididas</button>
      </div>
      <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0}
        emptyTitle={tab === 'pending' ? 'Nada aguardando revisão' : 'Nenhuma decisão ainda'} emptyText={tab === 'pending' ? 'Quando um franqueado enviar uma criação livre, ela aparece aqui e você é notificado.' : 'As decisões tomadas aparecem aqui.'}>
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th scope="col">Peça</th><th scope="col">Origem</th><th scope="col">Situação</th><th scope="col">{tab === 'pending' ? 'Enviada' : 'Atualizada'}</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>
              {(q.data ?? []).map((r) => (
                <tr key={r.id}>
                  <td>{r.title}</td>
                  <td>{r.franchises?.name ?? 'Equipe da franqueadora'}</td>
                  <td><span className={`badge ${STATUS_LABEL[r.status][1]}`}>{STATUS_LABEL[r.status][0]}</span></td>
                  <td>{fmtDateTime(r.updated_at)}</td>
                  <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(r)}>{tab === 'pending' ? 'Revisar' : 'Ver'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </QueryState>
      {open && <Review row={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Review({ row, onClose }: { row: Row; onClose: () => void }) {
  const qc = useQueryClient();
  const { session } = useAuth();
  const own = row.owner_id === session?.user.id;
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const v = useQuery({
    queryKey: ['studio-review-version', row.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('studio_versions').select('id,version,preview_path,created_at').eq('project_id', row.id).eq('reason', 'submitted').order('version', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const url = data.preview_path ? (await supabase.storage.from('studio-out').createSignedUrl(data.preview_path, 600)).data?.signedUrl ?? null : null;
      const reviews = await supabase.from('studio_reviews').select('decision,note,created_at').eq('project_id', row.id).order('created_at', { ascending: false });
      return { ...data, url, reviews: reviews.data ?? [] };
    },
  });
  const done = () => { void qc.invalidateQueries({ queryKey: ['studio-review-queue'] }); onClose(); };
  const decide = useMutation({
    mutationFn: async (decision: 'approved' | 'changes_requested' | 'rejected') => {
      if (decision !== 'approved' && note.trim().length < 3) throw new Error('Explique o motivo para o autor (mínimo 3 caracteres).');
      const { error } = await supabase.rpc('studio_review', { p_project: row.id, p_version: v.data!.id, p_decision: decision, p_note: note.trim() || undefined });
      if (error) throw error;
    },
    onSuccess: done, onError: (e) => setErr(friendlyError(e)),
  });
  const revoke = useMutation({
    mutationFn: async () => {
      if (note.trim().length < 3) throw new Error('Explique o motivo da revogação.');
      const { error } = await supabase.rpc('studio_revoke', { p_project: row.id, p_note: note.trim() });
      if (error) throw error;
    },
    onSuccess: done, onError: (e) => setErr(friendlyError(e)),
  });
  const preview = useMutation({
    mutationFn: () => renderPreview(row.id, v.data!.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['studio-review-version', row.id] }),
    onError: (e) => setErr(studioErrorText(e)),
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={row.title} description={`${row.franchises?.name ?? 'Equipe da franqueadora'} · ${STATUS_LABEL[row.status][0]}`} wide>
      {v.isPending ? <LoadingRows rows={4} /> : v.error ? <Alert tone="danger">{friendlyError(v.error)}</Alert> : !v.data ? <Alert tone="info">Nenhuma versão enviada.</Alert> : (
        <div className="layout-split">
          <div className="stack-sm">
            {v.data.url ? <img className="studio-review-img" src={v.data.url} alt={`Prévia da versão ${v.data.version} de ${row.title}, com marca RASCUNHO`} />
              : <StateBox kind="unavailable" title="Prévia ainda não gerada" text="Gere a prévia renderizada no servidor para revisar." action={<button type="button" className="btn btn-secondary" disabled={preview.isPending} onClick={() => preview.mutate()}><RefreshCw size={16} aria-hidden="true" />{preview.isPending ? 'Gerando…' : 'Gerar prévia'}</button>} />}
            <span className="xs muted">Versão {v.data.version} enviada em {fmtDateTime(v.data.created_at)}. A marca RASCUNHO não aparece no arquivo exportado após aprovação.</span>
          </div>
          <div className="stack">
            {err && <Alert tone="danger">{err}</Alert>}
            {own && <Alert tone="warning" title="Criação sua">Você não pode revisar uma peça que você mesmo criou. Outro revisor precisa decidir.</Alert>}
            {row.status === 'in_review' && !own && (
              <>
                <div className="field"><label htmlFor="rv-note">Comentário para o autor</label>
                  <textarea id="rv-note" className="textarea" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} aria-describedby="rv-note-h" />
                  <span id="rv-note-h" className="hint">Obrigatório para pedir ajustes ou reprovar. Confira logotipo, cores, texto obrigatório, preços e direitos de imagem.</span></div>
                <div className="stack-sm">
                  <button type="button" className="btn btn-primary" disabled={decide.isPending} onClick={() => decide.mutate('approved')}><CheckCircle2 size={16} aria-hidden="true" />Aprovar</button>
                  <button type="button" className="btn btn-secondary" disabled={decide.isPending} onClick={() => decide.mutate('changes_requested')}><MessageSquareWarning size={16} aria-hidden="true" />Pedir ajustes</button>
                  <button type="button" className="btn btn-danger" disabled={decide.isPending} onClick={() => decide.mutate('rejected')}><XCircle size={16} aria-hidden="true" />Reprovar</button>
                </div>
              </>
            )}
            {row.status === 'approved' && !own && (
              <>
                <div className="field"><label htmlFor="rv-rev">Motivo da revogação</label>
                  <textarea id="rv-rev" className="textarea" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></div>
                <button type="button" className="btn btn-danger" disabled={revoke.isPending} onClick={() => revoke.mutate()}><ShieldOff size={16} aria-hidden="true" />Revogar aprovação</button>
                <span className="hint">Bloqueia novas exportações. Arquivos já baixados continuam com o autor; o histórico registra a revogação.</span>
              </>
            )}
            {v.data.reviews.length > 0 && (
              <div className="stack-sm">
                <h3 style={{ fontSize: 'var(--text-sm)' }}>Histórico</h3>
                <ul className="list-plain stack-sm small">
                  {v.data.reviews.map((r) => <li key={r.created_at}><strong>{{ approved: 'Aprovada', changes_requested: 'Ajustes solicitados', rejected: 'Reprovada', revoked: 'Revogada' }[r.decision] ?? r.decision}</strong> · {fmtDateTime(r.created_at)}{r.note && <p>{r.note}</p>}</li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
