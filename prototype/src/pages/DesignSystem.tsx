import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { img } from '../data/demo';
import { Alert, PageHead, Progress, Skeleton, StateBox } from '../components/ui';

const tokens = [
  ['--brand-primary', 'Marca · ação primária'], ['--brand-accent', 'Marca · destaque'], ['--brand-red-ui', 'Site · realce'], ['--campaign-red', 'Campanha'],
  ['--campaign-cream', 'Campanha'], ['--cream', 'Site · faixas'], ['--canvas', 'Fundo'], ['--surface', 'Cards'], ['--surface-muted', 'Secundário (derivado)'],
  ['--border', 'Decorativo'], ['--border-control', 'Controles (derivado)'], ['--text-primary', 'Texto'], ['--text-muted', 'Texto secundário'],
  ['--success', 'Sucesso'], ['--warning', 'Atenção'], ['--danger', 'Erro'], ['--info', 'Informação'],
];

export default function DesignSystem() {
  return (
    <>
      <PageHead title="Design system provisório" desc="Tokens, componentes e estados da P0. Detalhes e contraste em docs/decisions/ADR-0002 e docs/p0/contraste.md." crumbs={[{ to: '/portal', label: 'Portal' }, { label: 'Design system' }]} />
      <div className="stack" style={{ gap: 'var(--sp-6)' }}>
        <section className="stack" aria-labelledby="ds-cores"><h2 id="ds-cores">Cores</h2>
          <div className="grid grid-auto">{tokens.map(([t, d]) => <div key={t} className="card" style={{ overflow: 'hidden' }}><div className="token-swatch" style={{ background: `var(${t})` }} /><div className="card-body"><code className="small">{t}</code><div className="xs muted">{d}</div></div></div>)}</div>
        </section>
        <section className="card card-pad stack" aria-labelledby="ds-tipo"><h2 id="ds-tipo">Tipografia</h2>
          <p style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-display)', fontWeight: 800, lineHeight: 1.1 }}>Display 40 · Nunito 800</p>
          <h1>Título 32 · Nunito 800</h1><h2>Título 24 · Nunito 800</h2><h3>Título 20 · Nunito 700</h3>
          <p>Corpo 16 · Inter 400 — Comunicados oficiais, marketing, treinamento e suporte.</p><p className="small">Corpo 14 · Inter 400</p><p className="xs muted">Legenda 12 · Inter 400</p>
        </section>
        <section className="card card-pad stack" aria-labelledby="ds-botoes"><h2 id="ds-botoes">Botões e estados</h2>
          <div className="row"><button className="btn btn-primary"><Plus size={16} aria-hidden="true" />Primário</button><button className="btn btn-accent">Destaque</button><button className="btn btn-secondary">Secundário</button><button className="btn btn-ghost">Discreto</button><button className="btn btn-danger">Destrutivo</button><button className="btn btn-primary" disabled>Desabilitado</button><button className="btn btn-primary" aria-busy="true">Salvando…</button></div>
          <div className="row"><span className="badge">Neutro</span><span className="badge badge-brand">Marca</span><span className="badge badge-accent">Destaque</span><span className="badge badge-success">Aprovado</span><span className="badge badge-warning">Pendente</span><span className="badge badge-danger">Rejeitado</span><span className="badge badge-info">Em revisão</span></div>
          <p className="xs muted">Foco visível: navegue com Tab. Estados nunca dependem só de cor (rótulo/ícone sempre presente).</p>
        </section>
        <section className="card card-pad stack" aria-labelledby="ds-form"><h2 id="ds-form">Formulários</h2>
          <div className="grid grid-2">
            <div className="field"><label htmlFor="ds-a">Campo padrão</label><input id="ds-a" className="input" placeholder="Digite…" aria-describedby="ds-a-h" /><span id="ds-a-h" className="hint">Texto de ajuda</span></div>
            <div className="field"><label htmlFor="ds-b">Campo com erro</label><input id="ds-b" className="input" aria-invalid="true" aria-describedby="ds-b-e" defaultValue="email-invalido" /><span id="ds-b-e" className="error-text">Informe um e-mail válido.</span></div>
          </div>
        </section>
        <section className="stack" aria-labelledby="ds-feedback"><h2 id="ds-feedback">Feedback</h2>
          <Alert tone="info" title="Informação.">Mensagem neutra de contexto.</Alert>
          <Alert tone="success" title="Sucesso.">Ação concluída e registrada.</Alert>
          <Alert tone="warning" title="Atenção.">Integração não configurada.</Alert>
          <Alert tone="danger" title="Erro.">Não foi possível salvar. Nenhum dado foi alterado.</Alert>
          <div className="card card-pad stack-sm" role="group" aria-label="Exemplo de carregamento"><Skeleton h={20} w="40%" /><Skeleton h={14} /><Skeleton h={14} w="80%" /></div>
          <Progress value={62} label="Exemplo de progresso" />
        </section>
        <section className="grid grid-2" aria-label="Estados de página">
          <div className="card"><StateBox kind="empty" image={img.clique} title="Vazio (com mascote, uso seletivo)" text="Nenhuma campanha favorita ainda. Explore a Central de Marketing." action={<Link to="/portal/marketing" className="btn btn-secondary btn-sm">Ver campanhas</Link>} /></div>
          <div className="card"><StateBox kind="forbidden" title="Sem permissão" text="Este conteúdo não está disponível para seu perfil. Se precisar de acesso, fale com o titular da franquia." /></div>
          <div className="card"><StateBox kind="error" title="Erro" text="O serviço não respondeu. Tente novamente." action={<button className="btn btn-secondary btn-sm">Tentar novamente</button>} /></div>
          <div className="card"><StateBox kind="unavailable" title="Indisponível" text="Provedor externo fora do ar. O restante do portal segue funcionando." /></div>
        </section>
      </div>
    </>
  );
}
