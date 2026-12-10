import { useState } from 'react';
import { Bot, Copy, FileText, LifeBuoy, Plus, Send, Square, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHead } from '../components/ui';

type Msg = { role: 'user' | 'ai'; text: string; sources?: { doc: string; ver: string; page: string }[]; noSource?: boolean };

const initial: Msg[] = [
  { role: 'user', text: 'Quais documentos preciso apresentar no credenciamento de um açougue?' },
  { role: 'ai', text: 'Segundo o checklist vigente, o credenciamento pede os dados cadastrais do estabelecimento, o responsável legal e o aceite dos termos de parceria. O passo a passo está na seção 2 do documento.', sources: [{ doc: 'Checklist de credenciamento de estabelecimento', ver: 'v2', page: 'p. 2' }] },
  { role: 'user', text: 'Qual a comissão que o parceiro paga por pedido?' },
  { role: 'ai', noSource: true, text: 'Não encontrei essa informação nos documentos oficiais disponíveis para você. Não vou estimar valores comerciais. Recomendo abrir um chamado para a equipe da franqueadora.' },
];

export default function BoiIA() {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState('');

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setMsgs((m) => [...m, { role: 'user', text }, { role: 'ai', noSource: true, text: 'Protótipo: a Boi IA ainda não está conectada. Nenhuma resposta é gerada aqui; a integração com recuperação filtrada por permissão (RAG) está prevista para a P4.' }]);
    setText('');
  }

  return (
    <>
      <PageHead title="Boi IA" desc="Assistente com respostas baseadas apenas em documentos oficiais autorizados para você." />
      <div className="chat">
        <aside className="card card-body stack-sm chat-list" aria-label="Conversas">
          <button className="btn btn-primary btn-block" onClick={() => setMsgs([])}><Plus size={16} aria-hidden="true" />Nova conversa</button>
          <p className="xs muted" style={{ marginTop: 8 }}>Recentes</p>
          <button className="layer-row" aria-current="true" style={{ border: 0, background: 'var(--surface-muted)', textAlign: 'left', cursor: 'pointer' }}>Credenciamento de açougue</button>
          <button className="layer-row" style={{ border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer' }}>Roteiro de primeira visita</button>
          <p className="xs muted" style={{ marginTop: 'auto' }}>Histórico privado. Retenção e exclusão conforme política LGPD a definir.</p>
        </aside>
        <section className="card chat-main" aria-label="Conversa">
          <div className="messages" aria-live="polite">
            {msgs.length === 0 && (
              <div className="state">
                <div className="state-icon"><Bot size={26} aria-hidden="true" /></div>
                <h3>Como posso ajudar?</h3>
                <div className="chips" style={{ justifyContent: 'center' }}>
                  {['Como preparar a primeira visita?', 'Onde encontro o manual da marca?', 'Resuma o guia de abordagem v3'].map((s) => <button key={s} className="chip" onClick={() => setText(s)}>{s}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`msg ${m.role === 'user' ? 'msg-user' : 'msg-ai'}`}>
                {m.role === 'ai' && <span className="avatar" aria-hidden="true" style={{ background: 'var(--brand-primary)', color: '#fff' }}><Bot size={18} /></span>}
                <div className="stack-sm">
                  <div className="bubble"><span className="sr-only">{m.role === 'user' ? 'Você: ' : 'Boi IA: '}</span>{m.text}</div>
                  {m.sources && (
                    <div className="row" style={{ gap: 6 }}>
                      <span className="xs muted">Fonte:</span>
                      {m.sources.map((s) => <Link key={s.doc} to="/portal/documentos" className="cite"><FileText size={12} aria-hidden="true" />{s.doc} · {s.ver} · {s.page}</Link>)}
                    </div>
                  )}
                  {m.noSource && m.role === 'ai' && <div className="row" style={{ gap: 6 }}><span className="badge badge-warning">Sem fonte oficial</span><Link to="/portal/atendimento" className="btn btn-secondary btn-sm"><LifeBuoy size={14} aria-hidden="true" />Abrir chamado</Link></div>}
                  {m.role === 'ai' && (
                    <div className="row" style={{ gap: 0 }}>
                      <button className="icon-btn" aria-label="Copiar resposta"><Copy size={16} aria-hidden="true" /></button>
                      <button className="icon-btn" aria-label="Resposta útil"><ThumbsUp size={16} aria-hidden="true" /></button>
                      <button className="icon-btn" aria-label="Resposta não útil"><ThumbsDown size={16} aria-hidden="true" /></button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <form className="composer" onSubmit={send}>
            <label htmlFor="pergunta" className="sr-only">Sua pergunta</label>
            <textarea id="pergunta" className="textarea" placeholder="Pergunte sobre documentos, marketing, cursos…" value={text} onChange={(e) => setText(e.target.value)} rows={1} />
            <button type="button" className="icon-btn" aria-label="Parar geração" disabled><Square size={18} aria-hidden="true" /></button>
            <button type="submit" className="btn btn-primary" aria-label="Enviar pergunta"><Send size={16} aria-hidden="true" /></button>
          </form>
        </section>
      </div>
    </>
  );
}
