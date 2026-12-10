import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Star, Wand2 } from 'lucide-react';
import { campaigns } from '../data/demo';
import { Alert, PageHead } from '../components/ui';

const filters = ['Todas', 'B2C', 'B2B', 'Institucional'] as const;

export default function Marketing() {
  const [f, setF] = useState<(typeof filters)[number]>('Todas');
  const [fav, setFav] = useState<Record<string, boolean>>({});
  const list = campaigns.filter((c) => f === 'Todas' || c.audience === f);

  return (
    <>
      <PageHead title="Central de Marketing" desc="Campanhas e peças oficiais da franqueadora. Baixe ou personalize no Studio com template protegido." />
      <div className="stack">
        <div className="chips" role="group" aria-label="Filtrar por público">
          {filters.map((x) => <button key={x} className="chip" aria-pressed={f === x} onClick={() => setF(x)}>{x === 'Institucional' ? 'Institucional / franquia' : x}</button>)}
        </div>
        {f === 'Institucional' && <Alert tone="warning" title="Material institucional.">Valores e condições comerciais de apresentações não são fonte oficial atualizada. Confirme com a franqueadora antes de usar.</Alert>}
        <div className="grid grid-auto">
          {list.map((c) => (
            <article key={c.id} className="card media-card" aria-labelledby={`camp-${c.id}`}>
              <img className={`thumb${c.audience === 'Institucional' ? ' thumb-wide' : ''}`} src={c.image} alt="" loading="lazy" />
              <div className="card-body">
                <div className="row" style={{ gap: 6 }}>
                  <span className={`badge ${c.audience === 'B2B' ? 'badge-info' : c.audience === 'B2C' ? 'badge-brand' : ''}`}>{c.audience}</span>
                  {c.template && <span className="badge badge-accent">Template editável</span>}
                </div>
                <h3 id={`camp-${c.id}`} style={{ fontSize: 'var(--text-md)' }}>{c.title}</h3>
                <p className="xs muted">{c.formats} · vigência: {c.until}</p>
                <div className="row" style={{ marginTop: 'auto', gap: 6 }}>
                  {c.template ? <Link to="/portal/studio" className="btn btn-primary btn-sm"><Wand2 size={14} aria-hidden="true" />Personalizar</Link> : <button className="btn btn-secondary btn-sm"><Download size={14} aria-hidden="true" />Baixar</button>}
                  <button className="icon-btn" aria-label={fav[c.id] ? `Remover ${c.title} dos favoritos` : `Favoritar ${c.title}`} aria-pressed={!!fav[c.id]} onClick={() => setFav((v) => ({ ...v, [c.id]: !v[c.id] }))}>
                    <Star size={18} aria-hidden="true" fill={fav[c.id] ? 'var(--brand-accent)' : 'none'} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
