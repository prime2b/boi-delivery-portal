import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, Lock, RefreshCw, SearchX, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PageHead({ title, desc, crumbs, actions }: { title: string; desc?: string; crumbs?: { to?: string; label: string }[]; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {crumbs && (
          <nav className="breadcrumb" aria-label="Trilha de navegação">
            {crumbs.map((c, i) => (
              <span key={c.label}>
                {i > 0 && ' / '}
                {c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}

type Tone = 'info' | 'warning' | 'danger' | 'success';
const toneIcon = { info: Info, warning: AlertTriangle, danger: XCircle, success: CheckCircle2 };
export function Alert({ tone = 'info', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  const Icon = toneIcon[tone];
  return (
    <div className={`alert alert-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <div>{title && <strong>{title} </strong>}{children}</div>
    </div>
  );
}

export function StateBox({ kind, title, text, action, image }: { kind: 'empty' | 'error' | 'forbidden' | 'unavailable'; title: string; text: string; action?: ReactNode; image?: string }) {
  const Icon = kind === 'empty' ? SearchX : kind === 'forbidden' ? Lock : kind === 'error' ? XCircle : RefreshCw;
  return (
    <div className="state" role={kind === 'error' ? 'alert' : undefined}>
      {image ? <img src={image} alt="" /> : <div className="state-icon"><Icon size={26} aria-hidden="true" /></div>}
      <h3>{title}</h3>
      <p className="muted small" style={{ maxWidth: 420 }}>{text}</p>
      {action}
    </div>
  );
}

export function Skeleton({ h = 16, w = '100%' }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} aria-hidden="true" />;
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${value}%` }} />
    </div>
  );
}

export function Placeholder({ title, fr, items }: { title: string; fr: string; items: string[] }) {
  return (
    <>
      <PageHead title={title} desc={`Módulo previsto (${fr}). Representado na arquitetura de navegação; protótipo detalhado fora do recorte da P0.`} />
      <div className="card card-pad stack">
        <Alert tone="info" title="Representação de arquitetura.">Esta rota existe para validar a navegação e o escopo. O fluxo completo será prototipado e implementado na fase indicada no backlog.</Alert>
        <h3>Escopo aprovado (PRD 1.4)</h3>
        <ul className="list-plain">{items.map((i) => <li key={i}><CheckCircle2 size={16} aria-hidden="true" style={{ color: 'var(--success)' }} />{i}</li>)}</ul>
      </div>
    </>
  );
}
