// Painel · Marketing Studio (/admin/studio/:aba): templates oficiais, Brand Kit versionado e IA visual
// (liga/desliga, modelo, limites, preço e uso). Aprovações ficam em /admin/studio/aprovacoes.
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Upload } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDate, fmtDateTime } from '../../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, QueryState, StateBox, StatusBadge } from '../../../components/ui';
import { type BrandKit, type BrandLogo, blankComposition, FORMATS, uploadBrandImage } from '../../studio/api';
import '../../studio/studio.css';

type Tab = 'templates' | 'brand-kit' | 'ia';

export default function AdminStudio() {
  const { aba = 'templates' } = useParams();
  const nav = useNavigate();
  const auth = useAuth();
  const tabs: [Tab, string, boolean][] = [
    ['templates', 'Templates', auth.can('content.edit') || auth.can('content.publish')],
    ['brand-kit', 'Brand Kit', auth.can('content.edit') || auth.can('content.publish')],
    ['ia', 'IA visual', auth.can('ai.configure')],
  ];
  const visible = tabs.filter((t) => t[2]);
  const tab = (visible.find((t) => t[0] === aba)?.[0] ?? visible[0]?.[0]) as Tab | undefined;
  return (
    <>
      <PageHead title="Marketing Studio" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Marketing Studio' }]}
        desc="Templates oficiais com campos editáveis, Brand Kit versionado e IA visual com limites internos."
        actions={<Link className="btn btn-secondary" to="/admin/studio/aprovacoes">Fila de aprovações</Link>} />
      {!tab ? <StateBox kind="forbidden" title="Sem acesso" text="Seu papel não gerencia o Marketing Studio." /> : (
        <>
          <div className="tabs" role="tablist" aria-label="Seções do Studio">
            {visible.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className="tab" onClick={() => nav(`/admin/studio/${k}`)}>{l}</button>)}
          </div>
          <div role="tabpanel">
            {tab === 'templates' && <Templates />}
            {tab === 'brand-kit' && <BrandKitTab />}
            {tab === 'ia' && <IaVisual />}
          </div>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ templates
function Templates() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState('retrato');
  const q = useQuery({
    queryKey: ['admin-templates'],
    queryFn: async () => {
      const { data, error } = await supabase.from('templates').select('id,title,status,updated_at,campaign_id,campaigns(title),template_versions!templates_current_version_fk(version)').order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as { id: string; title: string; status: string; updated_at: string; campaigns: { title: string } | null; template_versions: { version: number } | null }[];
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      const f = FORMATS.find((x) => x.key === format)!;
      const { data, error } = await supabase.from('templates').insert({ title: title.trim(), draft_composition: blankComposition(f.width, f.height, '#781215') as never, draft_editable: {} as never }).select('id').single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (id) => { void qc.invalidateQueries({ queryKey: ['admin-templates'] }); nav(`/admin/studio/templates/${id}`); },
  });
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Novo template</button>
      </div>
      <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0}
        emptyTitle="Nenhum template" emptyText="Crie templates oficiais para os franqueados personalizarem nos campos liberados.">
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th scope="col">Template</th><th scope="col">Campanha</th><th scope="col">Versão publicada</th><th scope="col">Status</th><th scope="col">Atualizado</th></tr></thead>
            <tbody>
              {(q.data ?? []).map((t) => (
                <tr key={t.id}>
                  <td><Link to={`/admin/studio/templates/${t.id}`}>{t.title}</Link></td>
                  <td>{t.campaigns?.title ?? '—'}</td>
                  <td>{t.template_versions ? `v${t.template_versions.version}` : '—'}</td>
                  <td><StatusBadge status={t.status} /></td>
                  <td>{fmtDateTime(t.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </QueryState>
      <Modal open={open} onOpenChange={setOpen} title="Novo template oficial">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2) create.mutate(); }}>
          {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
          <div className="field"><label htmlFor="nt-title">Título</label><input id="nt-title" className="input" required minLength={2} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="field"><label htmlFor="nt-format">Formato</label>
            <select id="nt-format" className="input" value={format} onChange={(e) => setFormat(e.target.value)}>{FORMATS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-primary" disabled={create.isPending}>Criar e editar</button></div>
        </form>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ Brand Kit
function LogoPreview({ path, alt }: { path: string; alt: string }) {
  const q = useQuery({ queryKey: ['studio-thumb', 'studio-brand', path], staleTime: 50 * 60_000, queryFn: async () => (await supabase.storage.from('studio-brand').createSignedUrl(path, 3600)).data?.signedUrl ?? null });
  return <div style={{ width: 72, height: 72, background: 'repeating-conic-gradient(var(--surface-muted) 0% 25%, var(--surface) 0% 50%) 50% / 12px 12px', borderRadius: 8, display: 'grid', placeItems: 'center' }}>
    {q.data ? <img src={q.data} alt={alt} style={{ maxWidth: 64, maxHeight: 64, objectFit: 'contain' }} /> : null}
  </div>;
}

function BrandKitTab() {
  const auth = useAuth();
  const qc = useQueryClient();
  const [published, setPublished] = useState<number | null>(null);
  const q = useQuery({
    queryKey: ['admin-brand-kits'],
    queryFn: async () => {
      const { data, error } = await supabase.from('brand_kit_versions').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as BrandKit[];
    },
  });
  const startDraft = useMutation({
    mutationFn: async () => {
      const last = (q.data ?? []).find((k) => k.status === 'published');
      const { error } = await supabase.from('brand_kit_versions').insert({
        colors: (last?.colors ?? ['#781215', '#FFD03C', '#E03535', '#FFE0AA', '#26130F', '#FFFFFF']) as never, logos: (last?.logos ?? []) as never,
        mandatory_text: last?.mandatory_text ?? null, notes: last?.notes ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-brand-kits'] }),
  });
  if (q.isPending) return <div className="card card-pad"><LoadingRows /></div>;
  if (q.error) return <StateBox kind="error" title="Não foi possível carregar" text={friendlyError(q.error)} />;
  const draft = q.data.find((k) => k.status === 'draft');
  const versions = q.data.filter((k) => k.status === 'published');
  return (
    <div className="layout-main-aside">
      <div className="stack">
        {published !== null && !draft && <Alert tone="success">Brand Kit v{published} publicado.</Alert>}
        {draft ? <DraftKit key={draft.id} kit={draft} canPublish={auth.can('content.publish')} onPublished={setPublished} /> : (
          <div className="card card-pad stack">
            <p>{versions.length ? `Versão vigente: v${versions[0]!.version}. Para alterar, crie um rascunho a partir dela.` : 'Nenhum Brand Kit publicado ainda.'}</p>
            {startDraft.error && <Alert tone="danger">{friendlyError(startDraft.error)}</Alert>}
            <div><button type="button" className="btn btn-primary" disabled={startDraft.isPending || !auth.can('content.edit')} onClick={() => { setPublished(null); startDraft.mutate(); }}>Criar rascunho</button></div>
          </div>
        )}
      </div>
      <aside className="card card-pad stack-sm">
        <h2 style={{ fontSize: 'var(--text-md)' }}>Versões publicadas</h2>
        {versions.length === 0 ? <p className="small muted">Nenhuma.</p> : (
          <ul className="list-plain stack-sm">
            {versions.map((k) => (
              <li key={k.id} className="small">
                <strong>v{k.version}</strong> · {fmtDate(k.published_at)} · {k.logos.length} logotipo(s)
                <div className="studio-swatches" style={{ marginTop: 4 }}>{k.colors.map((c) => <span key={c} className="swatch" style={{ background: c, width: 18, height: 18 }} title={c} />)}</div>
              </li>
            ))}
          </ul>
        )}
        <p className="xs muted">Versões publicadas são imutáveis. Templates guardam a versão do Brand Kit vigente na publicação.</p>
      </aside>
    </div>
  );
}

function DraftKit({ kit, canPublish, onPublished }: { kit: BrandKit; canPublish: boolean; onPublished: (v: number) => void }) {
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [colors, setColors] = useState<string[]>(kit.colors);
  const [logos, setLogos] = useState<BrandLogo[]>(kit.logos);
  const [mandatory, setMandatory] = useState(kit.mandatory_text ?? '');
  const [notes, setNotes] = useState(kit.notes ?? '');
  const [newColor, setNewColor] = useState('#781215');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const save = useMutation({
    mutationFn: async () => {
      const keys = new Set<string>();
      for (const l of logos) { if (!/^[a-z0-9_-]{1,40}$/i.test(l.key) || keys.has(l.key)) throw new Error(`Chave de logotipo inválida ou repetida: "${l.key}"`); keys.add(l.key); }
      const { error } = await supabase.from('brand_kit_versions').update({ colors: colors as never, logos: logos as never, mandatory_text: mandatory.trim() || null, notes: notes.trim() || null }).eq('id', kit.id);
      if (error) throw error;
    },
    onSuccess: () => setMsg({ tone: 'success', text: 'Rascunho salvo.' }),
    onError: (e) => setMsg({ tone: 'danger', text: friendlyError(e) }),
  });
  const upload = useMutation({
    mutationFn: async (f: File) => uploadBrandImage('logos', f),
    onSuccess: (r) => { const base = `logo${logos.length + 1}`; setLogos((l) => [...l, { key: l.some((x) => x.key === 'principal') ? base : 'principal', name: 'Novo logotipo', path: r.path }]); },
    onError: (e) => setMsg({ tone: 'danger', text: friendlyError(e) }),
  });
  const publish = useMutation({
    mutationFn: async () => { await save.mutateAsync(); const { data, error } = await supabase.rpc('publish_brand_kit', { p_id: kit.id }); if (error) throw error; return data as number; },
    onSuccess: (v) => { setConfirm(false); onPublished(v); void qc.invalidateQueries({ queryKey: ['admin-brand-kits'] }); void qc.invalidateQueries({ queryKey: ['brand-kit-published'] }); },
    onError: (e) => { setConfirm(false); setMsg({ tone: 'danger', text: friendlyError(e) }); },
  });
  const discard = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('brand_kit_versions').delete().eq('id', kit.id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-brand-kits'] }),
  });
  return (
    <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="row-between"><h2 style={{ fontSize: 'var(--text-md)' }}>Rascunho do Brand Kit</h2><StatusBadge status="draft" /></div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Alert tone="warning">Use somente logotipos e cores oficiais aprovados. Alterações na identidade visual exigem aprovação da franqueadora.</Alert>

      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 'var(--sp-2)' }}>Cores</legend>
        <div className="studio-swatches">
          {colors.map((c) => (
            <span key={c} className="row" style={{ gap: 4 }}>
              <span className="swatch" style={{ background: c }} />
              <span className="xs">{c}</span>
              <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} aria-label={`Remover cor ${c}`} onClick={() => setColors((x) => x.filter((y) => y !== c))}><Trash2 size={14} aria-hidden="true" /></button>
            </span>
          ))}
        </div>
        <div className="studio-color">
          <label htmlFor="bk-color" className="sr-only">Nova cor</label>
          <input id="bk-color" type="color" value={newColor} onChange={(e) => setNewColor(e.target.value.toUpperCase())} />
          <button type="button" className="btn btn-secondary btn-sm" disabled={colors.includes(newColor) || colors.length >= 24} onClick={() => setColors((x) => [...x, newColor.toUpperCase()])}>Adicionar cor</button>
        </div>
      </fieldset>

      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 'var(--sp-2)' }}>Logotipos oficiais</legend>
        {logos.length === 0 && <p className="small muted">Inclua ao menos um logotipo para publicar.</p>}
        {logos.map((l, i) => (
          <div key={l.path} className="row" style={{ alignItems: 'flex-end' }}>
            <LogoPreview path={l.path} alt={l.name} />
            <div className="field"><label htmlFor={`bk-name-${i}`}>Nome</label><input id={`bk-name-${i}`} className="input" maxLength={60} value={l.name} onChange={(e) => setLogos((x) => x.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} /></div>
            <div className="field"><label htmlFor={`bk-key-${i}`}>Chave</label><input id={`bk-key-${i}`} className="input" maxLength={40} value={l.key} onChange={(e) => setLogos((x) => x.map((y, j) => (j === i ? { ...y, key: e.target.value.trim() } : y)))} /></div>
            <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setLogos((x) => x.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden="true" />Remover</button>
          </div>
        ))}
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload.mutate(f); }} />
        <div><button type="button" className="btn btn-secondary btn-sm" disabled={upload.isPending || logos.length >= 12} onClick={() => file.current?.click()}><Upload size={14} aria-hidden="true" />{upload.isPending ? 'Enviando…' : 'Enviar logotipo (PNG com transparência)'}</button></div>
        <span className="hint">A chave identifica o logotipo nos templates (ex.: principal, branco). Fontes do Studio: Inter e Nunito.</span>
      </fieldset>

      <div className="field"><label htmlFor="bk-mand">Texto obrigatório (opcional)</label>
        <input id="bk-mand" className="input" maxLength={300} value={mandatory} onChange={(e) => setMandatory(e.target.value)} aria-describedby="bk-mand-h" />
        <span id="bk-mand-h" className="hint">Exibido no editor como lembrete (ex.: "Imagens ilustrativas. Consulte condições no app."). A revisão confere o uso.</span></div>
      <div className="field"><label htmlFor="bk-notes">Orientações de uso (opcional)</label><textarea id="bk-notes" className="textarea" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-ghost" disabled={discard.isPending} onClick={() => discard.mutate()}>Descartar rascunho</button>
        <button className="btn btn-secondary" disabled={save.isPending}>Salvar rascunho</button>
        {canPublish && <button type="button" className="btn btn-primary" disabled={publish.isPending || logos.length === 0} onClick={() => setConfirm(true)}>Publicar versão</button>}
      </div>
      <Modal open={confirm} onOpenChange={setConfirm} title="Publicar Brand Kit?" description="A versão publicada fica imutável e passa a valer para novos templates e criações livres.">
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirm(false)}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={publish.isPending} onClick={() => publish.mutate()}>Publicar</button>
        </div>
      </Modal>
    </form>
  );
}

// ------------------------------------------------------------------ IA visual
type Settings = { enabled: boolean; image_model: string; image_size: '1K' | '2K'; price_per_image_usd: number; monthly_budget_usd: number; user_daily_generations: number; background_removal_verified: boolean; updated_at: string };

function IaVisual() {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const q = useQuery({ queryKey: ['studio-settings'], queryFn: async () => { const { data, error } = await supabase.from('studio_settings').select('*').single(); if (error) throw error; return data as unknown as Settings; } });
  const usage = useQuery({
    queryKey: ['studio-usage'],
    queryFn: async () => {
      const [u, m] = await Promise.all([supabase.rpc('studio_usage_summary', { p_days: 30 }), supabase.rpc('studio_month_spend')]);
      if (u.error) throw u.error;
      return { days: (u.data ?? []) as { day: string; generations: number; failed: number; cost_usd: number }[], month: Number(m.data ?? 0) };
    },
  });
  if (q.isPending) return <div className="card card-pad"><LoadingRows /></div>;
  if (q.error || !q.data) return <StateBox kind="error" title="Não foi possível carregar" text="Verifique se sua sessão tem verificação em duas etapas ativa." />;
  return (
    <div className="layout-main-aside">
      <IaForm key={q.data.updated_at} initial={q.data} saved={saved} onChange={() => setSaved(false)} onSaved={() => { setSaved(true); void qc.invalidateQueries({ queryKey: ['studio-settings'] }); void qc.invalidateQueries({ queryKey: ['studio-status'] }); }} />
      <aside className="card card-pad stack-sm">
        <h2 style={{ fontSize: 'var(--text-md)' }}>Uso (30 dias)</h2>
        {usage.isPending ? <LoadingRows rows={2} /> : usage.error ? <p className="small muted">Indisponível.</p> : (
          <>
            <p className="small">Gasto no mês: <strong>US$ {usage.data.month.toFixed(4)}</strong> de US$ {Number(q.data.monthly_budget_usd).toFixed(2)}</p>
            {usage.data.days.length === 0 ? <p className="small muted">Nenhuma geração no período.</p> : (
              <table className="table"><thead><tr><th scope="col">Dia</th><th scope="col">Gerações</th><th scope="col">Falhas</th><th scope="col">Custo</th></tr></thead>
                <tbody>{usage.data.days.map((d) => <tr key={d.day}><td>{fmtDate(d.day)}</td><td>{d.generations}</td><td>{d.failed}</td><td>US$ {Number(d.cost_usd).toFixed(4)}</td></tr>)}</tbody></table>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function IaForm({ initial, saved, onChange, onSaved }: { initial: Settings; saved: boolean; onChange: () => void; onSaved: () => void }) {
  const [s, setS] = useState(initial);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { onChange(); setS((p) => ({ ...p, [k]: v })); };
  const noPrice = Number(s.price_per_image_usd) <= 0;
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('studio_settings').update({
        enabled: s.enabled, image_model: s.image_model.trim(), image_size: s.image_size, price_per_image_usd: Number(s.price_per_image_usd),
        monthly_budget_usd: Number(s.monthly_budget_usd), user_daily_generations: Number(s.user_daily_generations),
      }).eq('id', true);
      if (error) throw error;
    },
    onSuccess: onSaved,
  });
  return (
    <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); if (!(s.enabled && noPrice)) save.mutate(); }}>
      {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
      {saved && <Alert tone="success">Configuração salva.</Alert>}
      <label className="toggle"><input type="checkbox" checked={s.enabled} onChange={(e) => set('enabled', e.target.checked)} />IA visual ligada para a rede</label>
      {s.enabled && noPrice && <Alert tone="warning" title="Informe o preço por imagem antes de ligar.">Sem preço, o orçamento mensal não consegue limitar o gasto.</Alert>}
      <p className="hint">A chave do provedor fica nos segredos das Edge Functions (GEMINI_API_KEY) e nunca aparece aqui. Sem créditos ou cobranças para os usuários. Última alteração: {fmtDateTime(initial.updated_at)}.</p>
      <div className="form-grid">
        <div className="field"><label htmlFor="iv-model">Modelo de imagem</label><input id="iv-model" className="input" maxLength={80} value={s.image_model} onChange={(e) => set('image_model', e.target.value)} aria-describedby="iv-model-h" />
          <span id="iv-model-h" className="hint">Identificador exato da Gemini API; confirme na documentação oficial.</span></div>
        <div className="field"><label htmlFor="iv-size">Resolução</label>
          <select id="iv-size" className="input" value={s.image_size} onChange={(e) => set('image_size', e.target.value as '1K')}><option value="1K">1K</option><option value="2K">2K</option></select></div>
        <div className="field"><label htmlFor="iv-price">Preço por imagem (US$)</label><input id="iv-price" className="input" type="number" min={0} step={0.0001} value={String(s.price_per_image_usd)} onChange={(e) => set('price_per_image_usd', e.target.value as never)} /></div>
        <div className="field"><label htmlFor="iv-budget">Orçamento mensal da rede (US$)</label><input id="iv-budget" className="input" type="number" min={0} step={0.01} value={String(s.monthly_budget_usd)} onChange={(e) => set('monthly_budget_usd', e.target.value as never)} /></div>
        <div className="field"><label htmlFor="iv-daily">Imagens por usuário por dia</label><input id="iv-daily" className="input" type="number" min={1} max={500} value={String(s.user_daily_generations)} onChange={(e) => set('user_daily_generations', e.target.value as never)} /></div>
      </div>
      <p className="small muted">Remoção de fundo: {s.background_removal_verified ? 'validada' : 'desativada até validação com a conta real do provedor'}.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-primary" disabled={save.isPending || (s.enabled && noPrice)}>Salvar configuração</button></div>
    </form>
  );
}
