import { useState } from 'react';
import { Download, Image as ImageIcon, Layers, Lock, Redo2, Send, Sparkles, Type, Undo2, Unlock } from 'lucide-react';
import logoBranco from '../assets/logo-branco.webp';
import { img } from '../data/demo';
import { Alert, PageHead } from '../components/ui';

const formats = [
  { id: '1080x1350', label: 'Feed 4:5 (1080×1350)', ratio: '4 / 5' },
  { id: '1080x1080', label: 'Quadrado (1080×1080)', ratio: '1 / 1' },
  { id: '1080x1920', label: 'Stories (1080×1920)', ratio: '9 / 16' },
];

export default function Studio() {
  const [mode, setMode] = useState<'template' | 'livre'>('template');
  const [format, setFormat] = useState(formats[0]);
  const [headline, setHeadline] = useState('Dezembro chegou em Campinas');
  const [region, setRegion] = useState('Peça já pelo app · Campinas e região');
  const [selected, setSelected] = useState<'headline' | 'region' | 'logo' | 'bg'>('headline');
  const [requested, setRequested] = useState(false);

  const isTemplate = mode === 'template';
  const layers = [
    { id: 'logo' as const, label: 'Logotipo oficial', icon: Lock, locked: true },
    { id: 'headline' as const, label: 'Título (campo editável)', icon: Type, locked: false },
    { id: 'region' as const, label: 'Texto regional (campo editável)', icon: Type, locked: false },
    { id: 'bg' as const, label: isTemplate ? 'Arte oficial (bloqueada)' : 'Imagem de fundo', icon: isTemplate ? Lock : ImageIcon, locked: isTemplate },
  ];

  return (
    <>
      <PageHead
        title="Marketing Studio"
        crumbs={[{ to: '/portal/marketing', label: 'Marketing' }, { label: 'Studio' }]}
        desc={isTemplate ? 'Template oficial “Dezembro chegou” · edite somente os campos liberados.' : 'Criação livre · fica privada até a aprovação da franqueadora.'}
        actions={
          <div className="tabs" role="tablist" aria-label="Tipo de projeto" style={{ marginBottom: 0, border: 0 }}>
            <button role="tab" className="tab" aria-selected={isTemplate} onClick={() => { setMode('template'); setRequested(false); }}>Template oficial</button>
            <button role="tab" className="tab" aria-selected={!isTemplate} onClick={() => setMode('livre')}>Criação livre</button>
          </div>
        }
      />

      <div className="studio">
        <aside className="card card-body stack" aria-label="Camadas e recursos">
          <h2 style={{ fontSize: 'var(--text-md)' }}><Layers size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> Camadas</h2>
          <div role="listbox" aria-label="Camadas do projeto">
            {layers.map((l) => (
              <div key={l.id} role="option" tabIndex={0} aria-selected={selected === l.id} className="layer-row" onClick={() => setSelected(l.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(l.id)} style={{ cursor: 'pointer' }}>
                <l.icon size={16} aria-hidden="true" />
                <span className="grow">{l.label}</span>
                {l.locked ? <span className="xs muted">bloqueada</span> : <Unlock size={14} aria-label="editável" />}
              </div>
            ))}
          </div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <h2 style={{ fontSize: 'var(--text-md)' }}><Sparkles size={16} aria-hidden="true" style={{ verticalAlign: -2 }} /> Gerar com IA</h2>
          <Alert tone="info" title="Indisponível no protótipo.">Geração e edição por briefing usarão Nano Banana 3 via backend, após validação de conta, custo e limites (P5). Nada é gerado aqui.</Alert>
          <button className="btn btn-secondary btn-block" disabled aria-disabled="true">Gerar imagem por briefing</button>
        </aside>

        <section aria-label="Área de edição">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row" style={{ gap: 4 }}>
              <button className="icon-btn" aria-label="Desfazer"><Undo2 size={18} aria-hidden="true" /></button>
              <button className="icon-btn" aria-label="Refazer"><Redo2 size={18} aria-hidden="true" /></button>
              <span className="xs muted">Salvo automaticamente · demo</span>
            </div>
            <div className="field" style={{ flexDirection: 'row', alignItems: 'center' }}>
              <label htmlFor="formato" className="xs">Formato</label>
              <select id="formato" className="select" style={{ minHeight: 36, width: 'auto' }} value={format.id} onChange={(e) => setFormat(formats.find((f) => f.id === e.target.value)!)}>
                {formats.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </div>
          </div>
          <div className="canvas-wrap">
            <div className="artboard" style={{ aspectRatio: format.ratio, width: format.id === '1080x1920' ? 'min(100%, 300px)' : undefined }} role="img" aria-label={`Prévia: ${headline}. ${region}.`}>
              <img src={img.dezembro} alt="" className={`layer${selected === 'bg' ? (isTemplate ? ' layer-locked' : ' layer-editable') : ''}`} style={{ inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
              <img src={logoBranco} alt="" className={`layer${selected === 'logo' ? ' layer-locked' : ''}`} style={{ top: '4%', right: '5%', width: '18%' }} />
              <div className={`layer${selected === 'headline' ? ' layer-editable' : ''}`} style={{ left: '6%', right: '6%', bottom: '20%', background: 'var(--brand-primary)', color: 'var(--brand-on-primary)', padding: '6px 10px', fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(16px, 4.6cqw, 26px)', textTransform: 'uppercase', lineHeight: 1.1 }}>{headline}</div>
              <div className={`layer${selected === 'region' ? ' layer-editable' : ''}`} style={{ left: '6%', right: '6%', bottom: '8%', background: 'var(--surface)', color: 'var(--text-primary)', padding: '4px 10px', fontSize: 13, fontWeight: 600 }}>{region}</div>
              {!isTemplate && <div className="watermark" aria-hidden="true"><span>RASCUNHO</span></div>}
            </div>
          </div>
        </section>

        <aside className="card card-body stack studio-props" aria-label="Propriedades e exportação">
          <h2 style={{ fontSize: 'var(--text-md)' }}>Campos editáveis</h2>
          <div className="field">
            <label htmlFor="f-headline">Título</label>
            <input id="f-headline" className="input" maxLength={40} value={headline} onChange={(e) => setHeadline(e.target.value)} onFocus={() => setSelected('headline')} aria-describedby="h-headline" />
            <span id="h-headline" className="hint">{headline.length}/40 caracteres</span>
          </div>
          <div className="field">
            <label htmlFor="f-region">Texto regional</label>
            <input id="f-region" className="input" maxLength={48} value={region} onChange={(e) => setRegion(e.target.value)} onFocus={() => setSelected('region')} />
          </div>
          <div>
            <h3 className="small" style={{ fontFamily: 'var(--font-body)', fontWeight: 600 }}>Brand Kit (bloqueado)</h3>
            <div className="row" style={{ marginTop: 8, gap: 6 }}>
              {['--brand-primary', '--brand-accent', '--campaign-red', '--campaign-cream', '--campaign-dark'].map((t) => <span key={t} className="swatch" style={{ background: `var(${t})` }} title={t} />)}
              <Lock size={14} aria-label="Cores da marca bloqueadas" />
            </div>
          </div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          {isTemplate ? (
            <>
              <Alert tone="success" title="Exportação liberada.">Template oficial com alterações apenas nos campos permitidos.</Alert>
              <button className="btn btn-primary btn-block"><Download size={16} aria-hidden="true" />Exportar PNG</button>
              <button className="btn btn-secondary btn-block"><Download size={16} aria-hidden="true" />Exportar JPG</button>
            </>
          ) : requested ? (
            <>
              <Alert tone="info" title="Em revisão (v1).">A franqueadora foi notificada. Alterações materiais nesta versão exigirão nova revisão.</Alert>
              <button className="btn btn-primary btn-block" disabled aria-disabled="true"><Download size={16} aria-hidden="true" />Exportar após aprovação</button>
            </>
          ) : (
            <>
              <Alert tone="warning" title="Exportação bloqueada.">Criações livres precisam de aprovação antes de qualquer exportação externa.</Alert>
              <button className="btn btn-primary btn-block" onClick={() => setRequested(true)}><Send size={16} aria-hidden="true" />Solicitar aprovação</button>
            </>
          )}
          <p className="xs muted">Sem créditos ou cobranças. Limites internos definidos pela franqueadora.</p>
        </aside>
      </div>
    </>
  );
}
