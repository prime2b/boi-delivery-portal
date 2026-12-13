import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Bot, Download, FileUp, History, Pencil, RefreshCw, RotateCcw, Search, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { safeFileName } from '../../../lib/storage';
import { Alert, Modal, PageHead, Progress, QueryState } from '../../../components/ui';
import { useBkAssets, useBkCategories, useThumbs } from '../../brandkit/queries';
import { STATUS, VISIBILITY, downloadAsset, fmtBytes, meta, type BkAsset } from '../../brandkit/shared';
import FoldersSection from '../../brandkit/Folders';
import { buildPlan, readCatalog, runImport, sha256Of, type Plan, type ReportRow } from './importer';
import '../../../styles/brandkit.css';

const PAGE = 50;
type Tab = 'ativos' | 'pastas' | 'importar' | 'atividade';

// ---------------------------------------------------------------- importação do catálogo oficial (roda no navegador, com a sessão do próprio admin)
function Importer() {
  const qc = useQueryClient();
  const [cat, setCat] = useState<File | null>(null); const [zips, setZips] = useState<File[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null); const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [prog, setProg] = useState<{ phase: string; done: number; total: number } | null>(null); const [err, setErr] = useState('');
  const stop = useRef({ stop: false });
  const validate = async () => {
    setErr(''); setPlan(null); setRows(null);
    try {
      if (!cat) throw new Error('Escolha o arquivo do catálogo (JSON).');
      const c = await readCatalog(cat); setProg({ phase: 'Conferindo arquivos e SHA-256', done: 0, total: c.assets.length });
      setPlan(await buildPlan(c, zips, (done, total) => setProg({ phase: 'Conferindo arquivos e SHA-256', done, total })));
    } catch (e) { setErr(friendlyError(e)); } finally { setProg(null); }
  };
  const run = async () => {
    if (!plan) return; setErr(''); stop.current = { stop: false };
    try { const r = await runImport(plan, (done, total) => setProg({ phase: 'Enviando e registrando', done, total }), stop.current); setRows(r); await qc.invalidateQueries({ queryKey: ['bk-assets'] }); }
    catch (e) { setErr(friendlyError(e)); } finally { setProg(null); }
  };
  const count = (s: PlanItemState) => plan?.items.filter((i) => i.state === s).length ?? 0;
  const summary = rows ? Object.entries(rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.result]: (m[r.result] ?? 0) + 1 }), {})) : [];
  return (
    <div className="stack">
      <Alert tone="info" title="Como funciona.">Escolha o catálogo oficial (JSON) e os ZIPs do kit. Tudo é conferido aqui no seu navegador (caminho e SHA-256) antes de qualquer envio. Os itens entram <strong>ocultos e em revisão</strong>: nada é publicado sozinho. Repetir a importação não duplica nada, e arquivos idênticos ocupam um só espaço.</Alert>
      {err && <Alert tone="danger">{err}</Alert>}
      <div className="card card-pad stack">
        <div className="field"><label htmlFor="imp-cat">Catálogo de ativos (JSON)</label><input id="imp-cat" className="input" type="file" accept="application/json,.json" onChange={(e) => { setCat(e.target.files?.[0] ?? null); setPlan(null); setRows(null); }} /></div>
        <div className="field"><label htmlFor="imp-zip">Pacotes ZIP (um ou mais)</label><input id="imp-zip" className="input" type="file" multiple accept=".zip,application/zip" onChange={(e) => { setZips(Array.from(e.target.files ?? [])); setPlan(null); setRows(null); }} />
          <span className="xs muted">O nome de cada ZIP deve ser o mesmo listado no catálogo. {zips.length ? `${zips.length} selecionado(s): ${zips.map((z) => z.name).join(', ')}` : ''}</span></div>
        <div><button className="btn btn-primary" disabled={!cat || !zips.length || !!prog} onClick={() => void validate()}><ShieldCheck size={16} aria-hidden="true" />Validar e pré-visualizar</button></div>
      </div>
      {prog && <div className="card card-pad stack-sm" role="status"><Progress value={prog.total ? Math.round((prog.done / prog.total) * 100) : 0} label={prog.phase} /><p className="small" style={{ margin: 0 }}>{prog.phase}: {prog.done} de {prog.total}</p>
        {prog.phase.startsWith('Enviando') && <button className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => { stop.current.stop = true; }}>Pausar após o item atual</button>}</div>}
      {plan && !rows && (
        <div className="card card-pad stack">
          <h2 style={{ fontSize: 'var(--text-md)' }}>Prévia da importação · catálogo v{plan.catalog.version}</h2>
          <ul className="small stack-sm" style={{ margin: 0, paddingLeft: 18 }}>
            {Object.entries(plan.packages).map(([k, v]) => <li key={k}><strong>{k}</strong>: {v === 'presente' ? 'recebido' : 'NÃO recebido (os itens desse pacote serão ignorados e listados no relatório)'}</li>)}
            <li>{count('ok')} arquivo(s) conferidos e prontos ({fmtBytes(plan.totalBytes)})</li>
            <li>{plan.duplicates} duplicado(s) por SHA-256: o arquivo é enviado uma vez e reutilizado</li>
            <li>{count('missing-package') + count('missing-file')} sem arquivo · {count('sha-mismatch')} com SHA divergente</li>
            <li>{plan.pending.length} item(ns) “em desenvolvimento” serão registrados sem arquivo</li>
          </ul>
          <div className="row"><button className="btn btn-primary" disabled={!!prog || count('ok') === 0} onClick={() => void run()}><FileUp size={16} aria-hidden="true" />Importar {count('ok')} arquivo(s)</button></div>
        </div>
      )}
      {rows && (
        <div className="card card-pad stack">
          <h2 style={{ fontSize: 'var(--text-md)' }}>Relatório da importação</h2>
          <p className="small" role="status">{summary.map(([k, n]) => `${n} ${({ created: 'criados', skipped: 'já existiam', versioned: 'nova versão', missing: 'sem arquivo', failed: 'com falha' } as Record<string, string>)[k]}`).join(' · ')}</p>
          {rows.some((r) => r.result === 'failed' || r.result === 'missing') && <ul className="small" style={{ maxHeight: 220, overflow: 'auto' }}>{rows.filter((r) => r.result === 'failed' || r.result === 'missing').map((r) => <li key={r.id}><strong>{r.title}</strong>: {r.detail}</li>)}</ul>}
          <div className="row"><button className="btn btn-secondary btn-sm" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' })); a.download = 'relatorio-importacao-brand-kit.json'; a.click(); }}>Baixar relatório (JSON)</button>
            <span className="small muted">Próximo passo: revise na aba Ativos e libere para a rede.</span></div>
        </div>
      )}
    </div>
  );
}
type PlanItemState = Plan['items'][number]['state'];

// ---------------------------------------------------------------- ativos
function AssetEditor({ a, cats, canPublish, onClose }: { a: BkAsset; cats: { id: string; name: string; parent_id: string | null }[]; canPublish: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ title: a.title, description: a.description ?? '', category_id: a.category_id, tags: a.tags.join(', '), is_featured: a.is_featured, sort_order: a.sort_order, folder: meta(a, 'folder') ?? '' });
  const [prog, setProg] = useState(0); const [err, setErr] = useState(''); const file = useRef<HTMLInputElement>(null);
  const hist = useQuery({ queryKey: ['bk-versions', a.id], queryFn: async () => { const { data, error } = await supabase.from('brand_kit_asset_versions').select('version,change_description,created_at,file_size').eq('asset_id', a.id).order('version', { ascending: false }); if (error) throw error; return data; } });
  const inv = async () => { await qc.invalidateQueries({ queryKey: ['bk-assets'] }); await qc.invalidateQueries({ queryKey: ['bk-versions', a.id] }); };
  const save = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('brand_kit_assets').update({ title: f.title.trim(), description: f.description.trim() || null, category_id: f.category_id, tags: [...new Set(f.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20), is_featured: f.is_featured, sort_order: Number(f.sort_order) || 100, metadata: (f.folder.trim() ? { ...a.metadata, folder: f.folder.trim().replace(/^\/+|\/+$/g, '') } : Object.fromEntries(Object.entries(a.metadata).filter(([k]) => k !== 'folder'))) as never }).eq('id', a.id); if (error) throw error; },
    onSuccess: async () => { await inv(); onClose(); }, onError: (e) => setErr(friendlyError(e)),
  });
  const replace = useMutation({
    mutationFn: async (fl: File) => {
      if (fl.size > 100 * 1024 * 1024) throw new Error('Arquivo acima de 100 MB.');
      const sha = await sha256Of(fl); const path = `files/${sha}/${safeFileName(fl.name)}`;
      const { error: ue } = await supabase.storage.from('brand-kit').upload(path, fl, { contentType: fl.type || 'application/octet-stream', upsert: false });
      if (ue && !/already exists|Duplicate/i.test(ue.message)) throw ue;
      let w: number | null = null, h: number | null = null;
      if (fl.type.startsWith('image/') && fl.type !== 'image/svg+xml') { const b = await createImageBitmap(fl); w = b.width; h = b.height; b.close(); }
      setProg(80);
      const { error } = await supabase.rpc('replace_brand_kit_asset', { p_asset: a.id, p_storage_path: path, p_thumbnail_path: null as never, p_sha256: sha, p_size: fl.size, p_mime: fl.type, p_width: w as never, p_height: h as never, p_note: 'Arquivo substituído pelo painel' });
      if (error) throw error;
    },
    onSuccess: async () => { setProg(0); await inv(); }, onError: (e) => { setProg(0); setErr(friendlyError(e)); },
  });
  return (
    <Modal open onOpenChange={(o) => { if (!o) onClose(); }} title="Editar ativo" wide>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {err && <Alert tone="danger">{err}</Alert>}
        <div className="field"><label htmlFor="be-t">Nome</label><input id="be-t" className="input" maxLength={160} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div className="field"><label htmlFor="be-d">Descrição / orientação de uso</label><textarea id="be-d" className="textarea" rows={3} maxLength={1500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="grid grid-2">
          <div className="field"><label htmlFor="be-c">Categoria</label><select id="be-c" className="select" value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>{cats.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.name}</option>)}</select></div>
          <div className="field"><label htmlFor="be-o">Ordem</label><input id="be-o" className="input" type="number" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: Number(e.target.value) })} /></div>
        </div>
        <div className="field"><label htmlFor="be-p">Pasta (opcional)</label><input id="be-p" className="input" maxLength={120} placeholder="Ex.: Posts/Dezembro ou Logotipos/Versões" value={f.folder} onChange={(e) => setF({ ...f, folder: e.target.value })} />
          <span className="xs muted">Define em qual pasta o arquivo aparece na aba Pastas. Use / para subpastas. Em branco, vale a pasta de origem do catálogo.</span></div>
        <div className="field"><label htmlFor="be-g">Etiquetas (vírgula)</label><input id="be-g" className="input" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></div>
        <label className="toggle"><input type="checkbox" checked={f.is_featured} onChange={(e) => setF({ ...f, is_featured: e.target.checked })} />Destaque</label>
        <div className="card card-body stack-sm">
          <strong className="small">Arquivo · versão {a.version}</strong>
          <span className="xs muted">{a.storage_path ? `${a.mime_type} · ${fmtBytes(a.file_size)}` : 'Sem arquivo (item em desenvolvimento)'}. Substituir cria uma nova versão, volta o item para revisão e tira a liberação até nova aprovação.</span>
          <input ref={file} type="file" hidden onChange={(e) => { const fl = e.target.files?.[0]; e.target.value = ''; if (fl) { setErr(''); setProg(30); replace.mutate(fl); } }} />
          {prog > 0 && <Progress value={prog} label="Enviando nova versão" />}
          <div><button type="button" className="btn btn-secondary btn-sm" disabled={replace.isPending} onClick={() => file.current?.click()}><Upload size={14} aria-hidden="true" />{replace.isPending ? 'Enviando…' : 'Substituir arquivo'}</button></div>
          {hist.data && hist.data.length > 0 && <ul className="small" style={{ margin: 0 }}>{hist.data.map((v) => <li key={v.version}>v{v.version} · {fmtDateTime(v.created_at)}{v.change_description ? ` · ${v.change_description}` : ''}</li>)}</ul>}
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={save.isPending}>Salvar</button></div>
        {!canPublish && <p className="xs muted">Aprovar, liberar e marcar referência de IA exige permissão de publicação.</p>}
      </form>
    </Modal>
  );
}

function Assets() {
  const auth = useAuth(); const qc = useQueryClient();
  const canPublish = auth.can('content.publish');
  const assets = useBkAssets({ admin: true }); const cats = useBkCategories();
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [status, setStatus] = useState(''); const [vis, setVis] = useState(''); const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set()); const [edit, setEdit] = useState<BkAsset | null>(null); const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [bulk, setBulk] = useState(false); const [bStatus, setBStatus] = useState('approved'); const [bVis, setBVis] = useState('franchisees');
  const all = useMemo(() => assets.data ?? [], [assets.data]); const cs = useMemo(() => cats.data ?? [], [cats.data]);
  const catName = (id: string) => cs.find((c) => c.id === id)?.name ?? '';
  const list = useMemo(() => { const t = q.trim().toLowerCase(); return all.filter((a) => (!cat || a.category_id === cat || cs.find((c) => c.id === a.category_id)?.parent_id === cat) && (!status || a.status === status) && (!vis || a.visibility === vis) && (!t || `${a.title} ${a.tags.join(' ')} ${meta(a, 'path') ?? ''}`.toLowerCase().includes(t))); }, [all, cs, q, cat, status, vis]);
  const pageItems = list.slice(page * PAGE, page * PAGE + PAGE);
  const thumbs = useThumbs(pageItems.map((a) => a.thumbnail_path));
  const inv = () => qc.invalidateQueries({ queryKey: ['bk-assets'] });
  const ids = (l: BkAsset[]) => l.map((a) => a.id);
  const chosen = all.filter((a) => sel.has(a.id));
  const act = useMutation({
    mutationFn: async (fn: () => Promise<string>) => fn(),
    onSuccess: async (t) => { setMsg({ tone: 'success', text: t }); setSel(new Set()); await inv(); }, onError: (e) => setMsg({ tone: 'danger', text: friendlyError(e) }),
  });
  const setSV = async (l: BkAsset[], s: string, v?: string) => { const { data, error } = await supabase.rpc('set_brand_kit_status', { p_ids: ids(l), p_status: s, p_visibility: v as never }); if (error) throw error; return data as number; };
  // "Liberar conforme o catálogo": usa o status e o acesso sugeridos no catálogo; itens técnicos/em validação ficam de fora.
  const applyCatalog = async (l: BkAsset[]) => {
    const groups = new Map<string, BkAsset[]>(); let skipped = 0;
    for (const a of l) {
      const cs_ = meta(a, 'catalog_status'); const acc = meta(a, 'suggested_access') === 'franqueadora' ? 'franchisor' : 'franchisees';
      const st = a.asset_type === 'placeholder' ? 'in_development' : cs_ === 'referencia-historica' ? 'historical_reference' : cs_ === 'disponivel' || cs_ === 'referencia-comercial' ? 'approved' : null;
      if (!st) { skipped++; continue; }
      const k = `${st}|${acc}`; groups.set(k, [...(groups.get(k) ?? []), a]);
    }
    let n = 0; for (const [k, g] of groups) { const [st, v] = k.split('|'); n += await setSV(g, st!, v); }
    return `${n} item(ns) liberado(s) conforme o catálogo${skipped ? `; ${skipped} ficaram em revisão (técnicos ou em validação)` : ''}.`;
  };
  const pending = all.filter((a) => a.status === 'in_review' && a.visibility === 'hidden');
  return (
    <div className="stack">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {canPublish && pending.length > 0 && <div className="bk-note small row-between"><span><strong>{pending.length} item(ns) importados aguardam sua aprovação.</strong> Nada aparece para a rede até você liberar.</span>
        <button className="btn btn-primary btn-sm" disabled={act.isPending} onClick={() => act.mutate(() => applyCatalog(pending))}>Liberar conforme o catálogo</button></div>}
      <div className="card card-body stack-sm">
        <div className="search gal-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar ativos" placeholder="Buscar por nome, etiqueta ou caminho" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>
        <div className="bk-filter-row">
          <label className="bk-filter"><span className="xs">Categoria</span><select className="select" value={cat} onChange={(e) => { setCat(e.target.value); setPage(0); }}><option value="">Todas</option>{cs.filter((c) => !c.parent_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="bk-filter"><span className="xs">Status</span><select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}><option value="">Todos</option>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="bk-filter"><span className="xs">Visibilidade</span><select className="select" value={vis} onChange={(e) => { setVis(e.target.value); setPage(0); }}><option value="">Todas</option>{Object.entries(VISIBILITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        </div>
        <div className="row">
          <button className="btn btn-ghost btn-sm" disabled={list.length === 0 || list.every((a) => sel.has(a.id))} onClick={() => setSel(new Set(list.map((a) => a.id)))}>Selecionar todos ({list.length})</button>
          {sel.size > 0 && <span className="small" role="status">{sel.size} selecionado(s) para ações em lote</span>}
        </div>
        {sel.size > 0 && <div className="row">
          {canPublish && <><button className="btn btn-secondary btn-sm" onClick={() => setBulk(true)}>Aprovar / liberar…</button>
            <button className="btn btn-secondary btn-sm" onClick={() => act.mutate(() => applyCatalog(chosen))}>Liberar conforme o catálogo</button>
            <button className="btn btn-secondary btn-sm" onClick={() => act.mutate(async () => `${await setSV(chosen, 'archived')} arquivado(s).`)}><Archive size={14} aria-hidden="true" />Arquivar</button>
            <button className="btn btn-secondary btn-sm" onClick={() => act.mutate(async () => { const { data, error } = await supabase.rpc('set_brand_kit_ai_reference', { p_ids: ids(chosen), p_enabled: true }); if (error) throw error; return `${data} marcado(s) como referência de IA.`; })}><Bot size={14} aria-hidden="true" />Referência de IA</button></>}
          <button className="btn btn-ghost btn-sm" onClick={() => setSel(new Set())}>Limpar seleção</button></div>}
      </div>
      <div className="card">
        <QueryState isPending={assets.isPending} error={assets.error} onRetry={() => assets.refetch()} empty={list.length === 0} emptyTitle="Nenhum ativo" emptyText="Importe o catálogo oficial na aba Importar ou envie arquivos.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Ativos do Brand Kit">
            <table>
              <caption className="sr-only">Ativos do Brand Kit</caption>
              <thead><tr><th scope="col"><input type="checkbox" aria-label="Selecionar todos desta página" checked={pageItems.length > 0 && pageItems.every((a) => sel.has(a.id))} onChange={(e) => setSel((s0) => { const n = new Set(s0); for (const a of pageItems) { if (e.target.checked) n.add(a.id); else n.delete(a.id); } return n; })} /></th><th scope="col">Ativo</th><th scope="col">Categoria</th><th scope="col">Status</th><th scope="col">Visibilidade</th><th scope="col">v</th><th scope="col">IA</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>{pageItems.map((a) => {
                const [st, tone] = STATUS[a.status] ?? [a.status, '']; const th = thumbs.data?.[a.thumbnail_path ?? ''];
                return <tr key={a.id}>
                  <td><input type="checkbox" aria-label={`Selecionar ${a.title}`} checked={sel.has(a.id)} onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(a.id); else n.delete(a.id); return n; })} /></td>
                  <td><div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}><span style={{ width: 44, height: 44, background: 'var(--surface-muted)', borderRadius: 8, overflow: 'hidden', flex: 'none', display: 'grid', placeItems: 'center' }}>{th ? <img src={th} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} loading="lazy" /> : null}</span>
                    <span><strong className="small">{a.title}</strong><span className="xs muted" style={{ display: 'block' }}>{fmtBytes(a.file_size)}{a.width ? ` · ${a.width}×${a.height}` : ''}</span></span></div></td>
                  <td className="small">{catName(a.category_id)}</td><td><span className={`badge ${tone}`}>{st}</span></td><td className="small">{VISIBILITY[a.visibility]?.split(' (')[0]}</td><td className="small">{a.version}</td>
                  <td>{a.ai_reference_enabled ? <Bot size={16} aria-label="Referência de IA ativada" /> : <span className="muted">—</span>}</td>
                  <td><span className="row" style={{ gap: 0, flexWrap: 'nowrap' }}>
                    {a.storage_path && <button className="icon-btn" aria-label={`Baixar ${a.title}`} title="Baixar o arquivo original" onClick={() => { downloadAsset(a).catch((e) => setMsg({ tone: 'danger', text: friendlyError(e) })); }}><Download size={16} aria-hidden="true" /></button>}
                    <button className="icon-btn" aria-label={`Editar ${a.title}`} onClick={() => setEdit(a)}><Pencil size={16} aria-hidden="true" /></button>
                    {canPublish && (a.status === 'archived'
                      ? <><button className="icon-btn" aria-label={`Restaurar ${a.title}`} onClick={() => act.mutate(async () => `${await setSV([a], 'in_review', 'hidden')} restaurado(s) para revisão.`)}><RotateCcw size={16} aria-hidden="true" /></button>
                        <button className="icon-btn" aria-label={`Excluir ${a.title}`} onClick={() => { if (window.confirm(`Excluir definitivamente “${a.title}”?`)) act.mutate(async () => { const { error } = await supabase.rpc('delete_brand_kit_asset', { p_asset: a.id }); if (error) throw error; return 'Item excluído.'; }); }}><Trash2 size={16} aria-hidden="true" /></button></>
                      : <button className="icon-btn" aria-label={`Arquivar ${a.title}`} onClick={() => act.mutate(async () => `${await setSV([a], 'archived')} arquivado(s).`)}><Archive size={16} aria-hidden="true" /></button>)}
                  </span></td></tr>;
              })}</tbody>
            </table>
          </div>
          <div className="card-body row-between"><button className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Anterior</button><span className="xs muted">{list.length} ativo(s) · página {page + 1} de {Math.max(1, Math.ceil(list.length / PAGE))}</span><button className="btn btn-secondary btn-sm" disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage((p) => p + 1)}>Próxima</button></div>
        </QueryState>
      </div>
      {edit && <AssetEditor a={edit} cats={cs} canPublish={canPublish} onClose={() => setEdit(null)} />}
      <Modal open={bulk} onOpenChange={setBulk} title="Aprovar e liberar" description={`${sel.size} item(ns) selecionado(s). A liberação para a rede só vale para itens aprovados ou referências.`}>
        <div className="stack">
          <div className="field"><label htmlFor="bs">Status</label><select id="bs" className="select" value={bStatus} onChange={(e) => setBStatus(e.target.value)}>{Object.entries(STATUS).filter(([k]) => k !== 'archived').map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="bv">Visibilidade</label><select id="bv" className="select" value={bVis} onChange={(e) => setBVis(e.target.value)}>{Object.entries(VISIBILITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-secondary" onClick={() => setBulk(false)}>Cancelar</button><button className="btn btn-primary" onClick={() => { setBulk(false); act.mutate(async () => `${await setSV(chosen, bStatus, bVis)} item(ns) atualizado(s).`); }}>Aplicar</button></div>
        </div>
      </Modal>
    </div>
  );
}

function MoveDialog({ items, onClose }: { items: BkAsset[]; onClose: () => void }) {
  const qc = useQueryClient(); const [folder, setFolder] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(0);
  const go = useMutation({
    mutationFn: async () => {
      const clean = folder.trim().replace(/^\/+|\/+$/g, '');
      let n = 0; const q = [...items];
      await Promise.all(Array.from({ length: 4 }, async () => { for (let a = q.shift(); a; a = q.shift()) {
        const md = clean ? { ...a.metadata, folder: clean } : Object.fromEntries(Object.entries(a.metadata).filter(([k]) => k !== 'folder'));
        const { error } = await supabase.from('brand_kit_assets').update({ metadata: md as never }).eq('id', a.id); if (error) throw error; setDone(++n);
      } }));
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['bk-assets'] }); onClose(); }, onError: (e) => setErr(friendlyError(e)),
  });
  return (
    <Modal open onOpenChange={(o) => { if (!o && !go.isPending) onClose(); }} title="Mover para pasta" description={`${items.length} arquivo(s) selecionado(s). Só muda onde aparecem na aba Pastas; os arquivos não são alterados.`}>
      <div className="stack">
        {err && <Alert tone="danger">{err}</Alert>}
        <div className="field"><label htmlFor="mv-p">Pasta de destino</label><input id="mv-p" className="input" maxLength={120} placeholder="Ex.: Posts/Dezembro ou Logotipos/Versões (vazio = pasta de origem)" value={folder} onChange={(e) => setFolder(e.target.value)} /><span className="xs muted">Use / para subpastas. A pasta é criada automaticamente.</span></div>
        {go.isPending && <p className="small" role="status">Movendo {done} de {items.length}…</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-secondary" disabled={go.isPending} onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={go.isPending} onClick={() => go.mutate()}>Mover</button></div>
      </div>
    </Modal>
  );
}

function AdminFolders() {
  const assets = useBkAssets({ admin: true }); const cats = useBkCategories(); const [move, setMove] = useState<BkAsset[] | null>(null);
  const all = useMemo(() => (assets.data ?? []).filter((a) => a.status !== 'archived'), [assets.data]);
  if (assets.isPending || cats.isPending) return <div className="card card-pad"><p className="small muted" aria-busy="true">Carregando as pastas…</p></div>;
  if (assets.error || cats.error) return <Alert tone="danger">Não foi possível carregar as pastas.</Alert>;
  return <><FoldersSection assets={all} cats={cats.data ?? []} tabKey="pastas" onMove={(l) => setMove(l)} />{move && <MoveDialog items={move} onClose={() => setMove(null)} />}</>;
}

function Activity() {
  const q = useQuery({
    queryKey: ['bk-activity'],
    queryFn: async () => {
      const { data, error } = await supabase.from('brand_kit_activity_logs').select('id,asset_id,user_id,action,metadata,created_at,brand_kit_assets(title)').order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const us = [...new Set(data.map((r) => r.user_id).filter(Boolean))] as string[];
      const names = us.length ? (await supabase.from('profiles').select('id,full_name').in('id', us)).data ?? [] : [];
      return { rows: data as unknown as { id: number; user_id: string | null; action: string; metadata: Record<string, unknown>; created_at: string; brand_kit_assets: { title: string } | null }[], names: Object.fromEntries(names.map((n) => [n.id, n.full_name])) as Record<string, string | null> };
    },
  });
  const L: Record<string, string> = { created: 'criou', status: 'mudou o status de', visibility: 'mudou a visibilidade de', ai_reference: 'alterou a referência de IA de', edited: 'editou', replaced: 'substituiu o arquivo de', deleted: 'excluiu' };
  return (
    <div className="card"><QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data?.rows ?? []).length === 0} emptyTitle="Sem atividade" emptyText="As alterações nos ativos aparecem aqui.">
      <ol className="feed">{q.data?.rows.map((r) => <li key={r.id}><History size={14} aria-hidden="true" /><span className="grow small"><strong>{r.user_id ? (q.data!.names[r.user_id] ?? 'Usuário') : 'Sistema'}</strong> {L[r.action] ?? r.action} <em>{r.brand_kit_assets?.title ?? String(r.metadata.title ?? 'item')}</em>{r.metadata.para ? ` → ${String(r.metadata.para)}` : ''}</span><time className="xs muted" dateTime={r.created_at}>{fmtDateTime(r.created_at)}</time></li>)}</ol>
    </QueryState></div>
  );
}

function AddFiles({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient(); const cats = useBkCategories();
  const [files, setFiles] = useState<File[]>([]); const [cat, setCat] = useState('logotipos'); const [folder, setFolder] = useState(''); const [prog, setProg] = useState<{ done: number; total: number } | null>(null); const [err, setErr] = useState('');
  const go = async () => {
    setErr(''); setProg({ done: 0, total: files.length });
    try {
      for (const [i, f] of files.entries()) {
        if (f.size > 100 * 1024 * 1024) throw new Error(`“${f.name}” passa de 100 MB.`);
        const sha = await sha256Of(f); const path = `files/${sha}/${safeFileName(f.name)}`;
        const { error: ue } = await supabase.storage.from('brand-kit').upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false }); if (ue && !/already exists|Duplicate/i.test(ue.message)) throw ue;
        let w: number | null = null, h: number | null = null, thumb: string | null = null;
        if (/^image\/(png|jpeg|webp)$/.test(f.type)) { const b = await createImageBitmap(f); w = b.width; h = b.height; const k = Math.min(1, 640 / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); b.close(); const t = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.82)); if (t) { thumb = `thumbs/${sha}.webp`; const { error } = await supabase.storage.from('brand-kit').upload(thumb, t, { contentType: 'image/webp', upsert: false }); if (error && !/already exists|Duplicate/i.test(error.message)) throw error; } }
        const type = f.type === 'application/pdf' ? 'pdf' : f.type.includes('presentation') ? 'presentation' : f.type === 'image/svg+xml' ? 'vector' : f.type.startsWith('image/') ? 'image' : 'document';
        const { error } = await supabase.rpc('import_brand_kit_asset', { p: { catalog_id: null, category: cat, title: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), asset_type: type, storage_path: path, thumbnail_path: thumb, mime_type: f.type, file_size: f.size, width: w, height: h, sha256: sha, source: 'Envio manual', metadata: folder.trim() ? { folder: folder.trim().replace(/^\/+|\/+$/g, '') } : {} } as never });
        if (error) throw error; setProg({ done: i + 1, total: files.length });
      }
      await qc.invalidateQueries({ queryKey: ['bk-assets'] }); onClose();
    } catch (e) { setErr(friendlyError(e)); await qc.invalidateQueries({ queryKey: ['bk-assets'] }); setProg(null); }
  };
  return (
    <Modal open onOpenChange={(o) => { if (!o && !prog) onClose(); }} title="Adicionar arquivos" description="Entram em revisão e ocultos; a liberação para a rede é uma etapa separada.">
      <div className="stack">
        {err && <Alert tone="danger">{err}</Alert>}
        <div className="field"><label htmlFor="af-c">Categoria</label><select id="af-c" className="select" value={cat} onChange={(e) => setCat(e.target.value)}>{(cats.data ?? []).map((c) => <option key={c.id} value={c.slug}>{c.parent_id ? '— ' : ''}{c.name}</option>)}</select></div>
        <div className="field"><label htmlFor="af-p">Pasta (opcional)</label><input id="af-p" className="input" maxLength={120} placeholder="Ex.: Posts/Dezembro" value={folder} onChange={(e) => setFolder(e.target.value)} /><span className="xs muted">Use / para subpastas. Em branco, o arquivo fica na pasta da categoria.</span></div>
        <div className="field"><label htmlFor="af-f">Arquivo(s)</label><input id="af-f" className="input" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.pptx,.json,.md,.css,.zip" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} /><span className="xs muted">PNG, JPG, WebP, SVG, PDF, PowerPoint, JSON, Markdown, CSS ou ZIP, até 100 MB cada.</span></div>
        {prog && <><Progress value={Math.round((prog.done / prog.total) * 100)} label="Envio dos arquivos" /><p className="small" role="status">{prog.done} de {prog.total}</p></>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-secondary" disabled={!!prog} onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={!files.length || !!prog} onClick={() => void go()}>Enviar {files.length || ''}</button></div>
      </div>
    </Modal>
  );
}

export default function AdminBrandKit() {
  const [tab, setTab] = useState<Tab>('ativos'); const [add, setAdd] = useState(false); const auth = useAuth();
  return (
    <>
      <PageHead title="Brand Kit" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Brand Kit' }]} desc="Central de ativos de marca: importe, revise, aprove e controle quem vê cada arquivo."
        actions={<><Link className="btn btn-secondary" to="/portal/brand-kit">Ver como franqueado</Link>{auth.can('content.edit') && <button className="btn btn-primary" onClick={() => setAdd(true)}><RefreshCw size={16} aria-hidden="true" style={{ display: 'none' }} /><Upload size={16} aria-hidden="true" />Adicionar arquivos</button>}</>} />
      <div className="tabs" role="tablist" aria-label="Seções">
        {([['ativos', 'Ativos'], ['pastas', 'Pastas'], ['importar', 'Importar catálogo'], ['atividade', 'Atividade']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'ativos' ? <Assets /> : tab === 'pastas' ? <AdminFolders /> : tab === 'importar' ? <Importer /> : <Activity />}
      {add && <AddFiles onClose={() => setAdd(false)} />}
    </>
  );
}
