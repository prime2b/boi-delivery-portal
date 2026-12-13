import { useState } from 'react';
import { Check, Copy, ExternalLink, Hourglass, Search } from 'lucide-react';
import { StateBox } from '../../components/ui';
import Gallery from './Gallery';
import { LINES, MONTHS, format, hexToRgb, meta, type BkAsset, type BkCategory } from './shared';

type P = { assets: BkAsset[]; cats: BkCategory[] };
const inCat = (a: BkAsset, cats: BkCategory[], slug: string) => { const c = cats.find((x) => x.slug === slug); return !!c && (a.category_id === c.id || cats.some((x) => x.parent_id === c.id && x.id === a.category_id)); };
const real = (l: BkAsset[]) => l.filter((a) => a.asset_type !== 'placeholder');
const pathOf = (a: BkAsset) => meta(a, 'path') ?? '';

export function DevCard({ title, text }: { title: string; text: string }) {
  return <div className="bk-dev"><Hourglass size={20} aria-hidden="true" /><div><strong>{title}</strong><p className="small muted" style={{ margin: 0 }}>{text}</p></div><span className="badge badge-brand">Em desenvolvimento</span></div>;
}

export function BrandBookSection({ assets, cats }: P) {
  const list = assets.filter((a) => inCat(a, cats, 'brand_book'));
  const pages = real(list).filter((a) => /paginas\//.test(pathOf(a))).sort((a, b) => pathOf(a).localeCompare(pathOf(b)));
  const pdf = list.find((a) => a.mime_type === 'application/pdf');
  const full = list.find((a) => /apresentacao-completa/.test(pathOf(a)));
  const others = [...(pdf ? [pdf] : []), ...(full ? [full] : [])];
  if (!list.length) return <StateBox kind="empty" title="Brand Book ainda não disponível" text="A franqueadora ainda não liberou o Brand Book neste ambiente." />;
  return (
    <div className="stack" style={{ gap: 'var(--sp-5)' }}>
      <section className="bk-block"><h2>Brand Book oficial · edição 1.1</h2><p className="small muted">O PDF aprovado, a apresentação completa e as 18 páginas individuais em alta resolução. Use o visualizador para ler, ampliar e baixar.</p>
        <Gallery items={others} /></section>
      <section className="bk-block"><h2>Páginas</h2><Gallery items={pages} selectable zipName="brand-book-paginas.zip" empty={<p className="small muted">As páginas individuais ainda não foram liberadas.</p>} /></section>
    </div>
  );
}

export function LogosSection({ assets, cats }: P) {
  const list = assets.filter((a) => inCat(a, cats, 'logotipos'));
  const groups: [string, string, string][] = [['logo-dark', 'Logo Dark', 'Versão para fundos escuros e vermelhos. PNG e WebP com transparência.'], ['logo-light', 'Logo Light', 'Versão para fundos claros. PNG e WebP com transparência.'], ['icone', 'Ícone oficial', 'Para aplicativos e usos digitais. PNG e WebP.']];
  const used = new Set<string>();
  return (
    <div className="stack" style={{ gap: 'var(--sp-5)' }}>
      <div className="bk-note small"><strong>Respeite a assinatura.</strong> Não redesenhe, estique, incline, recolora nem reconstrua o lettering. Reserve ao redor da marca um respiro de ¼ da sua largura e escolha a versão Light ou Dark conforme o fundo. O seletor de fundo altera só a visualização, nunca o arquivo.</div>
      {groups.map(([k, name, desc]) => {
        const g = list.filter((a) => pathOf(a).includes(`/${k}/`) && !/originais-restritos|vetorial/.test(pathOf(a))); g.forEach((a) => used.add(a.id));
        return <section key={k} className="bk-block"><h2>{name}</h2><p className="small muted">{desc}</p>
          <Gallery items={g} picker selectable zipName={`brand-kit-${k}.zip`} empty={<DevCard title={name} text="Ainda não liberado neste ambiente." />} /></section>;
      })}
      {list.filter((a) => !used.has(a.id)).length > 0 && <section className="bk-block"><h2>Arquivos técnicos</h2><p className="small muted">Originais editáveis e derivados em validação. Visíveis apenas para quem tem permissão.</p><Gallery items={list.filter((a) => !used.has(a.id))} /></section>}
    </div>
  );
}

const TRAITS = ['Pelagem marrom', 'Focinho rosado', 'Chifres escuros e curvos', 'Boné amarelo', 'Polo amarela', 'Avental vermelho', 'Luvas pretas na versão padrão'];
export function MascotSection({ assets, cats }: P) {
  const list = assets.filter((a) => inCat(a, cats, 'mascote') || (a.asset_type === 'placeholder' && /character|pose|mascote/i.test(a.title)));
  const g = (re: RegExp) => real(list).filter((a) => re.test(pathOf(a)));
  const blocks: [string, string, BkAsset[]][] = [
    ['Mascote principal', 'Personagem oficial na versão padrão.', g(/corpo-inteiro/)], ['Referências faciais', 'Rosto para consistência de expressão e proporção.', g(/rosto/)],
    ['Versão entregador', 'Variação oficial para delivery.', g(/entregador/)], ['Expressões e emoções', 'Pranchas de reações e variações de campanha.', g(/expressoes/)],
  ];
  return (
    <div className="stack" style={{ gap: 'var(--sp-5)' }}>
      <section className="bk-block"><h2>Consistência do personagem</h2><p className="small muted">Um único personagem: preserve rosto, anatomia, proporções e materiais ao variar a expressão. Trajes de ocasião só quando coerentes com a campanha e aprovados.</p>
        <ul className="bk-traits">{TRAITS.map((t) => <li key={t}><Check size={14} aria-hidden="true" />{t}</li>)}</ul></section>
      {blocks.map(([t, d, items]) => <section key={t} className="bk-block"><h2>{t}</h2><p className="small muted">{d}</p><Gallery items={items} selectable zipName="brand-kit-mascote.zip" empty={<DevCard title={t} text="Ainda não liberado neste ambiente." />} /></section>)}
      <section className="bk-block"><h2>Poses e character sheet</h2><div className="stack-sm">
        <DevCard title="Poses" text="Biblioteca de poses padronizadas, a ser fornecida pela franqueadora." />
        <DevCard title="Character sheet master" text="Vistas frontal, lateral, traseira e ¾. Será publicado quando houver arquivo oficial aprovado; nenhum character sheet foi criado." /></div></section>
    </div>
  );
}

const INST: [string, string, string, string][] = [['Vermelho Boi', '#791215', 'Navegação, ações primárias, fundos institucionais e a assinatura em fundos claros.', ''], ['Amarelo Boi', '#FED03C', 'Destaques e o "Delivery" da assinatura. Texto escuro sobre ele; nunca texto branco.', ''], ['Branco', '#FFFFFF', 'Fundos, texto sobre vermelho e a versão Dark do logotipo.', '']];
const PUB: [string, string, string, string][] = [['Vermelho', '#E03535', 'Fundos de campanhas e chamadas.', 'Cor aproximada das campanhas'], ['Vermelho vivo', '#FE3232', 'Destaques de oferta e movimento.', 'Cor aproximada das campanhas'], ['Amarelo', '#F8C942', 'Fundos e selos comerciais.', 'Cor aproximada das campanhas'], ['Creme', '#FADFAB', 'Fundos editoriais e áreas de respiro.', 'Cor aproximada das campanhas'], ['Creme claro', '#FFE0AA', 'Fundos suaves de campanhas.', 'Cor aproximada das campanhas']];
function Swatch({ n, hex, use, note }: { n: string; hex: string; use: string; note: string }) {
  const [ok, setOk] = useState(false);
  const dark = hex === '#791215';
  return (
    <div className="bk-swatch">
      <div className="bk-sample" style={{ background: hex, color: dark ? '#fff' : '#211b19' }}><strong>{n}</strong></div>
      <div className="bk-sw-info"><div className="row-between"><code>{hex}</code>
        <button className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(hex).then(() => { setOk(true); setTimeout(() => setOk(false), 1600); }); }} aria-label={`Copiar ${hex}`}>{ok ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{ok ? 'Copiado' : 'Copiar'}</button></div>
        <span className="xs muted">RGB {hexToRgb(hex)}</span><span className="xs">{use}</span>{note && <span className="xs muted">{note}</span>}</div>
    </div>
  );
}
export function IdentitySection({ assets, cats }: P) {
  const list = real(assets.filter((a) => inCat(a, cats, 'identidade_visual') && /\.(png|webp|jpe?g)$/i.test(a.storage_path ?? '')));
  return (
    <div className="stack" style={{ gap: 'var(--sp-6)' }}>
      <section className="bk-block"><h2>Paleta de cores</h2>
        <h3 className="bk-h3">Institucionais</h3><div className="bk-swatches">{INST.map(([n, h, u, x]) => <Swatch key={h} n={n} hex={h} use={u} note={x} />)}</div>
        <h3 className="bk-h3">Publicitárias de referência</h3><div className="bk-swatches">{PUB.map(([n, h, u, x]) => <Swatch key={h} n={n} hex={h} use={u} note={x} />)}</div>
        <p className="small muted">As cores publicitárias são amostras aproximadas das campanhas e dependem de validação nos arquivos editáveis. Equivalências CMYK serão informadas somente após prova de impressão validada pela franqueadora. Confira sempre contraste e legibilidade.</p></section>
      <section className="bk-block"><h2>Tipografia</h2>
        <div className="bk-type">
          <div className="bk-type-card" style={{ background: 'var(--brand-primary)', color: '#fff' }}><span className="xs" style={{ color: 'var(--brand-accent)' }}>01 · TÍTULOS</span><div className="bk-aa" style={{ fontFamily: 'var(--font-heading)', fontWeight: 900 }}>Aa</div>
            <strong style={{ fontFamily: 'var(--font-heading)', fontSize: 28 }}>Nunito</strong><span style={{ fontFamily: 'var(--font-heading)' }}>Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj · 0123456789</span><span className="small">Black e Bold para títulos, chamadas, destaques e hierarquia editorial.</span>
            <a className="bk-ext" href="https://fonts.google.com/specimen/Nunito" target="_blank" rel="noopener noreferrer">Página oficial da fonte <ExternalLink size={12} aria-hidden="true" /></a></div>
          <div className="bk-type-card" style={{ background: 'var(--cream)', color: 'var(--text-primary)' }}><span className="xs" style={{ color: 'var(--brand-primary)' }}>02 · PARÁGRAFOS</span><div className="bk-aa" style={{ fontFamily: 'var(--font-body)', color: 'var(--brand-primary)' }}>Aa</div>
            <strong style={{ fontFamily: 'var(--font-body)', fontSize: 28 }}>Inter</strong><span>Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj · 0123456789</span><span className="small">Regular e SemiBold para textos corridos, descrições e informações de interface.</span>
            <a className="bk-ext" href="https://fonts.google.com/specimen/Inter" target="_blank" rel="noopener noreferrer">Página oficial da fonte <ExternalLink size={12} aria-hidden="true" /></a></div>
        </div>
        <div className="bk-hier"><div style={{ fontFamily: 'var(--font-heading)', fontWeight: 900, fontSize: 40, lineHeight: 1.1 }}>Título principal em Nunito Black</div><div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 24 }}>Subtítulo em Nunito Bold</div>
          <p style={{ margin: 0 }}>Parágrafo em Inter Regular: preço, corte e condição aparecem com clareza, sem excesso de formalidade. <strong>Ênfase em Inter SemiBold.</strong></p></div>
        <p className="small muted">As fontes não são redistribuídas neste kit: instale-as nas páginas oficiais acima. Pesos recomendados sujeitos à validação final da franqueadora.</p></section>
      <section className="bk-block"><h2>Universo gráfico</h2><p className="small muted">Setas (agilidade e direcionamento), estrelas (destaque e energia) e curvas (movimento e contraste). As imagens abaixo são <strong>referências ilustrativas</strong> baseadas nas artes originais, não arquivos vetoriais oficiais.</p>
        <Gallery items={list} selectable zipName="brand-kit-identidade.zip" empty={<p className="small muted">Guias de referência ainda não liberados neste ambiente.</p>} />
        <DevCard title="Biblioteca vetorial de grafismos" text="Setas, estrelas, curvas, formas geométricas, elementos de movimento e selos comerciais, extraídos dos editáveis. Aguardando o arquivo definitivo aprovado." /></section>
    </div>
  );
}

export function CampaignsSection({ assets, cats }: P) {
  const base = real(assets.filter((a) => inCat(a, cats, 'campanhas')));
  const [q, setQ] = useState(''); const [line, setLine] = useState(''); const [month, setMonth] = useState(''); const [fmt, setFmt] = useState('');
  const months = [...new Set(base.map((a) => meta(a, 'month')).filter(Boolean) as string[])].sort();
  const fmts = [...new Set(base.map((a) => format(a)).filter(Boolean) as string[])].sort();
  const list = (() => {
    const t = q.trim().toLowerCase();
    return base.filter((a) => (!line || meta(a, 'creative_line') === line) && (!month || meta(a, 'month') === month) && (!fmt || format(a) === fmt)
      && (!t || `${a.title} ${a.tags.join(' ')} ${meta(a, 'original_filename') ?? ''}`.toLowerCase().includes(t)))
      .sort((a, b) => (meta(a, 'month') ?? '').localeCompare(meta(b, 'month') ?? '') || (a.carousel_group_id ?? '').localeCompare(b.carousel_group_id ?? '') || (a.carousel_position ?? 0) - (b.carousel_position ?? 0) || a.sort_order - b.sort_order);
  })();
  const sel = (v: string, set: (s: string) => void, label: string, opts: [string, string][]) => (
    <label className="bk-filter"><span className="xs">{label}</span><select className="select" value={v} onChange={(e) => set(e.target.value)}><option value="">Todos</option>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
  );
  return (
    <div className="stack">
      <div className="bk-note small"><strong>Acervo de referência.</strong> As campanhas aqui são artes históricas e servem de inspiração visual. Datas, preços, ofertas, condições e telas de aplicativo de peças antigas <strong>não são ofertas vigentes</strong>: confirme tudo com a franqueadora antes de reutilizar.</div>
      <div className="card bk-filters">
        <div className="search gal-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar campanhas por nome ou etiqueta" placeholder="Buscar por nome ou etiqueta" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="bk-filter-row">
          {sel(line, setLine, 'Linha de comunicação', Object.entries(LINES))}
          {sel(month, setMonth, 'Mês', months.map((m) => [m, MONTHS[m] ?? m]))}
          {sel(fmt, setFmt, 'Formato', fmts.map((f) => [f, f]))}
        </div>
      </div>
      <Gallery items={list} selectable viewToggle zipName="brand-kit-campanhas.zip" catName={(a) => LINES[meta(a, 'creative_line') ?? ''] ?? undefined}
        empty={<StateBox kind="empty" title={base.length ? 'Nada encontrado' : 'Acervo ainda não disponível'} text={base.length ? 'Ajuste a busca ou os filtros.' : 'As campanhas de referência serão liberadas pela franqueadora.'} />} />
    </div>
  );
}

export function FranchisesSection({ assets, cats }: P) {
  const list = assets.filter((a) => inCat(a, cats, 'franquias'));
  return (
    <div className="stack">
      <div className="bk-note small"><strong>Materiais comerciais de franquias.</strong> A visibilidade de cada arquivo é controlada pela franqueadora. Não use condições comerciais antigas em materiais novos sem aprovação.</div>
      <Gallery items={real(list)} selectable catName={() => undefined} zipName="brand-kit-franquias.zip" empty={<StateBox kind="empty" title="Nenhum material liberado" text="A proposta comercial e as lâminas são liberadas pela franqueadora conforme a necessidade." />} />
    </div>
  );
}

export function ImagesSection({ assets, cats }: P) {
  const list = real(assets.filter((a) => inCat(a, cats, 'banco_imagens')));
  const subs = cats.filter((c) => c.parent_id && cats.find((p) => p.id === c.parent_id)?.slug === 'banco_imagens');
  const [sub, setSub] = useState('');
  const shown = list.filter((a) => !sub || a.category_id === sub);
  return (
    <div className="stack">
      <div className="chips" role="group" aria-label="Categoria do banco de imagens"><button className="chip" aria-pressed={sub === ''} onClick={() => setSub('')}>Todas</button>{subs.map((c) => <button key={c.id} className="chip" aria-pressed={sub === c.id} onClick={() => setSub(c.id)}>{c.name}</button>)}</div>
      <Gallery items={shown} selectable viewToggle zipName="brand-kit-banco-de-imagens.zip" empty={
        <div className="card card-pad state"><div className="state-icon"><Hourglass size={26} aria-hidden="true" /></div><h2 className="state-title">Banco fotográfico em desenvolvimento</h2>
          <p className="small muted" style={{ maxWidth: 520 }}>A biblioteca fotográfica oficial (carnes bovinas, suínas, aves, carnes preparadas, kits e combos e lifestyle) será publicada quando houver imagens aprovadas. Nenhuma imagem de estoque é usada para preencher esta área.</p></div>} />
    </div>
  );
}

export function TemplatesSection({ assets, cats }: P) {
  const list = real(assets.filter((a) => inCat(a, cats, 'templates')));
  const subs = cats.filter((c) => c.parent_id && cats.find((p) => p.id === c.parent_id)?.slug === 'templates');
  return (
    <div className="stack">
      <Gallery items={list} selectable zipName="brand-kit-templates.zip" empty={
        <div className="card card-pad state"><div className="state-icon"><Hourglass size={26} aria-hidden="true" /></div><h2 className="state-title">Templates em desenvolvimento</h2>
          <p className="small muted" style={{ maxWidth: 520 }}>Os modelos publicitários editáveis estarão disponíveis aqui e, depois, integrados ao Marketing Studio. Nenhum template foi criado enquanto os oficiais não forem aprovados.</p></div>} />
      <section className="bk-block"><h2>Categorias previstas</h2><ul className="bk-traits">{subs.map((c) => <li key={c.id}>{c.name}</li>)}</ul></section>
    </div>
  );
}
