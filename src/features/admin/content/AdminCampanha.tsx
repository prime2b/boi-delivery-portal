import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Trash2, Upload } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime, fromLocalInput, toLocalInput } from '../../../lib/format';
import { fmtSize, uploadPrivate } from '../../../lib/storage';
import { Alert, LoadingRows, Modal, PageHead, StateBox, StatusBadge } from '../../../components/ui';
import AudienceEditor, { loadAudience, saveAudience, type AudienceValue } from '../../../components/AudienceEditor';
import { REVIEW_STATUS } from './AdminMarketing';

const MIMES = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/pdf', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'];
type Asset = { id: string; title: string; format: string | null; storage_path: string; file_name: string; size_bytes: number; position: number };

export default function AdminCampanha() {
  const { id = '' } = useParams();
  const auth = useAuth();
  const qc = useQueryClient();
  const canEdit = auth.can('content.edit');
  const canPublish = auth.can('content.publish');
  const canApprove = auth.can('content.approve');
  const [decide, setDecide] = useState<null | 'changes_requested' | 'rejected'>(null);
  const [note, setNote] = useState('');
  const q = useQuery({
    queryKey: ['admin-campaign', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('campaigns').select('*,campaign_assets(id,title,format,storage_path,file_name,size_bytes,position)').eq('id', id).maybeSingle();
      if (error) throw error;
      return data ? { c: data as unknown as Record<string, string | null> & { campaign_assets: Asset[] }, audience: await loadAudience('campaign', id) } : null;
    },
  });
  const [f, setF] = useState({ title: '', description: '', audience_type: 'B2C', objective: '', instructions: '', captions: '', cta_text: '', starts_at: '', ends_at: '' });
  const [aud, setAud] = useState<AudienceValue>({ kind: 'all', targets: [] });
  const [asset, setAsset] = useState<{ file: File | null; title: string; format: string }>({ file: null, title: '', format: '' });
  const [del, setDel] = useState<Asset | null>(null);
  const [msg, setMsg] = useState('');
  // Sincroniza o formulário quando chegam dados novos do servidor (ajuste de estado durante a renderização).
  const [synced, setSynced] = useState<unknown>(null);
  if (q.data && q.data !== synced) {
    setSynced(q.data);
    const c = q.data.c;
    setF({ title: c.title ?? '', description: c.description ?? '', audience_type: c.audience_type ?? 'B2C', objective: c.objective ?? '', instructions: c.instructions ?? '', captions: c.captions ?? '', cta_text: c.cta_text ?? '', starts_at: toLocalInput(c.starts_at), ends_at: toLocalInput(c.ends_at) });
    setAud(q.data.audience);
  }
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['admin-campaign', id] }); await qc.invalidateQueries({ queryKey: ['admin-campaigns'] }); };

  const save = useMutation({
    mutationFn: async () => {
      if (f.ends_at && f.starts_at && f.ends_at <= f.starts_at) throw new Error('O fim da vigência deve ser depois do início.');
      const { error } = await supabase.from('campaigns').update({ title: f.title.trim(), description: f.description.trim() || null, audience_type: f.audience_type,
        objective: f.objective.trim() || null, instructions: f.instructions.trim() || null, captions: f.captions.trim() || null, cta_text: f.cta_text.trim() || null,
        starts_at: fromLocalInput(f.starts_at) ?? new Date().toISOString(), ends_at: fromLocalInput(f.ends_at) }).eq('id', id);
      if (error) throw error;
      await saveAudience('campaign', id, aud);
    },
    onSuccess: async () => { setMsg('Campanha salva.'); await inv(); },
  });
  const addAsset = useMutation({
    mutationFn: async () => {
      const file = asset.file;
      if (!file) throw new Error('Escolha o arquivo.');
      if (!MIMES.includes(file.type)) throw new Error('Tipo não permitido: imagem, MP4, PDF, PowerPoint ou ZIP.');
      if (file.size > 100 * 1024 * 1024) throw new Error('Arquivo acima de 100 MB.');
      const path = await uploadPrivate('campaigns', id, file);
      const { error } = await supabase.from('campaign_assets').insert({ campaign_id: id, title: asset.title.trim() || file.name, format: asset.format.trim() || null, storage_path: path, file_name: file.name, mime: file.type, size_bytes: file.size,
        position: (q.data?.c.campaign_assets.length ?? 0) * 10 + 10 });
      if (error) throw error;
    },
    onSuccess: async () => { setAsset({ file: null, title: '', format: '' }); setMsg('Peça adicionada.'); await inv(); },
  });
  const removeAsset = useMutation({
    mutationFn: async (a: Asset) => {
      const { error } = await supabase.from('campaign_assets').delete().eq('id', a.id); if (error) throw error;
      await supabase.storage.from('campaigns').remove([a.storage_path]);
    },
    onSuccess: async () => { setDel(null); await inv(); },
  });
  const publish = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc('publish_campaign', { p_campaign: id }); if (error) throw error; }, onSuccess: async () => { setMsg('Campanha publicada. A audiência foi notificada.'); await inv(); } });
  const review = useMutation({
    mutationFn: async (d: 'approved' | 'changes_requested' | 'rejected') => {
      const { error } = await supabase.rpc('review_campaign', { p_campaign: id, p_decision: d, p_note: d === 'approved' ? undefined : note.trim() });
      if (error) throw error;
      return d;
    },
    onSuccess: async (d) => { setDecide(null); setNote(''); setMsg(d === 'approved' ? 'Versão aprovada. Agora ela pode ser publicada.' : d === 'rejected' ? 'Campanha rejeitada e arquivada.' : 'Ajustes solicitados.'); await inv(); },
  });
  const resubmit = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc('resubmit_campaign', { p_campaign: id }); if (error) throw error; }, onSuccess: async () => { setMsg('Reenviada para revisão.'); await inv(); } });
  const archive = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc('archive_campaign', { p_campaign: id }); if (error) throw error; }, onSuccess: inv });

  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (!q.data) return <div className="card"><StateBox kind="empty" title="Campanha não encontrada" text="Ela pode ter sido removida." /></div>;
  const c = q.data.c;
  const err = save.error ?? addAsset.error ?? removeAsset.error ?? publish.error ?? archive.error ?? review.error ?? resubmit.error;
  const ia = c.origin === 'ia';
  const blocked = ia && c.review_status !== 'approved';
  const [rl, rt] = REVIEW_STATUS[c.review_status ?? ''] ?? [c.review_status ?? '', ''];
  return (
    <>
      <PageHead title={c.title!} crumbs={[{ to: '/admin/marketing', label: 'Marketing' }, { label: c.title! }]}
        actions={<><StatusBadge status={c.status!} />
          {canPublish && c.status !== 'published' && c.status !== 'archived' && <button className="btn btn-primary btn-sm" disabled={publish.isPending || blocked} title={blocked ? 'Aprove a versão antes de publicar' : undefined} onClick={() => { setMsg(''); publish.mutate(); }}>Publicar</button>}
          {canPublish && c.status !== 'archived' && <button className="btn btn-ghost btn-sm" onClick={() => archive.mutate()}>Arquivar</button>}</>} />
      {err && <div style={{ marginBottom: 12 }}><Alert tone="danger">{friendlyError(err)}</Alert></div>}
      {msg && !err && <div style={{ marginBottom: 12 }}><Alert tone="success">{msg}</Alert></div>}
      {ia && (
        <section className="card card-pad stack-sm" style={{ marginBottom: 16 }} aria-labelledby="rev-t">
          <div className="row" style={{ justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
            <div className="stack-sm">
              <h2 id="rev-t" style={{ fontSize: 'var(--text-md)' }}><Bot size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />Gerada pela automação editorial <span className={`badge ${rt}`}>{rl}</span></h2>
              <p className="small" style={{ margin: 0 }}>
                {c.review_status === 'generating' ? 'As peças ainda estão sendo geradas a partir dos templates oficiais.'
                  : c.review_status === 'approved' ? `Versão aprovada em ${fmtDateTime(c.approved_at)}. Qualquer edição de texto, vigência, audiência ou peça exige nova aprovação e tira a campanha do ar.`
                  : 'Rascunho de IA: revise textos, peças e audiência. Confirme que não há preço, promoção, cupom ou informação que não esteja no sistema oficial.'}
              </p>
              {c.review_note && <p className="small" style={{ margin: 0 }}><strong>Observação da revisão:</strong> {c.review_note}</p>}
            </div>
            <div className="row" style={{ gap: 8 }}>
              {canApprove && c.review_status === 'in_review' && <>
                <button className="btn btn-primary btn-sm" disabled={review.isPending} onClick={() => { setMsg(''); review.mutate('approved'); }}>Aprovar versão</button>
                <button className="btn btn-secondary btn-sm" onClick={() => setDecide('changes_requested')}>Pedir ajustes</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setDecide('rejected')}>Rejeitar</button>
              </>}
              {canEdit && c.review_status === 'changes_requested' && <button className="btn btn-primary btn-sm" disabled={resubmit.isPending} onClick={() => { setMsg(''); resubmit.mutate(); }}>Reenviar para revisão</button>}
            </div>
          </div>
        </section>
      )}
      <div className="layout-split">
        <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); setMsg(''); save.mutate(); }}>
          <fieldset disabled={!canEdit} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="field"><label htmlFor="c-t">Título</label><input id="c-t" className="input" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="c-a">Público</label><select id="c-a" className="select" value={f.audience_type} onChange={(e) => setF({ ...f, audience_type: e.target.value })}><option value="B2C">B2C</option><option value="B2B">B2B</option><option value="institucional">Institucional</option></select></div>
              <div />
              <div className="field"><label htmlFor="c-i">Início (Brasília)</label><input id="c-i" type="datetime-local" className="input" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></div>
              <div className="field"><label htmlFor="c-f">Fim (opcional)</label><input id="c-f" type="datetime-local" className="input" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></div>
            </div>
            <div className="field"><label htmlFor="c-d">Descrição</label><textarea id="c-d" className="textarea" maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
            <div className="field"><label htmlFor="c-o">Objetivo</label><input id="c-o" className="input" maxLength={500} value={f.objective} onChange={(e) => setF({ ...f, objective: e.target.value })} /></div>
            <div className="field"><label htmlFor="c-in">Instruções de uso</label><textarea id="c-in" className="textarea" maxLength={4000} value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} /></div>
            <div className="field"><label htmlFor="c-cta">Chamada para ação (opcional)</label><input id="c-cta" className="input" maxLength={120} value={f.cta_text} onChange={(e) => setF({ ...f, cta_text: e.target.value })} /></div>
            <div className="field"><label htmlFor="c-l">Legendas sugeridas</label><textarea id="c-l" className="textarea" maxLength={4000} value={f.captions} onChange={(e) => setF({ ...f, captions: e.target.value })} /><span className="hint">Não informe preços, descontos ou cupons que não estejam confirmados no sistema oficial.</span></div>
            <AudienceEditor value={aud} onChange={setAud} />
            <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={save.isPending}>Salvar</button>
          </fieldset>
        </form>
        <div className="stack">
          <section className="card" aria-labelledby="pecas-t">
            <div className="card-head"><h2 id="pecas-t" style={{ fontSize: 'var(--text-md)' }}>Peças ({c.campaign_assets.length})</h2></div>
            {c.campaign_assets.length === 0 ? <StateBox kind="empty" title="Nenhuma peça" text="Adicione ao menos uma peça antes de publicar." /> : (
              <ul className="list-plain" style={{ padding: '0 20px' }}>
                {[...c.campaign_assets].sort((a, b) => a.position - b.position).map((a) => (
                  <li key={a.id}><span className="grow"><strong className="small">{a.title}</strong><span className="xs muted" style={{ display: 'block' }}>{a.format ?? '—'} · {a.file_name} · {fmtSize(a.size_bytes)}</span></span>
                    {canEdit && <button className="icon-btn" aria-label={`Remover ${a.title}`} onClick={() => setDel(a)}><Trash2 size={16} aria-hidden="true" /></button>}</li>
                ))}
              </ul>
            )}
          </section>
          {canEdit && (
            <form className="card card-pad stack-sm" onSubmit={(e) => { e.preventDefault(); setMsg(''); addAsset.mutate(); }}>
              <h2 style={{ fontSize: 'var(--text-md)' }}>Adicionar peça</h2>
              <div className="field"><label htmlFor="p-f">Arquivo (até 100 MB)</label><input id="p-f" type="file" className="input" style={{ paddingTop: 10 }} accept={MIMES.join(',')} onChange={(e) => setAsset({ ...asset, file: e.target.files?.[0] ?? null })} /></div>
              <div className="form-grid">
                <div className="field"><label htmlFor="p-t">Nome da peça</label><input id="p-t" className="input" maxLength={120} value={asset.title} onChange={(e) => setAsset({ ...asset, title: e.target.value })} /></div>
                <div className="field"><label htmlFor="p-fmt">Formato</label><input id="p-fmt" className="input" placeholder="Ex.: Feed 1080×1350" maxLength={60} value={asset.format} onChange={(e) => setAsset({ ...asset, format: e.target.value })} /></div>
              </div>
              <button className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} disabled={!asset.file || addAsset.isPending}><Upload size={16} aria-hidden="true" />{addAsset.isPending ? 'Enviando…' : 'Enviar peça'}</button>
            </form>
          )}
        </div>
      </div>
      <Modal open={!!decide} onOpenChange={(o) => !o && setDecide(null)} title={decide === 'rejected' ? 'Rejeitar campanha' : 'Pedir ajustes'}
        description={decide === 'rejected' ? 'A campanha será arquivada. Informe o motivo para o histórico.' : 'Explique o que precisa mudar. A campanha volta para a equipe de marketing.'}>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (decide && note.trim()) review.mutate(decide); }}>
          <div className="field"><label htmlFor="rev-n">Motivo</label><textarea id="rev-n" className="textarea" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setDecide(null)}>Cancelar</button>
            <button className={`btn ${decide === 'rejected' ? 'btn-danger' : 'btn-primary'}`} disabled={!note.trim() || review.isPending}>{decide === 'rejected' ? 'Rejeitar' : 'Pedir ajustes'}</button></div>
        </form>
      </Modal>
      <Modal open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Remover peça" description={del ? `${del.title} será removida da campanha e do armazenamento.` : undefined}>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-secondary" onClick={() => setDel(null)}>Cancelar</button><button className="btn btn-danger" disabled={removeAsset.isPending} onClick={() => del && removeAsset.mutate(del)}>Remover</button></div>
      </Modal>
    </>
  );
}
