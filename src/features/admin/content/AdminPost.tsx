import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, Send, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime, fromLocalInput } from '../../../lib/format';
import { Alert, LoadingRows, PageHead, StateBox } from '../../../components/ui';
import AudienceEditor, { loadAudience, saveAudience, type AudienceValue } from '../../../components/AudienceEditor';
import { POST_TYPES } from '../../conecta/api';
import { FEED_STATUS } from './AdminConecta';

const ROUTES: [string, string][] = [['', 'Sem botão'], ['/portal/documentos', 'Documentos'], ['/portal/marketing', 'Marketing'], ['/portal/atendimento', 'Atendimento'], ['/portal/conecta', 'Boi Conecta']];
type Ver = { id: string; version: number; title: string; body: string; post_type: string; cta_route: string | null; cta_label: string | null; must_read: boolean; created_at: string };

export default function AdminPost() {
  const { id: rawId = 'novo' } = useParams();
  const id = rawId === 'novo' ? null : rawId;
  const nav = useNavigate();
  const auth = useAuth();
  const qc = useQueryClient();
  const can = { edit: auth.can('content.edit'), approve: auth.can('content.approve'), publish: auth.can('content.publish') };
  const q = useQuery({
    queryKey: ['admin-post', id], enabled: !!id,
    queryFn: async () => {
      const [p, v] = await Promise.all([
        supabase.from('feed_posts').select('*').eq('id', id!).maybeSingle(),
        supabase.from('feed_post_versions').select('id,version,title,body,post_type,cta_route,cta_label,must_read,created_at').eq('post_id', id!).order('version', { ascending: false }),
      ]);
      if (p.error) throw p.error;
      if (v.error) throw v.error;
      return p.data ? { post: p.data, versions: v.data as Ver[], audience: await loadAudience('feed_post', id!) } : null;
    },
  });
  const stats = useQuery({
    queryKey: ['feed-stats', id], enabled: !!q.data?.post.published_version_id,
    queryFn: async () => { const { data, error } = await supabase.rpc('feed_read_stats', { p_post: id! }); if (error) throw error; return data?.[0]; },
  });
  const [f, setF] = useState({ title: '', body: '', post_type: 'comunicado', cta_route: '', cta_label: '', must_read: false, pinned: false });
  const [aud, setAud] = useState<AudienceValue>({ kind: 'all', targets: [] });
  const [note, setNote] = useState('');
  const [when, setWhen] = useState('');
  const [msg, setMsg] = useState('');
  // Sincroniza o formulário quando chegam dados novos do servidor (ajuste de estado durante a renderização).
  const [synced, setSynced] = useState<unknown>(null);
  if (q.data && q.data !== synced) {
    setSynced(q.data);
    const cur = q.data.versions.find((v) => v.id === q.data!.post.current_version_id);
    if (cur) setF({ title: cur.title, body: cur.body, post_type: cur.post_type, cta_route: cur.cta_route ?? '', cta_label: cur.cta_label ?? '', must_read: cur.must_read, pinned: q.data.post.pinned });
    setAud(q.data.audience);
  }
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['admin-post', id] }); await qc.invalidateQueries({ queryKey: ['admin-feed'] }); await qc.invalidateQueries({ queryKey: ['feed'] }); };

  const save = useMutation({
    mutationFn: async () => {
      if (f.title.trim().length < 3 || f.body.trim().length < 3) throw new Error('Preencha título e texto (mínimo 3 caracteres).');
      const { data: postId, error } = await supabase.rpc('save_feed_draft', { p_post: id as unknown as string, p_title: f.title, p_body: f.body, p_type: f.post_type,
        p_cta_route: f.cta_route, p_cta_label: f.cta_label, p_must_read: f.must_read, p_pinned: f.pinned });
      if (error) throw error;
      await saveAudience('feed_post', postId as string, aud);
      return postId as string;
    },
    onSuccess: async (postId) => { setMsg('Nova versão salva como rascunho. Envie para revisão quando estiver pronta.'); if (!id) nav(`/admin/conecta/${postId}`, { replace: true }); else await inv(); },
  });
  const rpc = useMutation({
    mutationFn: async ({ fn, args }: { fn: 'submit_feed_post' | 'review_feed_post' | 'publish_feed_post' | 'archive_feed_post' | 'set_feed_pinned'; args: Record<string, unknown> }) => {
      const { error } = await supabase.rpc(fn as never, { p_post: id, ...args } as never); if (error) throw error;
    },
    onSuccess: async (_d, v) => {
      setNote(''); setWhen('');
      setMsg({ submit_feed_post: 'Enviado para revisão.', review_feed_post: 'Decisão registrada.', publish_feed_post: 'Publicação efetivada (ou agendada). A audiência é notificada ao publicar.', archive_feed_post: 'Publicação arquivada: saiu do feed.', set_feed_pinned: 'Fixação atualizada.' }[v.fn]);
      await inv();
    },
  });

  if (id && q.isPending) return <div className="card"><LoadingRows /></div>;
  if (id && !q.data) return <div className="card"><StateBox kind="empty" title="Publicação não encontrada" text="Ela pode ter sido removida." /></div>;
  const post = q.data?.post;
  const status = post?.status ?? 'draft';
  const [sl, st] = FEED_STATUS[status] ?? [status, ''];
  const editable = can.edit && !['archived', 'rejected'].includes(status);
  const err = save.error ?? rpc.error;
  const pubVer = q.data?.versions.find((v) => v.id === post?.published_version_id);
  return (
    <>
      <PageHead title={id ? f.title || 'Publicação' : 'Nova publicação'} crumbs={[{ to: '/admin/conecta', label: 'Boi Conecta' }, { label: id ? `v${q.data?.versions[0]?.version ?? 1}` : 'Nova' }]}
        actions={id && <span className={`badge ${st}`}>{sl}</span>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      {msg && !err && <div style={{ marginBottom: 12 }}><Alert tone="success">{msg}</Alert></div>}
      {post?.review_note && <div style={{ marginBottom: 12 }}><Alert tone="warning" title="Parecer da revisão:">{post.review_note}</Alert></div>}
      <div className="layout-split">
        <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); save.mutate(); }}>
          <fieldset disabled={!editable} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="field"><label htmlFor="fp-t">Título</label><input id="fp-t" className="input" maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
            <div className="field"><label htmlFor="fp-b">Texto</label><textarea id="fp-b" className="textarea" style={{ minHeight: 180 }} maxLength={8000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="fp-ty">Tipo</label><select id="fp-ty" className="select" value={f.post_type} onChange={(e) => setF({ ...f, post_type: e.target.value })}>{Object.entries(POST_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div className="field"><label htmlFor="fp-r">Botão (link interno)</label><select id="fp-r" className="select" value={f.cta_route} onChange={(e) => setF({ ...f, cta_route: e.target.value })}>{ROUTES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
              <div className="field"><label htmlFor="fp-l">Texto do botão</label><input id="fp-l" className="input" maxLength={40} value={f.cta_label} onChange={(e) => setF({ ...f, cta_label: e.target.value })} /></div>
              <div className="stack-sm" style={{ justifyContent: 'end' }}>
                <label className="toggle"><input type="checkbox" checked={f.must_read} onChange={(e) => setF({ ...f, must_read: e.target.checked })} />Leitura obrigatória</label>
                <label className="toggle"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} />Fixar no topo</label>
              </div>
            </div>
            <AudienceEditor value={aud} onChange={setAud} />
            <div className="row">
              <button className="btn btn-secondary" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar rascunho (nova versão)'}</button>
              {id && ['draft', 'changes_requested', 'published'].includes(status) && post?.current_version_id !== (status === 'published' ? post?.published_version_id : null) && (
                <button type="button" className="btn btn-primary" disabled={rpc.isPending} onClick={() => { setMsg(''); rpc.mutate({ fn: 'submit_feed_post', args: {} }); }}><Send size={16} aria-hidden="true" />Enviar para revisão</button>
              )}
            </div>
            {status === 'published' && <p className="hint">Editar cria uma nova versão; a versão publicada continua no feed até a nova ser aprovada e publicada.</p>}
          </fieldset>
        </form>
        <div className="stack">
          {status === 'in_review' && can.approve && (
            <section className="card card-pad stack-sm" aria-labelledby="rev-t">
              <h2 id="rev-t" style={{ fontSize: 'var(--text-md)' }}>Revisão da versão {q.data?.versions[0]?.version}</h2>
              <p className="xs muted">Aprovação humana obrigatória. A aprovação vale apenas para esta versão; editar depois exige nova aprovação.</p>
              <label htmlFor="rev-n" className="small" style={{ fontWeight: 600 }}>Parecer</label>
              <textarea id="rev-n" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Obrigatório para ajustes ou rejeição" />
              <div className="row">
                <button className="btn btn-primary btn-sm" disabled={rpc.isPending} onClick={() => rpc.mutate({ fn: 'review_feed_post', args: { p_decision: 'approved', p_note: note || null } })}><Check size={14} aria-hidden="true" />Aprovar</button>
                <button className="btn btn-secondary btn-sm" disabled={rpc.isPending || !note.trim()} onClick={() => rpc.mutate({ fn: 'review_feed_post', args: { p_decision: 'changes_requested', p_note: note } })}>Solicitar ajustes</button>
                <button className="btn btn-ghost btn-sm" disabled={rpc.isPending || !note.trim()} onClick={() => rpc.mutate({ fn: 'review_feed_post', args: { p_decision: 'rejected', p_note: note } })}><X size={14} aria-hidden="true" />Rejeitar</button>
              </div>
            </section>
          )}
          {status === 'approved' && can.publish && (
            <section className="card card-pad stack-sm" aria-labelledby="pub-t">
              <h2 id="pub-t" style={{ fontSize: 'var(--text-md)' }}>Publicar versão aprovada</h2>
              <button className="btn btn-primary" disabled={rpc.isPending} onClick={() => rpc.mutate({ fn: 'publish_feed_post', args: {} })}>Publicar agora</button>
              {!post?.published_at && (
                <div className="row">
                  <label htmlFor="pub-w" className="sr-only">Data e hora (Brasília)</label>
                  <input id="pub-w" type="datetime-local" className="input grow" value={when} onChange={(e) => setWhen(e.target.value)} />
                  <button className="btn btn-secondary" disabled={!when || rpc.isPending} onClick={() => rpc.mutate({ fn: 'publish_feed_post', args: { p_publish_at: fromLocalInput(when) } })}><CalendarClock size={16} aria-hidden="true" />Agendar</button>
                </div>
              )}
              <p className="xs muted">Horário de Brasília. A publicação revalida versão, estado e audiência.</p>
            </section>
          )}
          {status === 'scheduled' && <Alert tone="info" title="Agendado">para {fmtDateTime(post?.publish_at)}. Editar cancela o agendamento.</Alert>}
          {post?.published_version_id && can.publish && status !== 'archived' && (
            <section className="card card-pad stack-sm">
              <h2 style={{ fontSize: 'var(--text-md)' }}>No ar: v{pubVer?.version}</h2>
              {stats.data && <p className="small"><strong>{stats.data.reads}</strong> confirmação(ões) de leitura · audiência de {stats.data.audience} usuário(s)</p>}
              <div className="row">
                <button className="btn btn-secondary btn-sm" onClick={() => rpc.mutate({ fn: 'set_feed_pinned', args: { p_pinned: !post.pinned } })}>{post.pinned ? 'Desafixar' : 'Fixar no topo'}</button>
                <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => rpc.mutate({ fn: 'archive_feed_post', args: {} })}>Arquivar</button>
              </div>
            </section>
          )}
          {id && (
            <section className="card" aria-labelledby="hist-t">
              <div className="card-head"><h2 id="hist-t" style={{ fontSize: 'var(--text-md)' }}>Versões (imutáveis)</h2></div>
              <ul className="list-plain" style={{ padding: '0 20px' }}>
                {(q.data?.versions ?? []).map((v) => (
                  <li key={v.id}><span className="grow"><strong className="small">v{v.version} · {v.title}</strong>
                    <span className="xs muted" style={{ display: 'block' }}>{fmtDateTime(v.created_at)}{v.id === post?.published_version_id ? ' · publicada' : ''}{v.id === post?.approved_version_id ? ' · aprovada' : ''}{v.id === post?.current_version_id ? ' · atual' : ''}</span></span></li>
                ))}
              </ul>
            </section>
          )}
          {!can.approve && !can.publish && <Alert tone="info">Aprovar e publicar exigem permissões específicas (content.approve e content.publish).</Alert>}
        </div>
      </div>
    </>
  );
}
