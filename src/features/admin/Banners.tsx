import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDateTime, fromLocalInput, toLocalInput } from '../../lib/format';
import { Alert, Modal, PageHead, QueryState, StatusBadge } from '../../components/ui';
import { useSignedUrl } from '../home/useSignedUrl';

type Audience = { kind: 'all' | 'region' | 'franchise' | 'role'; target_id: string | null; target_role: string | null };
type Banner = {
  id: string; title: string; subtitle: string | null; image_path: string | null; link_route: string | null; link_label: string | null;
  position: number; status: string; starts_at: string; ends_at: string | null;
};
const ROUTES = [['', 'Sem link'], ['/portal', 'Início'], ['/portal/notificacoes', 'Notificações'], ['/portal/perfil', 'Perfil'], ['/portal/equipe', 'Equipe']];
const ROLES = [['titular', 'Titulares'], ['equipe', 'Colaboradores']];

function Preview({ path }: { path: string | null }) {
  const url = useSignedUrl('banners', path);
  if (!path) return <span className="xs muted">Sem imagem</span>;
  return url.data ? <img src={url.data} alt="" style={{ width: 96, height: 54, objectFit: 'cover', borderRadius: 8 }} /> : <span className="xs muted">…</span>;
}

function BannerForm({ initial, initialAudience, onDone }: { initial?: Banner; initialAudience: Audience[]; onDone: () => void }) {
  const qc = useQueryClient();
  const uid = useAuth().session!.user.id;
  const [f, setF] = useState({
    title: initial?.title ?? '', subtitle: initial?.subtitle ?? '', link_route: initial?.link_route ?? '', link_label: initial?.link_label ?? '',
    position: initial?.position ?? 100, status: initial?.status ?? 'draft', starts_at: toLocalInput(initial?.starts_at ?? new Date().toISOString()), ends_at: toLocalInput(initial?.ends_at),
  });
  const firstKind = initialAudience[0]?.kind ?? 'all';
  const [kind, setKind] = useState<Audience['kind']>(firstKind);
  const [targets, setTargets] = useState<string[]>(initialAudience.map((a) => a.target_id ?? a.target_role ?? '').filter(Boolean));
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState('');
  const regions = useQuery({ queryKey: ['regions'], queryFn: async () => (await supabase.from('regions').select('id,name').order('name')).data ?? [] });
  const franchises = useQuery({ queryKey: ['franchises-options'], queryFn: async () => (await supabase.from('franchises').select('id,name').eq('status', 'active').order('name')).data ?? [] });

  const options = kind === 'region' ? (regions.data ?? []).map((r) => [r.id, r.name]) : kind === 'franchise' ? (franchises.data ?? []).map((r) => [r.id, r.name]) : kind === 'role' ? ROLES : [];

  const save = useMutation({
    mutationFn: async () => {
      const row = {
        title: f.title.trim(), subtitle: f.subtitle.trim() || null, link_route: f.link_route || null, link_label: f.link_label.trim() || null,
        position: Number(f.position) || 100, status: f.status, starts_at: fromLocalInput(f.starts_at) ?? new Date().toISOString(), ends_at: fromLocalInput(f.ends_at),
      };
      let id = initial?.id;
      if (id) { const { error } = await supabase.from('banners').update(row).eq('id', id); if (error) throw error; }
      else { const { data, error } = await supabase.from('banners').insert({ ...row, created_by: uid }).select('id').single(); if (error) throw error; id = data.id; }
      if (file) {
        const ext = file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : 'webp';
        const path = `${id}/${Date.now()}.${ext}`;
        const up = await supabase.storage.from('banners').upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        const { error } = await supabase.from('banners').update({ image_path: path }).eq('id', id);
        if (error) throw error;
      }
      // Substitui a audiência. Em falha parcial o banner fica sem audiência = invisível (falha fechada).
      const del = await supabase.from('content_audiences').delete().eq('content_type', 'banner').eq('content_id', id);
      if (del.error) throw del.error;
      const rows = kind === 'all' ? [{ content_type: 'banner', content_id: id, kind: 'all' }]
        : targets.map((t) => ({ content_type: 'banner', content_id: id, kind, target_id: kind === 'role' ? null : t, target_role: kind === 'role' ? t : null }));
      const ins = await supabase.from('content_audiences').insert(rows);
      if (ins.error) throw ins.error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['admin-banners'] }); await qc.invalidateQueries({ queryKey: ['home-banners'] }); onDone(); },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (f.title.trim().length < 2) return setFormError('Informe o título (mínimo 2 caracteres).');
    if (kind !== 'all' && targets.length === 0) return setFormError('Escolha ao menos um destinatário da audiência.');
    if (f.ends_at && f.ends_at <= f.starts_at) return setFormError('O fim da exibição deve ser depois do início.');
    if (file && !['image/webp', 'image/png', 'image/jpeg'].includes(file.type)) return setFormError('Imagem deve ser WebP, PNG ou JPG.');
    if (file && file.size > 5 * 1024 * 1024) return setFormError('Imagem acima de 5 MB.');
    save.mutate();
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      {(formError || save.error) && <Alert tone="danger">{formError || friendlyError(save.error)}</Alert>}
      <div className="field"><label htmlFor="b-titulo">Título</label><input id="b-titulo" className="input" maxLength={90} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
      <div className="field"><label htmlFor="b-sub">Texto de apoio</label><input id="b-sub" className="input" maxLength={200} value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} /></div>
      <div className="form-grid">
        <div className="field"><label htmlFor="b-link">Link interno</label><select id="b-link" className="select" value={f.link_route} onChange={(e) => setF({ ...f, link_route: e.target.value })}>{ROUTES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div className="field"><label htmlFor="b-cta">Texto do botão</label><input id="b-cta" className="input" maxLength={40} value={f.link_label} onChange={(e) => setF({ ...f, link_label: e.target.value })} /></div>
        <div className="field"><label htmlFor="b-ini">Início (horário de Brasília)</label><input id="b-ini" type="datetime-local" className="input" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></div>
        <div className="field"><label htmlFor="b-fim">Fim (opcional)</label><input id="b-fim" type="datetime-local" className="input" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></div>
        <div className="field"><label htmlFor="b-ordem">Ordem</label><input id="b-ordem" type="number" min={0} className="input" value={f.position} onChange={(e) => setF({ ...f, position: Number(e.target.value) })} /></div>
        <div className="field"><label htmlFor="b-status">Status</label><select id="b-status" className="select" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="draft">Rascunho</option><option value="published">Publicado</option><option value="archived">Arquivado</option></select></div>
      </div>
      <div className="field"><label htmlFor="b-img">Imagem (WebP, PNG ou JPG, até 5 MB)</label><input id="b-img" type="file" accept="image/webp,image/png,image/jpeg" className="input" style={{ paddingTop: 10 }} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /><span className="hint">Arquivo privado; exibido por URL assinada de curta duração.</span></div>
      <fieldset className="card card-body stack-sm" style={{ margin: 0 }}>
        <legend className="small" style={{ fontWeight: 600, padding: '0 4px' }}>Audiência</legend>
        <div className="chips" role="radiogroup" aria-label="Tipo de audiência">
          {([['all', 'Toda a rede'], ['region', 'Regiões'], ['franchise', 'Franquias'], ['role', 'Papéis']] as const).map(([k, l]) => (
            <label key={k} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="radio" name="aud" checked={kind === k} onChange={() => { setKind(k); setTargets([]); }} />{l}</label>
          ))}
        </div>
        {kind !== 'all' && (
          <div className="stack-sm" role="group" aria-label="Destinatários">
            {options.length === 0 && <span className="small muted">Nenhuma opção disponível.</span>}
            {options.map(([v, l]) => (
              <label key={v} className="toggle"><input type="checkbox" checked={targets.includes(v!)} onChange={(e) => setTargets((t) => (e.target.checked ? [...t, v!] : t.filter((x) => x !== v)))} />{l}</label>
            ))}
          </div>
        )}
      </fieldset>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={onDone}>Cancelar</button><button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar banner'}</button></div>
    </form>
  );
}

export default function Banners() {
  const [edit, setEdit] = useState<Banner | 'new' | null>(null);
  const list = useQuery({
    queryKey: ['admin-banners'],
    queryFn: async () => {
      const [{ data: b, error }, { data: a, error: e2 }] = await Promise.all([
        supabase.from('banners').select('id,title,subtitle,image_path,link_route,link_label,position,status,starts_at,ends_at').order('position').order('created_at', { ascending: false }),
        supabase.from('content_audiences').select('content_id,kind,target_id,target_role').eq('content_type', 'banner'),
      ]);
      if (error) throw error;
      if (e2) throw e2;
      return { banners: b as Banner[], audiences: (a ?? []) as (Audience & { content_id: string })[] };
    },
  });
  const audOf = (id: string) => (list.data?.audiences ?? []).filter((a) => a.content_id === id);
  const audLabel = (id: string) => {
    const a = audOf(id);
    if (a.length === 0) return 'Sem audiência (invisível)';
    if (a[0]!.kind === 'all') return 'Toda a rede';
    return `${a.length} ${{ region: 'região(ões)', franchise: 'franquia(s)', role: 'papel(éis)' }[a[0]!.kind as 'region']}`;
  };
  const [now] = useState(() => Date.now());

  return (
    <>
      <PageHead title="Home e banners" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Home' }]} desc="Destaques da home com vigência e audiência. Só usuários elegíveis veem cada banner, inclusive por URL direta."
        actions={<button className="btn btn-primary" onClick={() => setEdit('new')}><Plus size={16} aria-hidden="true" />Novo banner</button>} />
      <div className="card">
        <QueryState isPending={list.isPending} error={list.error} onRetry={() => list.refetch()} empty={(list.data?.banners ?? []).length === 0} emptyTitle="Nenhum banner" emptyText="Crie o primeiro destaque da home.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Banners">
            <table>
              <caption className="sr-only">Banners</caption>
              <thead><tr><th scope="col">Imagem</th><th scope="col">Banner</th><th scope="col">Status</th><th scope="col">Vigência</th><th scope="col">Audiência</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>{(list.data?.banners ?? []).map((b) => {
                const live = b.status === 'published' && new Date(b.starts_at).getTime() <= now && (!b.ends_at || new Date(b.ends_at).getTime() > now);
                return (
                  <tr key={b.id}>
                    <td><Preview path={b.image_path} /></td>
                    <td><div style={{ fontWeight: 600 }}>{b.title}</div><div className="xs muted">ordem {b.position}</div></td>
                    <td><StatusBadge status={b.status} />{b.status === 'published' && !live && <div className="xs muted">fora da vigência</div>}</td>
                    <td className="small">{fmtDateTime(b.starts_at)}<br />{b.ends_at ? `até ${fmtDateTime(b.ends_at)}` : 'sem fim'}</td>
                    <td className="small">{audLabel(b.id)}</td>
                    <td><button className="icon-btn" aria-label={`Editar ${b.title}`} onClick={() => setEdit(b)}><Pencil size={16} aria-hidden="true" /></button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <Modal wide open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit === 'new' ? 'Novo banner' : 'Editar banner'}>
        {edit && <BannerForm initial={edit === 'new' ? undefined : edit} initialAudience={edit === 'new' ? [] : audOf(edit.id)} onDone={() => setEdit(null)} />}
      </Modal>
    </>
  );
}
