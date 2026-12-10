import { useMemo, useState } from 'react';
import { CheckCircle2, Download, Eye, FileText, Star } from 'lucide-react';
import { docs } from '../data/demo';
import { Alert, PageHead, Skeleton, StateBox } from '../components/ui';

const cats = ['Todos', 'Comercial', 'Marca', 'Operação', 'Comunicados'];

export default function Documentos() {
  const [cat, setCat] = useState('Todos');
  const [q, setQ] = useState('');
  const [fav, setFav] = useState<Record<string, boolean>>({ d2: true });
  const [read, setRead] = useState<Record<string, boolean>>({});
  const [demoState, setDemoState] = useState<'ok' | 'loading' | 'error'>('ok');

  const list = useMemo(() => docs.filter((d) => (cat === 'Todos' || d.category === cat) && d.title.toLowerCase().includes(q.toLowerCase())), [cat, q]);
  const pending = docs.filter((d) => d.mustRead && !d.read && !read[d.id]);

  return (
    <>
      <PageHead title="Documentos" desc="Biblioteca oficial com versão vigente, leitura confirmada e download autorizado." />
      {pending.length > 0 && <div style={{ marginBottom: 16 }}><Alert tone="warning" title={`${pending.length} leitura obrigatória pendente.`}>Confirme a leitura da versão vigente para concluir.</Alert></div>}
      <div className="card">
        <div className="card-body stack">
          <div className="row-between">
            <div className="field grow" style={{ maxWidth: 420 }}>
              <label htmlFor="doc-busca" className="sr-only">Buscar documentos</label>
              <input id="doc-busca" className="input" type="search" placeholder="Buscar por título" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="row">
              <label htmlFor="doc-estado" className="xs muted">Demonstrar estado</label>
              <select id="doc-estado" className="select" style={{ width: 'auto', minHeight: 36 }} value={demoState} onChange={(e) => setDemoState(e.target.value as typeof demoState)}>
                <option value="ok">Com dados</option><option value="loading">Carregando</option><option value="error">Erro</option>
              </select>
            </div>
          </div>
          <div className="chips" role="group" aria-label="Filtrar por categoria">
            {cats.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          </div>
        </div>

        {demoState === 'loading' && <div className="card-body stack" aria-busy="true" aria-label="Carregando documentos">{[1, 2, 3].map((i) => <Skeleton key={i} h={44} />)}</div>}
        {demoState === 'error' && <StateBox kind="error" title="Não foi possível carregar os documentos" text="O serviço de arquivos não respondeu. Nenhum dado foi alterado. Tente novamente em instantes." action={<button className="btn btn-secondary" onClick={() => setDemoState('ok')}>Tentar novamente</button>} />}
        {demoState === 'ok' && list.length === 0 && <StateBox kind="empty" title="Nenhum documento encontrado" text="Ajuste a busca ou a categoria. Você só vê documentos liberados para sua franquia." action={<button className="btn btn-secondary" onClick={() => { setQ(''); setCat('Todos'); }}>Limpar filtros</button>} />}
        {demoState === 'ok' && list.length > 0 && (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Documentos disponíveis">
            <table>
              <caption className="sr-only">Documentos disponíveis</caption>
              <thead><tr><th scope="col">Documento</th><th scope="col">Categoria</th><th scope="col">Versão vigente</th><th scope="col">Leitura</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {list.map((d) => {
                  const isRead = d.read || read[d.id];
                  return (
                    <tr key={d.id}>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap' }}>
                          <FileText size={20} aria-hidden="true" style={{ color: 'var(--brand-primary)', flex: 'none' }} />
                          <div><div style={{ fontWeight: 600 }}>{d.title}</div><div className="xs muted">{d.format} · {d.size} · {d.scope}</div></div>
                        </div>
                      </td>
                      <td>{d.category}</td>
                      <td><span className="badge">{d.version}</span> <span className="xs muted">{d.updated}</span></td>
                      <td>
                        {d.mustRead ? (isRead ? <span className="badge badge-success"><CheckCircle2 size={12} aria-hidden="true" />Confirmada</span> : <button className="btn btn-primary btn-sm" onClick={() => setRead((r) => ({ ...r, [d.id]: true }))}>Confirmar leitura</button>) : <span className="xs muted">Opcional</span>}
                      </td>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
                          <button className="icon-btn" aria-label={`Pré-visualizar ${d.title}`}><Eye size={18} aria-hidden="true" /></button>
                          <button className="icon-btn" aria-label={`Baixar ${d.title}`}><Download size={18} aria-hidden="true" /></button>
                          <button className="icon-btn" aria-label={fav[d.id] ? `Remover ${d.title} dos favoritos` : `Favoritar ${d.title}`} aria-pressed={!!fav[d.id]} onClick={() => setFav((f) => ({ ...f, [d.id]: !f[d.id] }))}>
                            <Star size={18} aria-hidden="true" fill={fav[d.id] ? 'var(--brand-accent)' : 'none'} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="xs muted" style={{ marginTop: 12 }}>Downloads usarão URL assinada de curta duração e arquivos privados (P2). Confirmação de leitura é por usuário e versão; não equivale a assinatura digital.</p>
    </>
  );
}
