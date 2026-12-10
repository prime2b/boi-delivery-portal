import { useState } from 'react';
import { Beef, Bot, Gem, ListChecks, Star, Store } from 'lucide-react';
import { places } from '../data/demo';
import { Alert, PageHead } from '../components/ui';

const catLabel = { acougue: 'Açougue', casa: 'Casa de carnes', boutique: 'Boutique' };
const catIcon = { acougue: Beef, casa: Store, boutique: Gem };

export default function Mapa() {
  const [sel, setSel] = useState(places[0].id);
  const [fav, setFav] = useState<Record<string, boolean>>({});
  const [visits, setVisits] = useState<string[]>([]);
  const p = places.find((x) => x.id === sel)!;

  return (
    <>
      <PageHead title="Mapa de oportunidades" desc="Estabelecimentos no seu território para prospecção. Planejamento de visitas sem funil de vendas." />
      <div style={{ marginBottom: 16 }}>
        <Alert tone="warning" title="Provedor de mapa não configurado.">Mapa ilustrativo e estabelecimentos fictícios. A busca real (Google Places ou equivalente) depende de chave, quotas e aprovação (P6). Vínculo com parceiros existentes aparece como “desconhecido” enquanto não houver integração confiável.</Alert>
      </div>
      <div className="map-layout">
        <section className="card" aria-label="Resultados">
          <div className="card-body stack-sm">
            <label htmlFor="mapa-busca" className="sr-only">Buscar estabelecimentos</label>
            <input id="mapa-busca" className="input" type="search" placeholder="Buscar por nome, bairro ou categoria" />
            <p className="xs muted">{places.length} resultados · Território: Campinas/SP (atribuído pela franqueadora)</p>
          </div>
          <ul className="list-plain" style={{ padding: '0 20px 8px' }}>
            {places.map((x) => (
              <li key={x.id}>
                {(() => { const I = catIcon[x.cat]; return <I size={18} aria-hidden="true" style={{ color: 'var(--brand-primary)', marginTop: 2, flex: 'none' }} />; })()}
                <div className="grow">
                  <button onClick={() => setSel(x.id)} aria-pressed={sel === x.id} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontWeight: sel === x.id ? 800 : 600, textAlign: 'left', color: 'var(--text-primary)' }}>{x.name}</button>
                  <div className="xs muted">{catLabel[x.cat]} · {x.district} · {x.dist}{x.rating !== '—' ? ` · ★ ${x.rating}` : ''}</div>
                </div>
                {visits.includes(x.id) && <span className="badge badge-info">Na lista</span>}
              </li>
            ))}
          </ul>
        </section>

        <div className="stack">
          <section className="map" aria-label="Mapa ilustrativo do território">
            <div className="map-area" aria-hidden="true" />
            {places.map((x) => { const Icon = catIcon[x.cat]; return (
              <button key={x.id} className={`pin pin-${x.cat}`} style={{ left: `${x.x}%`, top: `${x.y}%` }} aria-pressed={sel === x.id} aria-label={`${x.name}, ${catLabel[x.cat]}`} onClick={() => setSel(x.id)}>
                <span><Icon size={14} aria-hidden="true" /></span>
              </button>
            ); })}
            <div className="legend" aria-label="Legenda">
              <span><Beef size={12} aria-hidden="true" style={{ color: 'var(--brand-primary)', marginRight: 6, verticalAlign: -2 }} />Açougue</span>
              <span><Store size={12} aria-hidden="true" style={{ color: 'var(--info)', marginRight: 6, verticalAlign: -2 }} />Casa de carnes</span>
              <span><Gem size={12} aria-hidden="true" style={{ color: 'var(--warning)', marginRight: 6, verticalAlign: -2 }} />Boutique</span>
              <span><i style={{ background: 'transparent', border: '2px dashed var(--brand-primary)', borderRadius: 3 }} />Seu território</span>
            </div>
          </section>

          <section className="card card-pad stack-sm" aria-labelledby="ficha-titulo">
            <div className="row-between">
              <div><h2 id="ficha-titulo" style={{ fontSize: 'var(--text-lg)' }}>{p.name}</h2><p className="small muted">{catLabel[p.cat]} · {p.district} · {p.dist}</p></div>
              <span className="badge">Parceria: {p.status.toLowerCase()}</span>
            </div>
            <p className="xs muted">Fonte: dados fictícios do protótipo · consulta em 10/12/2026 10:00. Em produção: dados públicos do provedor, com atribuição.</p>
            <div className="row">
              <button className="btn btn-secondary btn-sm" aria-pressed={!!fav[p.id]} onClick={() => setFav((f) => ({ ...f, [p.id]: !f[p.id] }))}><Star size={14} aria-hidden="true" fill={fav[p.id] ? 'var(--brand-accent)' : 'none'} />{fav[p.id] ? 'Favoritado' : 'Favoritar'}</button>
              <button className="btn btn-secondary btn-sm" onClick={() => setVisits((v) => (v.includes(p.id) ? v.filter((i) => i !== p.id) : [...v, p.id]))}><ListChecks size={14} aria-hidden="true" />{visits.includes(p.id) ? 'Remover da lista de visitas' : 'Adicionar à lista de visitas'}</button>
              <button className="btn btn-ghost btn-sm" disabled aria-disabled="true"><Bot size={14} aria-hidden="true" />Roteiro de abordagem (Boi IA · P6)</button>
            </div>
            <div className="field"><label htmlFor="nota">Minhas notas (privadas)</label><textarea id="nota" className="textarea" placeholder="Ex.: falar com o responsável às terças pela manhã" /></div>
          </section>
        </div>
      </div>
    </>
  );
}
