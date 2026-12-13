import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Download, Megaphone, Palette, Smile, BadgeCheck, Eye, FolderTree } from 'lucide-react';
import logoBranco from '../../assets/logo-branco.webp';
import { friendlyError } from '../../lib/errors';
import { Alert, LoadingRows, Modal, Progress, StateBox } from '../../components/ui';
import { useBkAssets, useBkCategories, useThumbs } from './queries';
import { TABS, downloadZip, fmtBytes, meta, type BkAsset, type BkCategory } from './shared';
import FoldersSection from './Folders';
import { BrandBookSection, CampaignsSection, DevCard, FranchisesSection, IdentitySection, ImagesSection, LogosSection, MascotSection, TemplatesSection } from './sections';
import '../../styles/brandkit.css';

const assetsCount = (l: BkAsset[]) => l.filter((a) => a.asset_type !== 'placeholder').length;
const KIT_CATS = ['logotipos', 'mascote', 'identidade_visual', 'brand_book'];
const descendants = (cats: BkCategory[], slugs: string[]) => { const ids = new Set(cats.filter((c) => slugs.includes(c.slug)).map((c) => c.id)); cats.forEach((c) => { if (c.parent_id && ids.has(c.parent_id)) ids.add(c.id); }); return ids; };

function KitDownload({ assets, cats, onClose }: { assets: BkAsset[]; cats: BkCategory[]; onClose: () => void }) {
  const ids = descendants(cats, KIT_CATS);
  const pool = assets.filter((a) => a.storage_path && ids.has(a.category_id) && !/paginas\//.test(meta(a, 'path') ?? '') && !/apresentacao-completa/.test(meta(a, 'path') ?? '') && ['approved'].includes(a.status));
  const [p, setP] = useState<{ done: number; total: number } | null>(null); const [err, setErr] = useState('');
  const bytes = pool.reduce((n, a) => n + (a.file_size ?? 0), 0);
  return (
    <Modal open onOpenChange={(o) => { if (!o && !p) onClose(); }} title="Baixar Brand Kit" description="Um ZIP com os arquivos essenciais aprovados e liberados para você: Brand Book em PDF, logotipos, mascote e guias de identidade. O acervo de campanhas fica de fora; baixe-o pela aba Campanhas.">
      <div className="stack">
        {err && <Alert tone="danger">{err}</Alert>}
        <p className="small">{pool.length} arquivo(s) · cerca de {fmtBytes(bytes)}</p>
        {p && <><Progress value={Math.round((p.done / p.total) * 100)} label="Progresso do download do Brand Kit" /><p className="small" role="status">Preparando {p.done} de {p.total}…</p></>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" disabled={!!p} onClick={onClose}>Fechar</button>
          <button className="btn btn-primary" disabled={!!p || pool.length === 0} onClick={() => { setErr(''); setP({ done: 0, total: pool.length }); downloadZip(pool, 'Boi-Delivery-Brand-Kit.zip', (done, total) => setP({ done, total })).then(onClose).catch((e) => { setErr(friendlyError(e)); setP(null); }); }}><Download size={16} aria-hidden="true" />{p ? 'Gerando…' : 'Baixar ZIP'}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function BrandKit() {
  const [sp, setSp] = useSearchParams();
  const tab = TABS.find((t) => t.key === sp.get('aba'))?.key ?? 'visao-geral';
  const assets = useBkAssets(); const cats = useBkCategories();
  const [kit, setKit] = useState(false);
  const all = useMemo(() => assets.data ?? [], [assets.data]); const cs = useMemo(() => cats.data ?? [], [cats.data]);
  const goto = (k: string) => setSp(k === 'visao-geral' ? {} : { aba: k }, { replace: false });
  const nFiles = useMemo(() => assetsCount(all), [all]);

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => { const ids = descendants(cs, t.slugs); return [t.key, t.key === 'pastas' ? nFiles : t.slugs.length ? all.filter((a) => ids.has(a.category_id) && a.asset_type !== 'placeholder').length : 0]; })), [all, cs, nFiles]);
  const version = useMemo(() => all.map((a) => meta(a, 'catalog_version')).filter(Boolean).sort().pop() ?? null, [all]);
  const updated = useMemo(() => all.reduce<string | null>((m, a) => (!m || a.updated_at > m ? a.updated_at : m), null), [all]);
  const mascot = all.find((a) => /corpo-inteiro/.test(meta(a, 'path') ?? '') && a.status !== 'archived');
  const thumbs = useThumbs([mascot?.thumbnail_path ?? null]);
  const pdf = all.find((a) => a.mime_type === 'application/pdf' && /brand-book/.test(meta(a, 'path') ?? ''));
  const dev = all.filter((a) => a.asset_type === 'placeholder');
  const common = { assets: all, cats: cs };

  const quick: [string, string, typeof BookOpen][] = [['pastas', 'Todas as pastas', FolderTree], ['logotipos', 'Logotipos oficiais', BadgeCheck], ['mascote', 'Mascote', Smile], ['identidade', 'Paleta e tipografia', Palette], ['campanhas', 'Artes publicitárias', Megaphone], ['brand-book', 'Brand Book', BookOpen]];
  const body = () => {
    switch (tab) {
      case 'pastas': return <FoldersSection {...common} />;
      case 'brand-book': return <BrandBookSection {...common} />;
      case 'logotipos': return <LogosSection {...common} />;
      case 'mascote': return <MascotSection {...common} />;
      case 'identidade': return <IdentitySection {...common} />;
      case 'campanhas': return <CampaignsSection {...common} />;
      case 'franquias': return <FranchisesSection {...common} />;
      case 'imagens': return <ImagesSection {...common} />;
      case 'templates': return <TemplatesSection {...common} />;
      default: return (
        <div className="stack" style={{ gap: 'var(--sp-5)' }}>
          <section aria-labelledby="bk-q"><h2 id="bk-q" className="section-title">Acesso rápido</h2>
            <ul className="bk-quick">{quick.map(([k, l, I]) => <li key={k}><button className="bk-quick-btn" onClick={() => goto(k)}><span className="bk-quick-ico"><I size={22} aria-hidden="true" /></span><strong>{l}</strong>{counts[k] ? <span className="xs muted">{counts[k]} arquivo(s)</span> : <span className="xs muted">Abrir</span>}</button></li>)}</ul></section>
          <section aria-labelledby="bk-c"><h2 id="bk-c" className="section-title">Biblioteca</h2>
            <ul className="bk-cats">{TABS.slice(1).map((t) => <li key={t.key}><button className="bk-cat" onClick={() => goto(t.key)}><strong>{t.label}</strong><span className="bk-count">{counts[t.key] ?? 0}</span></button></li>)}</ul></section>
          {dev.length > 0 && <section aria-labelledby="bk-d"><h2 id="bk-d" className="section-title">Em desenvolvimento</h2><div className="stack-sm">{dev.map((a) => <DevCard key={a.id} title={a.title} text={a.description ?? 'Material previsto, ainda sem arquivo aprovado.'} />)}</div></section>}
        </div>
      );
    }
  };

  return (
    <div className="bk">
      <nav className="breadcrumb" aria-label="Trilha de navegação"><Link to="/portal">Início</Link> / <span>Marketing</span> / <span aria-current="page">Brand Kit</span></nav>
      <header className="bk-hero">
        <div className="bk-hero-text">
          <img className="bk-logo" src={logoBranco} alt="Boi Delivery" />
          <h1>Brand Kit</h1>
          <p>A identidade do Boi Delivery, organizada para toda a rede.</p>
          <p className="bk-ver xs">{version ? `Versão ${version}` : 'Versão em preparação'}{updated ? ` · atualizado em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(updated))}` : ''}</p>
          <div className="row">
            <button className="btn btn-accent" disabled={!pdf} onClick={() => goto('brand-book')}><Eye size={16} aria-hidden="true" />Visualizar Brand Book</button>
            <button className="btn bk-btn-ghost" disabled={all.length === 0} onClick={() => setKit(true)}><Download size={16} aria-hidden="true" />Baixar Brand Kit</button>
          </div>
        </div>
        <div className="bk-hero-art" aria-hidden={!mascot}>{mascot && thumbs.data?.[mascot.thumbnail_path ?? ''] && <img src={thumbs.data[mascot.thumbnail_path ?? '']} alt="Mascote oficial do Boi Delivery" />}</div>
      </header>
      <div className="bk-tabs" role="tablist" aria-label="Seções do Brand Kit">
        {TABS.map((t) => <button key={t.key} role="tab" id={`bkt-${t.key}`} aria-selected={tab === t.key} aria-controls="bk-panel" className="bk-tab" onClick={() => goto(t.key)}>{t.label}{counts[t.key] ? <span className="bk-count">{counts[t.key]}</span> : null}</button>)}
      </div>
      <div id="bk-panel" role="tabpanel" aria-labelledby={`bkt-${tab}`} tabIndex={-1} className="bk-panel">
        {assets.isPending || cats.isPending ? <LoadingRows rows={4} label="Carregando o Brand Kit" />
          : assets.error || cats.error ? <StateBox kind="error" title="Não foi possível carregar o Brand Kit" text="Tente novamente em instantes." />
          : all.length === 0 && tab === 'visao-geral' ? <StateBox kind="empty" title="O Brand Kit ainda não foi liberado" text="A franqueadora está preparando os arquivos oficiais. Assim que forem aprovados, eles aparecem aqui." /> : body()}
      </div>
      {kit && <KitDownload assets={all} cats={cs} onClose={() => setKit(false)} />}
    </div>
  );
}
