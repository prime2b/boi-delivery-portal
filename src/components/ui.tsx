import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, CheckCircle2, Info, Lock, RefreshCw, SearchX, X, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PageHead({ title, desc, crumbs, actions }: { title: ReactNode; desc?: string; crumbs?: { to?: string; label: string }[]; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {crumbs && (
          <nav className="breadcrumb" aria-label="Trilha de navegação">
            {crumbs.map((c, i) => (
              <span key={c.label}>{i > 0 && ' / '}{c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}</span>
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
export function Alert({ tone = 'info', title, children }: { tone?: Tone; title?: string; children?: ReactNode }) {
  const Icon = toneIcon[tone];
  return (
    <div className={`alert alert-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <div>{title && <strong>{title} </strong>}{children}</div>
    </div>
  );
}

export function StateBox({ kind, title, text, action }: { kind: 'empty' | 'error' | 'forbidden' | 'unavailable'; title: string; text: string; action?: ReactNode }) {
  const Icon = kind === 'empty' ? SearchX : kind === 'forbidden' ? Lock : kind === 'error' ? XCircle : RefreshCw;
  return (
    <div className="state" role={kind === 'error' ? 'alert' : undefined}>
      <div className="state-icon"><Icon size={26} aria-hidden="true" /></div>
      <h2 className="state-title">{title}</h2>
      <p className="muted small" style={{ maxWidth: 440 }}>{text}</p>
      {action}
    </div>
  );
}

export function Skeleton({ h = 16, w = '100%' }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} aria-hidden="true" />;
}

export function LoadingRows({ rows = 3, label = 'Carregando' }: { rows?: number; label?: string }) {
  return <div className="card-body stack" role="status" aria-busy="true" aria-label={label}>{Array.from({ length: rows }, (_, i) => <Skeleton key={i} h={40} />)}</div>;
}

export function QueryState({ isPending, error, onRetry, empty, emptyTitle, emptyText, emptyAction, children }: {
  isPending: boolean; error: unknown; onRetry: () => void; empty: boolean; emptyTitle: string; emptyText: string; emptyAction?: ReactNode; children: ReactNode;
}) {
  if (isPending) return <LoadingRows />;
  if (error) return <StateBox kind="error" title="Não foi possível carregar" text="O servidor não respondeu como esperado. Nenhum dado foi alterado." action={<button className="btn btn-secondary" onClick={onRetry}>Tentar novamente</button>} />;
  if (empty) return <StateBox kind="empty" title={emptyTitle} text={emptyText} action={emptyAction} />;
  return <>{children}</>;
}

export function Modal({ open, onOpenChange, title, description, children, wide }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode; wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className={`modal${wide ? ' modal-wide' : ''}`} aria-describedby={description ? undefined : undefined}>
          <div className="row-between" style={{ marginBottom: 'var(--sp-4)' }}>
            <Dialog.Title asChild><h2 style={{ fontSize: 'var(--text-lg)' }}>{title}</h2></Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label="Fechar"><X size={18} aria-hidden="true" /></Dialog.Close>
          </div>
          {description ? <Dialog.Description className="small muted" style={{ marginBottom: 16 }}>{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <span id={id} className="error-text" role="alert"><XCircle size={12} aria-hidden="true" />{message}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    active: ['Ativo', 'badge-success'], pending: ['Convite pendente', 'badge-info'], suspended: ['Suspenso', 'badge-warning'],
    revoked: ['Revogado', 'badge-danger'], closed: ['Encerrada', 'badge-danger'], draft: ['Rascunho', ''], published: ['Publicado', 'badge-success'],
    archived: ['Arquivado', ''], accepted: ['Aceito', 'badge-success'], expired: ['Expirado', 'badge-warning'],
  };
  const [label, tone] = map[status] ?? [status, ''];
  return <span className={`badge ${tone}`}>{label}</span>;
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
