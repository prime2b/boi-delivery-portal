import { useState } from 'react';
import { Bot, CalendarClock, Check, Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { feed, img, statusLabel } from '../../data/demo';
import { Alert, PageHead } from '../../components/ui';

type Draft = { id: string; title: string; body: string; status: string; origin: 'IA' | 'Manual'; version: number };

export default function AdminConecta() {
  const [tab, setTab] = useState<'fila' | 'publicados' | 'automacao'>('fila');
  const [drafts, setDrafts] = useState<Draft[]>([
    { id: 'r1', title: 'Dicas de abordagem para dezembro', body: 'Rascunho gerado: três sugestões para visitar açougues no período de festas, com foco em planejamento de estoque do parceiro…', status: 'draft', origin: 'IA', version: 1 },
    { id: 'r2', title: 'Lembrete: leitura do Guia de abordagem v3', body: 'Comunicado manual para titulares da região Interior SP.', status: 'in_review', origin: 'Manual', version: 2 },
  ]);
  const [log, setLog] = useState<string[]>([]);
  const setStatus = (id: string, status: string, msg: string) => { setDrafts((d) => d.map((x) => (x.id === id ? { ...x, status } : x))); setLog((l) => [msg, ...l]); };

  return (
    <>
      <PageHead title="Boi Conecta" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Boi Conecta' }]} desc="Feed oficial e unilateral da franqueadora. Franqueados apenas leem e confirmam leitura." actions={<button className="btn btn-primary"><Plus size={16} aria-hidden="true" />Nova publicação</button>} />
      <div className="tabs" role="tablist" aria-label="Seções do Boi Conecta">
        {([['fila', 'Fila de revisão'], ['publicados', 'Publicados'], ['automacao', 'Automação']] as const).map(([id, l]) => <button key={id} role="tab" className="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>)}
      </div>

      {tab === 'fila' && (
        <div className="layout-main-aside">
          <div className="stack">
            {drafts.map((d) => (
              <article key={d.id} className="card card-pad stack-sm" aria-labelledby={`dr-${d.id}`}>
                <div className="row" style={{ gap: 6 }}>
                  <span className={`badge ${statusLabel[d.status].tone}`}>{statusLabel[d.status].label}</span>
                  {d.origin === 'IA' ? <span className="badge badge-info"><Bot size={12} aria-hidden="true" />Gerado por IA · requer revisão humana</span> : <span className="badge">Manual</span>}
                  <span className="xs muted">versão v{d.version} · audiência: Interior SP · titulares</span>
                </div>
                <h2 id={`dr-${d.id}`} style={{ fontSize: 'var(--text-md)' }}>{d.title}</h2>
                <p className="small muted">{d.body}</p>
                {d.status === 'approved' && <Alert tone="success">Versão v{d.version} aprovada. Publique agora ou agende; editar o conteúdo invalida a aprovação.</Alert>}
                {d.status === 'published' && <Alert tone="success">Publicado para a audiência elegível.</Alert>}
                <div className="row">
                  {['draft', 'in_review', 'changes_requested'].includes(d.status) && <>
                    <button className="btn btn-primary btn-sm" onClick={() => setStatus(d.id, 'approved', `Carlos Lima aprovou “${d.title}” v${d.version}`)}><Check size={14} aria-hidden="true" />Aprovar versão</button>
                    <button className="btn btn-secondary btn-sm"><Pencil size={14} aria-hidden="true" />Editar</button>
                    {d.origin === 'IA' && <button className="btn btn-secondary btn-sm" disabled aria-disabled="true"><RefreshCw size={14} aria-hidden="true" />Gerar outra versão</button>}
                    <button className="btn btn-ghost btn-sm" onClick={() => setStatus(d.id, 'rejected', `Carlos Lima rejeitou “${d.title}”`)}><X size={14} aria-hidden="true" />Rejeitar</button>
                  </>}
                  {d.status === 'approved' && <>
                    <button className="btn btn-primary btn-sm" onClick={() => setStatus(d.id, 'published', `Publicado “${d.title}” v${d.version} (Interior SP)`)}>Publicar agora</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => setStatus(d.id, 'scheduled', `Agendado “${d.title}” para 11/12/2026 09:00 (America/Sao_Paulo)`)}><CalendarClock size={14} aria-hidden="true" />Agendar</button>
                  </>}
                </div>
              </article>
            ))}
          </div>
          <aside className="card card-pad stack-sm" aria-labelledby="hist-titulo">
            <h2 id="hist-titulo" style={{ fontSize: 'var(--text-md)' }}>Histórico (auditoria)</h2>
            {log.length === 0 ? <p className="small muted">Nenhuma ação nesta sessão de demonstração.</p> : <ul className="timeline">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
            <p className="xs muted">Nenhuma geração de IA aprova a própria saída. A publicação revalida versão, estado, permissão e audiência.</p>
          </aside>
        </div>
      )}

      {tab === 'publicados' && (
        <div className="card table-wrap" tabIndex={0} role="region" aria-label="Publicações">
          <table>
            <caption className="sr-only">Publicações</caption>
            <thead><tr><th scope="col">Publicação</th><th scope="col">Tipo</th><th scope="col">Data</th><th scope="col">Leituras</th></tr></thead>
            <tbody>{feed.map((p) => <tr key={p.id}><td style={{ fontWeight: 600 }}>{p.title}</td><td>{p.type}</td><td>{p.date}</td><td className="muted">— (sem dados)</td></tr>)}</tbody>
          </table>
        </div>
      )}

      {tab === 'automacao' && (
        <div className="grid grid-2">
          <section className="card card-pad stack" aria-labelledby="auto-titulo">
            <div className="row-between"><h2 id="auto-titulo" style={{ fontSize: 'var(--text-md)' }}>Geração programada de rascunhos</h2><span className="badge badge-danger">Desligada</span></div>
            <Alert tone="warning" title="Desligada por padrão.">Só pode ser ativada após homologação e autorização explícita. Gera apenas rascunhos para revisão humana; nunca publica sozinha.</Alert>
            <label className="toggle"><input type="checkbox" disabled /> Ativar automação</label>
            <div className="grid grid-2">
              <div className="field"><label htmlFor="freq">Frequência</label><select id="freq" className="select" disabled><option>3 posts por semana</option></select></div>
              <div className="field"><label htmlFor="hora">Horário (America/Sao_Paulo)</label><input id="hora" className="input" defaultValue="06:00" disabled /></div>
            </div>
            <div className="field"><label htmlFor="temas">Temas permitidos</label><input id="temas" className="input" defaultValue="Boas práticas, marketing regional, educação comercial, sazonalidade" disabled /></div>
            <div className="field"><label htmlFor="orc">Orçamento interno mensal</label><input id="orc" className="input" defaultValue="Definido pela franqueadora" disabled /><span className="hint">Controle interno de custo; não é carteira de créditos.</span></div>
            <button className="btn btn-secondary" disabled aria-disabled="true"><Bot size={16} aria-hidden="true" />Gerar rascunho agora</button>
          </section>
          <section className="card card-pad stack-sm" aria-labelledby="jobs-titulo">
            <h2 id="jobs-titulo" style={{ fontSize: 'var(--text-md)' }}>Execuções</h2>
            <p className="small muted">Nenhuma execução. Estados previstos: queued, running, succeeded, failed, cancelled, com tentativas, custo e erro visíveis.</p>
            <img src={img.notificacao} alt="" style={{ width: 120, borderRadius: 12, marginTop: 8, opacity: 0.9 }} />
          </section>
        </div>
      )}
    </>
  );
}
