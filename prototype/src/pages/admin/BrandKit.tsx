import { Lock, Upload } from 'lucide-react';
import logoVermelho from '../../assets/logo-vermelho.webp';
import logoBranco from '../../assets/logo-branco.webp';
import icone from '../../assets/icone.webp';
import { img } from '../../data/demo';
import { Alert, PageHead } from '../../components/ui';

const colors = [
  ['Vermelho institucional', '--brand-primary', '#781215'], ['Amarelo', '--brand-accent', '#FFD03C'], ['Vermelho campanha', '--campaign-red', '#E03535'],
  ['Creme campanha', '--campaign-cream', '#FFE0AA'], ['Creme site', '--cream', '#F8E9DA'], ['Escuro campanha', '--campaign-dark', '#26130F'],
];

export default function BrandKit() {
  return (
    <>
      <PageHead title="Brand Kit" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Brand Kit' }]} desc="Ativos aprovados e versionados aplicados de forma determinística no Studio." actions={<><span className="badge badge-warning">Versão 0 · proposta P0</span><button className="btn btn-secondary" disabled aria-disabled="true"><Upload size={16} aria-hidden="true" />Nova versão</button></>} />
      <div className="stack" style={{ gap: 'var(--sp-5)' }}>
        <Alert tone="warning" title="Aguardando aprovação.">Cores medidas nos PNG originais e fontes do site oficial. Não constitui manual de marca.</Alert>
        <section className="card card-pad stack" aria-labelledby="logos-t">
          <h2 id="logos-t" style={{ fontSize: 'var(--text-md)' }}>Logotipos</h2>
          <div className="grid grid-3">
            <figure className="card" style={{ margin: 0, padding: 24, display: 'grid', placeItems: 'center', background: 'var(--surface)' }}><img src={logoVermelho} alt="Logotipo vermelho e amarelo" style={{ height: 120 }} /><figcaption className="xs muted" style={{ marginTop: 8 }}>Vermelho/amarelo · fundos claros</figcaption></figure>
            <figure className="card" style={{ margin: 0, padding: 24, display: 'grid', placeItems: 'center', background: 'var(--brand-primary)' }}><img src={logoBranco} alt="Logotipo branco e amarelo" style={{ height: 120 }} /><figcaption className="xs" style={{ marginTop: 8, color: 'var(--brand-on-primary)' }}>Branco/amarelo · fundos escuros</figcaption></figure>
            <figure className="card" style={{ margin: 0, padding: 24, display: 'grid', placeItems: 'center' }}><img src={icone} alt="Ícone do aplicativo" style={{ height: 96 }} /><figcaption className="xs muted" style={{ marginTop: 8 }}>Ícone · favicon e PWA</figcaption></figure>
          </div>
          <p className="xs muted"><Lock size={12} aria-hidden="true" /> Camada bloqueada no Studio: proporção preservada, área de proteção, sem recolorir nem redesenhar por IA.</p>
        </section>
        <section className="card card-pad stack" aria-labelledby="cores-t">
          <h2 id="cores-t" style={{ fontSize: 'var(--text-md)' }}>Cores</h2>
          <div className="grid grid-auto">
            {colors.map(([n, t, h]) => <div key={t} className="card" style={{ overflow: 'hidden' }}><div className="token-swatch" style={{ background: `var(${t})` }} /><div className="card-body"><strong className="small">{n}</strong><div className="xs muted">{h} · <code>{t}</code></div></div></div>)}
          </div>
        </section>
        <section className="grid grid-2">
          <div className="card card-pad stack-sm">
            <h2 style={{ fontSize: 'var(--text-md)' }}>Tipografia (provisória)</h2>
            <p style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'var(--text-2xl)' }}>Nunito — títulos</p>
            <p>Inter — textos e interface. Fontes usadas no site oficial, licença OFL.</p>
            <p className="xs muted">A tipografia publicitária condensada das artes não é recriada com texto comum.</p>
          </div>
          <div className="card card-pad stack-sm">
            <h2 style={{ fontSize: 'var(--text-md)' }}>Templates oficiais</h2>
            <div className="row">{[img.dezembro, img.balcao, img.churrascoPraia].map((s) => <img key={s} src={s} alt="" style={{ width: 72, borderRadius: 8 }} />)}</div>
            <p className="xs muted">PNG/JPG achatados servem de referência. Template editável exige reconstrução em camadas ou arquivo-fonte validado (pendência de material).</p>
          </div>
        </section>
      </div>
    </>
  );
}
