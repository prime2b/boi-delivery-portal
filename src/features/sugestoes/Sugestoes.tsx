import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lightbulb, Paperclip, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { fmtDateTime } from '../../lib/format';
import { Alert, LoadingRows, Modal, PageHead, QueryState, StateBox } from '../../components/ui';
import { attachSuggestionFile, fileOk, isClosed, SUGG_ALLOWED, SUGG_FILE_ERROR, SuggestionReply, SuggestionStatus, SuggestionThread } from './shared';

type Suggestion = { id: string; number: number; title: string; description: string; status: string; created_at: string; updated_at: string;
  status_changed_at: string; author_id: string; suggestion_categories: { name: string } | null };
const COLS = 'id,number,title,description,status,created_at,updated_at,status_changed_at,author_id,suggestion_categories(name)';

function NewSuggestion() {
  const auth = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const franchises = auth.active.filter((m) => m.role_scope === 'franchise');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ franchise: franchises[0]?.franchise_id ?? '', category: '', title: '', description: '' });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const cats = useQuery({ queryKey: ['suggestion-categories'], queryFn: async () => (await supabase.from('suggestion_categories').select('id,name').eq('active', true).order('position')).data ?? [] });
  const m = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('submit_suggestion', { p_franchise: f.franchise, p_category: f.category, p_title: f.title, p_description: f.description });
      if (error) throw error;
      const id = data as string;
      // O anexo vai depois do registro (o caminho no Storage precisa da sugestão).
      if (file) {
        try { await attachSuggestionFile(id, file); } catch { return { id, attachFailed: true }; }
      }
      return { id, attachFailed: false };
    },
    onSuccess: async ({ id, attachFailed }) => {
      await qc.invalidateQueries({ queryKey: ['my-suggestions'] });
      setOpen(false);
      nav(`/portal/sugestoes/${id}`, { state: attachFailed ? { attachFailed } : undefined });
    },
  });
  const valid = f.franchise && f.category && f.title.trim().length >= 4 && f.description.trim().length >= 10;
  function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (file && !fileOk(file)) return setErr(SUGG_FILE_ERROR);
    if (valid) m.mutate();
  }
  if (franchises.length === 0) return null;
  return (
    <>
      <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden="true" />Nova sugestão</button>
      <Modal open={open} onOpenChange={setOpen} title="Nova sugestão" description="Sua sugestão é privada: só você e a equipe da franqueadora que faz a triagem a veem.">
        <form className="stack" onSubmit={submit} noValidate>
          {(err || m.error) && <Alert tone="danger">{err || friendlyError(m.error)}</Alert>}
          {franchises.length > 1 && <div className="field"><label htmlFor="s-fr">Franquia</label><select id="s-fr" className="select" value={f.franchise} onChange={(e) => setF({ ...f, franchise: e.target.value })}>{franchises.map((x) => <option key={x.franchise_id} value={x.franchise_id!}>{x.franchise_name}</option>)}</select></div>}
          <div className="field"><label htmlFor="s-cat">Categoria</label><select id="s-cat" className="select" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">Selecione…</option>
            {(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label htmlFor="s-tit">Título</label><input id="s-tit" className="input" maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /><span className="hint">Mínimo de 4 caracteres.</span></div>
          <div className="field"><label htmlFor="s-desc">Descrição</label><textarea id="s-desc" className="textarea" maxLength={8000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /><span className="hint">Conte o problema, a ideia e o resultado esperado (mínimo de 10 caracteres).</span></div>
          <div className="field"><span className="small" style={{ fontWeight: 600 }}>Anexo (opcional)</span>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}><Paperclip size={14} aria-hidden="true" />{file ? file.name : 'Escolher arquivo'}
              <input type="file" className="sr-only" accept={SUGG_ALLOWED.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
            <span className="hint">PDF, imagem, texto, Word, Excel ou PowerPoint, até 20 MB.</span></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={!valid || m.isPending}>{m.isPending ? 'Enviando…' : 'Enviar sugestão'}</button></div>
        </form>
      </Modal>
    </>
  );
}

export function SugestoesLista() {
  const uid = useAuth().session?.user.id;
  const q = useQuery({
    queryKey: ['my-suggestions', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('suggestions').select(COLS).eq('author_id', uid!).order('updated_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Suggestion[];
    },
  });
  return (
    <>
      <PageHead title="Sugestões" desc="Canal privado com a franqueadora para ideias e melhorias. Acompanhe o status e as respostas." actions={<NewSuggestion />} />
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhuma sugestão enviada" emptyText="Tem uma ideia para a rede? Envie uma sugestão: a franqueadora responde por aqui.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Minhas sugestões">
            <table>
              <caption className="sr-only">Minhas sugestões</caption>
              <thead><tr><th scope="col">Nº</th><th scope="col">Título</th><th scope="col">Status</th><th scope="col">Enviada</th><th scope="col">Atualizada</th></tr></thead>
              <tbody>{(q.data ?? []).map((s) => (
                <tr key={s.id}>
                  <td>#{s.number}</td>
                  <td><Link to={`/portal/sugestoes/${s.id}`} style={{ fontWeight: 600 }}>{s.title}</Link><div className="xs muted">{s.suggestion_categories?.name}</div></td>
                  <td><SuggestionStatus s={s.status} /></td>
                  <td className="small">{fmtDateTime(s.created_at)}</td>
                  <td className="small">{fmtDateTime(s.updated_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
    </>
  );
}

export function SugestaoDetalhe() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const attachFailed = (useLocation().state as { attachFailed?: boolean } | null)?.attachFailed;
  const q = useQuery({
    queryKey: ['suggestion', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('suggestions').select(COLS).eq('id', id).maybeSingle();
      if (error) throw error;
      return data as unknown as Suggestion | null;
    },
  });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (q.error) return <div className="card"><StateBox kind="error" title="Não foi possível carregar" text={friendlyError(q.error)} action={<button className="btn btn-secondary" onClick={() => q.refetch()}>Tentar de novo</button>} /></div>;
  if (!q.data) return <div className="card"><StateBox kind="forbidden" title="Sugestão indisponível" text="Esta sugestão não existe ou não pertence a você." action={<button className="btn btn-secondary" onClick={() => nav('/portal/sugestoes')}>Ver minhas sugestões</button>} /></div>;
  const s = q.data;
  return (
    <>
      <PageHead title={`#${s.number} · ${s.title}`} crumbs={[{ to: '/portal/sugestoes', label: 'Sugestões' }, { label: `#${s.number}` }]} />
      {attachFailed && <Alert tone="warning" title="A sugestão foi enviada, mas o anexo não.">Tente anexar de novo abaixo.</Alert>}
      <div className="layout-main-aside">
        <section className="card card-pad stack" aria-label="Sugestão e histórico">
          <div className="stack-sm">
            <h2 style={{ fontSize: 'var(--text-md)' }}><Lightbulb size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />Sua sugestão</h2>
            <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{s.description}</p>
          </div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <SuggestionThread id={s.id} authorId={s.author_id} />
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <SuggestionReply id={s.id} closed={isClosed(s.status)} />
        </section>
        <aside className="stack">
          <section className="card card-pad stack-sm">
            <SuggestionStatus s={s.status} />
            <p className="small">{s.suggestion_categories?.name}</p>
            <p className="xs muted">Enviada em {fmtDateTime(s.created_at)}</p>
            <p className="xs muted">Status atualizado em {fmtDateTime(s.status_changed_at)}</p>
          </section>
          <section className="card card-pad"><p className="xs muted">Privada: só você e a equipe da franqueadora que faz a triagem veem esta sugestão. Não há votação nem comentários de outros franqueados.</p></section>
        </aside>
      </div>
    </>
  );
}
