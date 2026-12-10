import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Paperclip, Plus } from 'lucide-react';
import { notifications, onboarding, suggestions, tickets } from '../data/demo';
import { Alert, PageHead, Progress } from '../components/ui';

export function Jornada() {
  const total = onboarding.flatMap((p) => p.steps).length;
  const done = onboarding.flatMap((p) => p.steps).filter((s) => s.done).length;
  return (
    <>
      <PageHead title="Minha jornada" desc="Etapas de onboarding definidas pela franqueadora. Sem pontuação ou ranking." />
      <div className="card card-pad stack" style={{ marginBottom: 16 }}>
        <div className="row-between"><strong>{done} de {total} etapas concluídas</strong><span className="small muted">Responsável: Gestor da rede (fictício)</span></div>
        <Progress value={Math.round((done / total) * 100)} label="Progresso do onboarding" />
      </div>
      <div className="grid grid-2">
        {onboarding.map((p) => (
          <section key={p.phase} className="card card-pad" aria-labelledby={`fase-${p.phase}`}>
            <h2 id={`fase-${p.phase}`} style={{ fontSize: 'var(--text-md)' }}>{p.phase}</h2>
            <ul className="list-plain">
              {p.steps.map((s) => (
                <li key={s.t}>
                  {s.done ? <CheckCircle2 size={18} aria-label="concluída" style={{ color: 'var(--success)', flex: 'none' }} /> : <Circle size={18} aria-label="pendente" style={{ color: 'var(--text-muted)', flex: 'none' }} />}
                  <span className="grow">{s.t}<span className="xs muted" style={{ display: 'block' }}>{'optional' in s && s.optional ? 'Opcional' : 'Obrigatória'}{'evidence' in s && s.evidence ? ' · requer evidência validada' : ''}</span></span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export function Atendimento() {
  const [creating, setCreating] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <>
      <PageHead title="Atendimento" desc="Chamados com a equipe da franqueadora. O atendimento humano está sempre disponível." actions={<button className="btn btn-primary" onClick={() => { setCreating(true); setSent(false); }}><Plus size={16} aria-hidden="true" />Abrir chamado</button>} />
      {creating && (
        <form className="card card-pad stack" style={{ marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); setSent(true); setCreating(false); }}>
          <h2 style={{ fontSize: 'var(--text-md)' }}>Novo chamado</h2>
          <div className="grid grid-2">
            <div className="field"><label htmlFor="t-assunto">Assunto</label><input id="t-assunto" className="input" required /></div>
            <div className="field"><label htmlFor="t-cat">Categoria</label><select id="t-cat" className="select"><option>Suporte à rede</option><option>Marketing</option><option>Tecnologia</option><option>Treinamento</option></select></div>
          </div>
          <div className="field"><label htmlFor="t-desc">Descrição</label><textarea id="t-desc" className="textarea" required /></div>
          <div className="row"><button type="button" className="btn btn-secondary btn-sm"><Paperclip size={14} aria-hidden="true" />Anexar arquivo</button><span className="xs muted">Sugestão de artigos pela Boi IA será opcional e não impede a abertura.</span></div>
          <div className="row"><button className="btn btn-primary" type="submit">Enviar</button><button className="btn btn-ghost" type="button" onClick={() => setCreating(false)}>Cancelar</button></div>
        </form>
      )}
      {sent && <div style={{ marginBottom: 16 }}><Alert tone="success" title="Demo:">no produto, o chamado seria registrado e você receberia o número de protocolo. Nada foi enviado.</Alert></div>}
      <div className="card table-wrap" tabIndex={0} role="region" aria-label="Meus chamados">
        <table>
          <caption className="sr-only">Meus chamados</caption>
          <thead><tr><th scope="col">Nº</th><th scope="col">Assunto</th><th scope="col">Departamento</th><th scope="col">Status</th><th scope="col">SLA</th><th scope="col">Atualizado</th></tr></thead>
          <tbody>{tickets.map((t) => <tr key={t.id}><td>{t.id}</td><td style={{ fontWeight: 600 }}>{t.subject}</td><td>{t.dept}</td><td><span className={`badge ${t.status === 'Resolvido' ? 'badge-success' : t.status.startsWith('Aguardando') ? 'badge-warning' : 'badge-info'}`}>{t.status}</span></td><td>{t.sla}</td><td>{t.updated}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

export function Sugestoes() {
  return (
    <>
      <PageHead title="Sugestões" desc="Canal privado com a franqueadora. Sem votação pública nem comentários entre franqueados." actions={<button className="btn btn-primary"><Plus size={16} aria-hidden="true" />Nova sugestão</button>} />
      <div className="card table-wrap" tabIndex={0} role="region" aria-label="Minhas sugestões">
        <table>
          <caption className="sr-only">Minhas sugestões</caption>
          <thead><tr><th scope="col">Sugestão</th><th scope="col">Categoria</th><th scope="col">Status</th><th scope="col">Enviada</th></tr></thead>
          <tbody>{suggestions.map((s) => <tr key={s.id}><td style={{ fontWeight: 600 }}>{s.title}</td><td>{s.category}</td><td><span className={`badge ${s.status === 'Planejada' ? 'badge-success' : 'badge-info'}`}>{s.status}</span></td><td>{s.date}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

export function Notificacoes() {
  const [items, setItems] = useState(notifications);
  const [only, setOnly] = useState(false);
  const list = items.filter((n) => !only || n.unread);
  return (
    <>
      <PageHead title="Notificações" actions={<><button className="chip" aria-pressed={only} onClick={() => setOnly((o) => !o)}>Somente não lidas</button><button className="btn btn-secondary" onClick={() => setItems((l) => l.map((n) => ({ ...n, unread: false })))}>Marcar todas como lidas</button></>} />
      <div className="card card-body">
        {list.length === 0 ? <p className="muted small" style={{ padding: 24, textAlign: 'center' }}>Tudo em dia. Nenhuma notificação não lida.</p> : (
          <ul className="list-plain">
            {list.map((n) => (
              <li key={n.id}>
                <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, flex: 'none', background: n.unread ? 'var(--brand-primary)' : 'var(--border)' }} />
                <span className="grow"><Link to={n.link} style={{ fontWeight: n.unread ? 700 : 400 }}>{n.title}</Link><span className="xs muted" style={{ display: 'block' }}>{n.time}{n.unread ? ' · não lida' : ' · lida'}</span></span>
                {n.unread && <button className="btn btn-ghost btn-sm" onClick={() => setItems((l) => l.map((x) => (x.id === n.id ? { ...x, unread: false } : x)))}>Marcar como lida</button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
