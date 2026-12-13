import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CalendarDays, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDate, todaySP } from '../../lib/format';
import { Alert, PageHead, QueryState } from '../../components/ui';
import RequestThread, { attachRequestFiles } from './RequestThread';
import { OPEN_STATUSES, REQUEST_KINDS, REQUEST_KIND_LABEL, RequestStatus, ACCEPT_GALLERY } from './shared';
import '../../styles/galeria.css';

type Row = { id: string; number: number; kind: string; title: string; status: string; deadline: string; created_at: string };

export function SolicitacoesLista() {
  const uid = useAuth().session?.user.id;
  const q = useQuery({
    queryKey: ['mreqs', 'portal', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('material_requests').select('id,number,kind,title,status,deadline,created_at').order('created_at', { ascending: false });
      if (error) throw error;
      return data as Row[];
    },
  });
  const rows = q.data ?? [];
  const kpi: [string, number][] = [
    ['Em andamento', rows.filter((r) => OPEN_STATUSES.includes(r.status)).length],
    ['Aguardando você', rows.filter((r) => r.status === 'aguardando_informacoes').length],
    ['Entregues', rows.filter((r) => r.status === 'entregue').length],
  ];
  return (
    <>
      <PageHead title="Solicitar material" desc="Precisa de uma arte, vídeo ou impresso que não está na galeria? Peça para a equipe de marketing da franqueadora."
        actions={<Link className="btn btn-primary" to="/portal/solicitacoes/nova"><Plus size={16} aria-hidden="true" />Nova solicitação</Link>} />
      <div className="stack">
        <div className="req-kpis">{kpi.map(([l, n]) => <div key={l} className="card kpi"><span className="small muted">{l}</span><strong>{q.isPending ? '…' : n}</strong></div>)}</div>
        <div className="card">
          <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={rows.length === 0} emptyTitle="Nenhuma solicitação ainda" emptyText="Quando você pedir um material, o andamento aparece aqui: análise, produção e entrega.">
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {rows.map((r) => (
                <li key={r.id} className="req-row">
                  <div>
                    <h3><Link to={`/portal/solicitacoes/${r.id}`}>#{r.number} · {r.title}</Link></h3>
                    <div className="req-meta"><span>{REQUEST_KIND_LABEL[r.kind]}</span><span><CalendarDays size={12} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> prazo {fmtDate(r.deadline)}</span><span>aberto em {fmtDate(r.created_at)}</span></div>
                  </div>
                  <RequestStatus s={r.status} />
                </li>
              ))}
            </ul>
          </QueryState>
        </div>
      </div>
    </>
  );
}

export function SolicitacaoNova() {
  const auth = useAuth();
  const nav = useNavigate();
  const franchises = auth.active.filter((m) => m.role_scope === 'franchise' && m.franchise_id);
  const [f, setF] = useState({ franchise: franchises[0]?.franchise_id ?? '', kind: 'arte_redes', title: '', description: '', format_notes: '', deadline: '' });
  const [files, setFiles] = useState<File[]>([]);
  const [fieldErr, setFieldErr] = useState('');
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('create_material_request', {
        p_franchise: f.franchise, p_kind: f.kind, p_title: f.title.trim(), p_description: f.description.trim(), p_format_notes: f.format_notes.trim(), p_deadline: f.deadline,
      });
      if (error) throw error;
      let attachError: string | null = null;
      if (files.length) { try { await attachRequestFiles(data, 'reference', files); } catch (e) { attachError = friendlyError(e); } }
      return { id: data, attachError };
    },
    onSuccess: ({ id, attachError }) => nav(`/portal/solicitacoes/${id}`, { state: attachError ? { attachError } : { created: true } }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (f.title.trim().length < 4) return setFieldErr('Dê um título com pelo menos 4 caracteres.');
    if (f.description.trim().length < 10) return setFieldErr('Descreva o que precisa com pelo menos 10 caracteres.');
    if (!f.deadline) return setFieldErr('Informe até quando você precisa do material.');
    if (f.deadline < todaySP()) return setFieldErr('O prazo não pode ser no passado.');
    setFieldErr(''); create.mutate();
  };
  return (
    <>
      <PageHead title="Nova solicitação" crumbs={[{ to: '/portal/solicitacoes', label: 'Solicitar material' }, { label: 'Nova' }]} desc="Quanto mais claro o pedido, mais rápido a entrega. Você acompanha tudo por aqui." />
      <form className="card card-pad stack" style={{ maxWidth: 760 }} onSubmit={submit} noValidate>
        {(fieldErr || create.error) && <Alert tone="danger">{fieldErr || friendlyError(create.error)}</Alert>}
        {franchises.length > 1 && <div className="field"><label htmlFor="sm-fr">Franquia</label>
          <select id="sm-fr" className="select" value={f.franchise} onChange={(e) => setF({ ...f, franchise: e.target.value })}>{franchises.map((m) => <option key={m.franchise_id} value={m.franchise_id!}>{m.franchise_name}</option>)}</select></div>}
        <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>O que você precisa?</legend>
          <div className="chips" role="radiogroup" aria-label="Tipo de material">
            {REQUEST_KINDS.map(([k, l]) => <label key={k} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="radio" name="kind" checked={f.kind === k} onChange={() => setF({ ...f, kind: k })} />{l}</label>)}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="sm-t">Título do pedido</label><input id="sm-t" className="input" maxLength={140} placeholder="Ex.: Arte de stories para a promoção de sábado" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div className="field"><label htmlFor="sm-d">Descreva o material</label>
          <textarea id="sm-d" className="textarea" rows={6} maxLength={8000} placeholder="Texto que deve aparecer, produtos, público, tom, referências, o que não pode faltar…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="grid grid-2">
          <div className="field"><label htmlFor="sm-f">Formato ou canal (opcional)</label><input id="sm-f" className="input" maxLength={300} placeholder="Ex.: Stories 1080×1920, Instagram, A4" value={f.format_notes} onChange={(e) => setF({ ...f, format_notes: e.target.value })} /></div>
          <div className="field"><label htmlFor="sm-p">Preciso até</label><input id="sm-p" className="input" type="date" min={todaySP()} value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="sm-a">Referências (opcional)</label>
          <input id="sm-a" className="input" type="file" multiple accept={ACCEPT_GALLERY + ',.docx'} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          <span className="xs muted">Logos, fotos, exemplos de que você gosta. Até 100 MB por arquivo.{files.length > 0 && ` ${files.length} selecionado(s).`}</span></div>
        <Alert tone="info">Não inclua preços, promoções ou condições que não estejam confirmados pela franqueadora: a equipe vai validar antes de produzir.</Alert>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Link className="btn btn-secondary" to="/portal/solicitacoes">Cancelar</Link>
          <button className="btn btn-primary" disabled={create.isPending}>{create.isPending ? 'Enviando…' : 'Enviar solicitação'}</button>
        </div>
      </form>
    </>
  );
}

export function SolicitacaoDetalhe() {
  const { id = '' } = useParams();
  const st = useLocation().state as { attachError?: string; created?: boolean } | null;
  return (
    <>
      <PageHead title="Solicitação de material" crumbs={[{ to: '/portal/solicitacoes', label: 'Solicitar material' }, { label: 'Pedido' }]} />
      {st?.created && <div style={{ marginBottom: 12 }}><Alert tone="success" title="Solicitação enviada.">A equipe de marketing foi avisada. Você será notificado a cada novidade.</Alert></div>}
      {st?.attachError && <div style={{ marginBottom: 12 }}><Alert tone="warning" title="Pedido enviado, mas um arquivo falhou.">{st.attachError} Envie as referências novamente abaixo.</Alert></div>}
      <RequestThread id={id} staff={false} />
    </>
  );
}
