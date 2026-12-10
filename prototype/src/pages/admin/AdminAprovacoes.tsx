import { useState } from 'react';
import { Check, MessageSquare, X } from 'lucide-react';
import { approvals, statusLabel } from '../../data/demo';
import { Alert, PageHead } from '../../components/ui';

export default function AdminAprovacoes() {
  const [items, setItems] = useState(approvals);
  const [sel, setSel] = useState(approvals[0].id);
  const [note, setNote] = useState('');
  const a = items.find((x) => x.id === sel)!;
  const decide = (status: string) => setItems((list) => list.map((x) => (x.id === sel ? { ...x, status } : x)));
  const open = ['draft', 'in_review', 'changes_requested'].includes(a.status);

  return (
    <>
      <PageHead title="Fila de aprovação" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Aprovações' }]} desc="Criações livres do Studio e rascunhos de Marketing e Boi Conecta aguardando revisão humana." />
      <div className="layout-split">
        <section className="card" aria-label="Itens na fila">
          <div className="card-head"><h2 style={{ fontSize: 'var(--text-md)' }}>Pendentes e recentes</h2><span className="xs muted">{items.length} itens</span></div>
          <div role="listbox" aria-label="Selecionar item para revisão">
            {items.map((x) => (
              <div key={x.id} role="option" tabIndex={0} aria-selected={sel === x.id} className="queue-item" onClick={() => setSel(x.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSel(x.id)} style={{ cursor: 'pointer', background: sel === x.id ? 'var(--surface-muted)' : undefined }}>
                <img src={x.image} alt="" />
                <div className="stack-sm" style={{ gap: 2 }}><strong className="small">{x.title}</strong><span className="xs muted">{x.origin} · enviado {x.submitted}</span></div>
                <span className={`badge ${statusLabel[x.status].tone}`}>{statusLabel[x.status].label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card card-pad stack" aria-labelledby="rev-titulo">
          <div className="row-between"><h2 id="rev-titulo" style={{ fontSize: 'var(--text-lg)' }}>{a.title}</h2><span className={`badge ${statusLabel[a.status].tone}`}>{statusLabel[a.status].label}</span></div>
          <p className="small muted">{a.origin} · versão {a.version} (imutável) · enviado em {a.submitted}</p>
          <img src={a.image} alt={`Prévia de ${a.title}`} style={{ width: 'min(100%, 320px)', borderRadius: 12, border: '1px solid var(--border)' }} />
          <div className="stack-sm">
            <h3 className="small" style={{ fontFamily: 'var(--font-body)', fontWeight: 600 }}>Checklist de revisão</h3>
            {['Logotipo e cores do Brand Kit preservados', 'Sem preço, desconto, cupom ou promessa não confirmados', 'Ortografia e chamada revisadas', 'Imagens com uso autorizado'].map((c) => <label key={c} className="toggle"><input type="checkbox" /> {c}</label>)}
          </div>
          <div className="field"><label htmlFor="parecer">Parecer para o autor</label><textarea id="parecer" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Obrigatório ao solicitar ajustes ou rejeitar" /></div>
          {open ? (
            <div className="row">
              <button className="btn btn-primary" onClick={() => decide('approved')}><Check size={16} aria-hidden="true" />Aprovar {a.version}</button>
              <button className="btn btn-secondary" disabled={!note.trim()} onClick={() => decide('changes_requested')}><MessageSquare size={16} aria-hidden="true" />Solicitar ajustes</button>
              <button className="btn btn-ghost" disabled={!note.trim()} onClick={() => decide('rejected')}><X size={16} aria-hidden="true" />Rejeitar</button>
            </div>
          ) : (
            <Alert tone={a.status === 'approved' ? 'success' : 'warning'}>{a.status === 'approved' ? `Versão ${a.version} aprovada: exportação liberada ao autor. Revogar impede novas exportações.` : 'Decisão registrada. O autor foi notificado.'}</Alert>
          )}
          {a.ai && <p className="xs muted">Origem IA registrada internamente. A aprovação é sempre humana.</p>}
        </section>
      </div>
    </>
  );
}
