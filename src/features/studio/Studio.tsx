// Marketing Studio — lista de projetos do usuário e criação de nova peça (template oficial ou criação livre).
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, LayoutTemplate, Plus, Trash2, Wand2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDateTime } from '../../lib/format';
import { Alert, Modal, PageHead, QueryState, StateBox } from '../../components/ui';
import { Thumb } from './Canvas';
import {
  blankComposition, type Composition, FORMATS, type Project, STATUS_LABEL, usePublishedBrandKit, useResolver, validateComposition,
} from './api';
import './studio.css';

type Scope = { id: string | null; label: string };

export function useStudioScopes(): Scope[] {
  const auth = useAuth();
  const scopes: Scope[] = [];
  for (const m of auth.active) {
    if (m.role_scope === 'franchise' && m.franchise_id && m.permissions.includes('studio.create') && !scopes.some((s) => s.id === m.franchise_id)) {
      scopes.push({ id: m.franchise_id, label: m.franchise_name ?? 'Franquia' });
    }
  }
  if (auth.can('studio.create') && auth.isNetwork && auth.active.some((m) => m.role_scope === 'network' && m.permissions.includes('studio.create'))) {
    scopes.push({ id: null, label: 'Equipe da franqueadora (rede)' });
  }
  return scopes;
}

function ProjectThumb({ comp, label, logos }: { comp: Composition; label: string; logos: { key: string; name: string; path: string }[] }) {
  const { resolve } = useResolver(comp, logos);
  return <Thumb comp={comp} resolve={resolve} label={label} />;
}

export default function Studio() {
  const qc = useQueryClient();
  const scopes = useStudioScopes();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.has('campanha') || params.has('novo'));
  const [del, setDel] = useState<Project | null>(null);
  const kit = usePublishedBrandKit();
  const logos = kit.data?.logos ?? [];
  const q = useQuery({
    queryKey: ['studio-projects'],
    queryFn: async () => {
      const uid = (await supabase.auth.getUser()).data.user?.id ?? '';
      const { data, error } = await supabase.from('studio_projects').select('id,title,kind,status,composition,updated_at,franchise_id,owner_id')
        .eq('owner_id', uid).order('updated_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as Project[];
    },
  });
  const dup = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc('studio_duplicate', { p_project: id }); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['studio-projects'] }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from('studio_projects').delete().eq('id', id); if (error) throw error; },
    onSuccess: () => { setDel(null); void qc.invalidateQueries({ queryKey: ['studio-projects'] }); },
  });

  if (scopes.length === 0) {
    return (
      <>
        <PageHead title="Marketing Studio" crumbs={[{ to: '/portal/marketing', label: 'Marketing' }, { label: 'Studio' }]} />
        <StateBox kind="forbidden" title="Sem acesso ao Studio" text="Seu papel não permite criar peças. Fale com o titular da franquia." />
      </>
    );
  }
  return (
    <>
      <PageHead title="Marketing Studio" crumbs={[{ to: '/portal/marketing', label: 'Marketing' }, { label: 'Studio' }]}
        desc="Personalize templates oficiais ou crie peças próprias. Criações livres passam por aprovação antes da exportação."
        actions={<button type="button" className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Nova peça</button>} />
      {(dup.error || remove.error) && <div style={{ marginBottom: 'var(--sp-4)' }}><Alert tone="danger">{friendlyError(dup.error ?? remove.error)}</Alert></div>}
      <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0}
        emptyTitle="Nenhuma peça ainda" emptyText="Comece por um template oficial da campanha ou crie uma peça livre.">
        <div className="grid grid-auto">
          {(q.data ?? []).map((p) => {
            const comp = validateComposition(p.composition);
            const [label, tone] = p.kind === 'template' ? ['Template oficial', 'badge-brand'] : STATUS_LABEL[p.status];
            return (
              <article key={p.id} className="card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <Link to={`/portal/studio/${p.id}`} tabIndex={-1} aria-hidden="true">
                  {comp.ok ? <ProjectThumb comp={comp.value} label={`Miniatura de ${p.title}`} logos={logos} /> : <div className="studio-card-preview" />}
                </Link>
                <div className="card-body stack-sm" style={{ flex: 1 }}>
                  <Link to={`/portal/studio/${p.id}`} style={{ fontWeight: 700, color: 'inherit', textDecoration: 'none' }}>{p.title}</Link>
                  <div className="row" style={{ gap: 6 }}>
                    <span className={`badge ${tone}`}>{label}</span>
                    {p.kind === 'template' && p.status !== 'draft' && <span className={`badge ${STATUS_LABEL[p.status][1]}`}>{STATUS_LABEL[p.status][0]}</span>}
                  </div>
                  <span className="xs muted">Atualizado em {fmtDateTime(p.updated_at)}</span>
                  <div className="row" style={{ marginTop: 'auto' }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => dup.mutate(p.id)} disabled={dup.isPending}><Copy size={14} aria-hidden="true" />Duplicar</button>
                    <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} disabled={p.status === 'in_review'} onClick={() => setDel(p)}><Trash2 size={14} aria-hidden="true" />Excluir</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </QueryState>
      <NewProject open={open} onOpenChange={(o) => { setOpen(o); if (!o && (params.has('campanha') || params.has('novo'))) setParams({}, { replace: true }); }}
        scopes={scopes} campaignId={params.get('campanha')} logos={logos} />
      <Modal open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Excluir peça?" description={`"${del?.title ?? ''}" será excluída. Arquivos já exportados continuam registrados no histórico.`}>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setDel(null)}>Cancelar</button>
          <button type="button" className="btn btn-danger" disabled={remove.isPending} onClick={() => del && remove.mutate(del.id)}>Excluir</button>
        </div>
      </Modal>
    </>
  );
}

type TemplateCard = { id: string; title: string; description: string | null; campaign_id: string | null; template_versions: { composition: Composition } | null };

function NewProject({ open, onOpenChange, scopes, campaignId, logos }: {
  open: boolean; onOpenChange: (o: boolean) => void; scopes: Scope[]; campaignId: string | null; logos: { key: string; name: string; path: string }[];
}) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'template' | 'free'>('template');
  const [scope, setScope] = useState<string>(scopes[0]?.id ?? 'rede');
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<string>('retrato');
  const scopeId = scope === 'rede' ? null : scope;
  const templates = useQuery({
    queryKey: ['studio-templates-visible'], enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from('templates').select('id,title,description,campaign_id,template_versions!templates_current_version_fk(composition)')
        .eq('status', 'published').order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as TemplateCard[];
    },
  });
  const list = (templates.data ?? []).filter((t) => !campaignId || t.campaign_id === campaignId);
  const create = useMutation({
    mutationFn: async (templateId?: string) => {
      const r = templateId
        ? await supabase.rpc('studio_create_from_template', { p_template: templateId, p_franchise: scopeId as string })
        : await supabase.rpc('studio_create_project', { p_title: title.trim() || 'Nova peça', p_franchise: scopeId as string, p_composition: blankComposition(FORMATS.find((f) => f.key === format)!.width, FORMATS.find((f) => f.key === format)!.height) as never });
      if (r.error) throw r.error;
      return r.data as string;
    },
    onSuccess: (id) => { void qc.invalidateQueries({ queryKey: ['studio-projects'] }); onOpenChange(false); nav(`/portal/studio/${id}`); },
  });
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Nova peça" description="Templates oficiais exportam direto; criações livres precisam de aprovação." wide>
      <div className="stack">
        {create.error && <Alert tone="danger">{friendlyError(create.error)}</Alert>}
        {scopes.length > 1 && (
          <div className="field">
            <label htmlFor="np-scope">Criar para</label>
            <select id="np-scope" className="input" value={scope} onChange={(e) => setScope(e.target.value)}>
              {scopes.map((s) => <option key={s.id ?? 'rede'} value={s.id ?? 'rede'}>{s.label}</option>)}
            </select>
          </div>
        )}
        <div className="tabs" role="tablist" aria-label="Tipo de peça">
          <button type="button" role="tab" aria-selected={tab === 'template'} className="tab" onClick={() => setTab('template')}><LayoutTemplate size={14} aria-hidden="true" /> Template oficial</button>
          <button type="button" role="tab" aria-selected={tab === 'free'} className="tab" onClick={() => setTab('free')}><Wand2 size={14} aria-hidden="true" /> Criação livre</button>
        </div>
        {tab === 'template' ? (
          <QueryState isPending={templates.isPending} error={templates.error} onRetry={() => templates.refetch()} empty={list.length === 0}
            emptyTitle={campaignId ? 'Nenhum template nesta campanha' : 'Nenhum template disponível'} emptyText="A franqueadora ainda não publicou templates para você. Você pode fazer uma criação livre.">
            {campaignId && <p className="small muted">Mostrando templates da campanha selecionada.</p>}
            <div className="grid grid-auto">
              {list.map((t) => (
                <button key={t.id} type="button" className="card" style={{ padding: 0, overflow: 'hidden', textAlign: 'left', cursor: 'pointer' }} disabled={create.isPending} onClick={() => create.mutate(t.id)}>
                  {t.template_versions && validateComposition(t.template_versions.composition).ok
                    ? <ProjectThumb comp={t.template_versions.composition} label={`Modelo ${t.title}`} logos={logos} /> : <div className="studio-card-preview" />}
                  <span className="card-body" style={{ display: 'block' }}>
                    <strong>{t.title}</strong>
                    {t.description && <span className="small muted" style={{ display: 'block' }}>{t.description}</span>}
                  </span>
                </button>
              ))}
            </div>
          </QueryState>
        ) : (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); create.mutate(undefined); }}>
            <div className="form-grid">
              <div className="field"><label htmlFor="np-title">Nome da peça</label><input id="np-title" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Promoção de sábado" /></div>
              <div className="field"><label htmlFor="np-format">Formato</label>
                <select id="np-format" className="input" value={format} onChange={(e) => setFormat(e.target.value)}>{FORMATS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select></div>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" disabled={create.isPending}>Criar e abrir o editor</button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
