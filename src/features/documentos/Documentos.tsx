import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileText } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fmtDate } from '../../lib/format';
import { fmtSize } from '../../lib/storage';
import { Alert, PageHead, QueryState } from '../../components/ui';
import Favorite, { useFavorites } from '../../components/Favorite';

type Row = {
  id: string; title: string; meeting_date: string | null; description: string | null; category_id: string | null; published_at: string | null;
  document_categories: { name: string } | null;
  version: { id: string; version: number; file_name: string; mime: string; size_bytes: number; valid_from: string; requires_read: boolean } | null;
};

export default function Documentos() {
  const uid = useAuth().session?.user.id;
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const favs = useFavorites('document');
  // RLS: somente documentos publicados da audiência do usuário, com a versão vigente.
  const docs = useQuery({
    queryKey: ['portal-documents', uid],
    queryFn: async () => {
      const { data, error } = await supabase.from('documents')
        .select('id,title,description,category_id,meeting_date,published_at,document_categories(name),version:document_versions!documents_current_version_fk(id,version,file_name,mime,size_bytes,valid_from,requires_read)')
        .eq('status', 'published').order('published_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Row[];
    },
  });
  const reads = useQuery({
    queryKey: ['my-document-reads', uid],
    queryFn: async () => { const { data, error } = await supabase.from('document_reads').select('document_version_id').eq('user_id', uid!); if (error) throw error; return new Set(data.map((r) => r.document_version_id)); },
  });
  const cats = useQuery({ queryKey: ['document-categories'], queryFn: async () => (await supabase.from('document_categories').select('id,name').order('position')).data ?? [] });

  const list = useMemo(() => (docs.data ?? []).filter((d) =>
    (!cat || d.category_id === cat) && (!onlyFav || favs.data?.has(d.id)) &&
    (!q || `${d.title} ${d.description ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [docs.data, cat, q, onlyFav, favs.data]);
  const pending = (docs.data ?? []).filter((d) => d.version?.requires_read && !reads.data?.has(d.version.id));

  return (
    <>
      <PageHead title="Documentos" desc="Biblioteca oficial: sempre a versão vigente, com confirmação de leitura e download seguro." />
      {pending.length > 0 && <div style={{ marginBottom: 16 }}><Alert tone="warning" title={`${pending.length} leitura(s) obrigatória(s) pendente(s).`}>Abra o documento e confirme a leitura da versão vigente.</Alert></div>}
      <div className="card">
        <div className="card-body stack">
          <div className="row">
            <div className="field grow" style={{ maxWidth: 420 }}><label htmlFor="doc-q" className="sr-only">Buscar documentos</label>
              <input id="doc-q" className="input" type="search" placeholder="Buscar por título ou descrição" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <button className="chip" aria-pressed={onlyFav} onClick={() => setOnlyFav((v) => !v)}>Somente favoritos</button>
          </div>
          <div className="chips" role="group" aria-label="Filtrar por categoria">
            <button className="chip" aria-pressed={!cat} onClick={() => setCat('')}>Todas</button>
            {(cats.data ?? []).map((c) => <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>)}
          </div>
        </div>
        <QueryState isPending={docs.isPending} error={docs.error} onRetry={() => docs.refetch()} empty={list.length === 0}
          emptyTitle="Nenhum documento encontrado" emptyText="Ajuste os filtros. Você vê apenas os documentos liberados para sua franquia.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Documentos">
            <table>
              <caption className="sr-only">Documentos disponíveis</caption>
              <thead><tr><th scope="col">Documento</th><th scope="col">Categoria</th><th scope="col">Versão vigente</th><th scope="col">Leitura</th><th scope="col"><span className="sr-only">Favorito</span></th></tr></thead>
              <tbody>{list.map((d) => {
                const read = d.version && reads.data?.has(d.version.id);
                return (
                  <tr key={d.id}>
                    <td><div className="row" style={{ flexWrap: 'nowrap' }}><FileText size={20} aria-hidden="true" style={{ color: 'var(--brand-primary)', flex: 'none' }} />
                      <div><Link to={`/portal/documentos/${d.id}`} style={{ fontWeight: 600 }}>{d.title}</Link>
                        {d.meeting_date && <div className="xs"><span className="badge badge-accent">Reunião de {fmtDate(d.meeting_date)}</span></div>}
                        {d.version && <div className="xs muted">{d.version.file_name} · {fmtSize(d.version.size_bytes)}</div>}</div></div></td>
                    <td>{d.document_categories?.name ?? '—'}</td>
                    <td>{d.version ? <><span className="badge">v{d.version.version}</span> <span className="xs muted">desde {fmtDate(d.version.valid_from)}</span></> : '—'}</td>
                    <td>{d.version?.requires_read ? (read ? <span className="badge badge-success"><CheckCircle2 size={12} aria-hidden="true" />Confirmada</span> : <span className="badge badge-warning">Obrigatória</span>) : <span className="xs muted">Opcional</span>}</td>
                    <td><Favorite type="document" id={d.id} label={d.title} /></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <p className="xs muted" style={{ marginTop: 12 }}>Downloads usam link temporário de 60 segundos. A confirmação de leitura é por versão e não equivale a assinatura digital.</p>
    </>
  );
}
