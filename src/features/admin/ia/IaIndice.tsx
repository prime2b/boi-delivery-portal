import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { fmtDateTime } from '../../../lib/format';
import { Alert, QueryState } from '../../../components/ui';
import { aiErrorText, indexSource } from '../../ia/api';
import { extractPages } from './pdfText';

export type KnowledgeRow = { source_type: string; source_id: string; title: string; detail: string; version_id: string | null; chunks: number; last_status: string | null; last_error: string | null; indexed_at: string | null };
const kind: Record<string, string> = { document: 'Documento', article: 'Artigo', lesson: 'Aula' };

export function useKnowledge() {
  return useQuery({
    queryKey: ['ai-knowledge'],
    queryFn: async () => { const { data, error } = await supabase.rpc('ai_knowledge_status'); if (error) throw error; return data as KnowledgeRow[]; },
  });
}

async function indexRow(r: KnowledgeRow) {
  if (r.source_type !== 'document') return indexSource({ source_type: r.source_type as 'article' | 'lesson', source_id: r.source_id });
  const { data: v, error } = await supabase.from('document_versions').select('id,storage_path,mime').eq('id', r.version_id!).single();
  if (error) throw error;
  const file = await supabase.storage.from('documents').download(v.storage_path);
  if (file.error) throw file.error;
  const pages = await extractPages(file.data, v.mime);
  return indexSource({ source_type: 'document', source_id: r.source_id, version_id: v.id, pages });
}

const key = (r: KnowledgeRow) => `${r.source_type}:${r.source_id}`;

export default function IaIndice() {
  const qc = useQueryClient();
  const q = useKnowledge();
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState<string | null>(null);
  const rows = q.data ?? [];
  const pending = rows.filter((r) => r.chunks === 0);

  const run = async (r: KnowledgeRow) => {
    setBusy((b) => ({ ...b, [key(r)]: r.source_type === 'document' ? 'Extraindo texto…' : 'Indexando…' }));
    setErrors((x) => { const n = { ...x }; delete n[key(r)]; return n; });
    try { await indexRow(r); }
    catch (e) { setErrors((x) => ({ ...x, [key(r)]: e instanceof Error && !('status' in e) ? e.message : aiErrorText(e) })); }
    finally { setBusy((x) => { const n = { ...x }; delete n[key(r)]; return n; }); }
  };
  const runPending = async () => {
    for (let i = 0; i < pending.length; i++) { setBulk(`Indexando ${i + 1} de ${pending.length}…`); await run(pending[i]!); }
    setBulk(null);
    await qc.invalidateQueries({ queryKey: ['ai-knowledge'] });
  };
  const one = async (r: KnowledgeRow) => { await run(r); await qc.invalidateQueries({ queryKey: ['ai-knowledge'] }); };

  const indexed = rows.filter((r) => r.chunks > 0).length;
  return (
    <div className="stack">
      <div className="grid grid-3">
        <div className="card kpi"><span className="xs muted">Fontes publicadas</span><strong>{rows.length}</strong></div>
        <div className="card kpi"><span className="xs muted">Indexadas</span><strong>{indexed}</strong></div>
        <div className="card kpi"><span className="xs muted">Pendentes</span><strong>{pending.length}</strong></div>
      </div>
      <div className="row-between">
        <p className="small muted" style={{ maxWidth: 680 }}>Documentos são lidos no seu navegador e enviados em texto, com a página de cada trecho. Ao publicar nova versão, arquivar ou editar, os trechos antigos saem do índice automaticamente e a fonte volta para pendente. PDFs digitalizados sem texto não podem ser indexados.</p>
        <button className="btn btn-primary" disabled={pending.length === 0 || !!bulk} onClick={() => void runPending()}><RefreshCw size={16} aria-hidden="true" />{bulk ?? `Indexar pendentes (${pending.length})`}</button>
      </div>
      <div className="sr-only" role="status" aria-live="polite">{bulk ?? ''}</div>
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={rows.length === 0} emptyTitle="Nenhuma fonte publicada" emptyText="Publique documentos, cursos com aulas em texto ou artigos para alimentar o Boi IA.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Fontes do índice">
            <table>
              <caption className="sr-only">Saúde do índice por fonte</caption>
              <thead><tr><th scope="col">Fonte</th><th scope="col">Tipo</th><th scope="col">Trechos</th><th scope="col">Última indexação</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>{rows.map((r) => {
                const k = key(r); const err = errors[k] ?? (r.last_status === 'failed' && r.chunks === 0 ? r.last_error : null);
                return (
                  <tr key={k}>
                    <td><span style={{ fontWeight: 600 }}>{r.title}</span>{r.source_type === 'document' && <span className="xs muted"> · {r.detail}</span>}
                      {err && <div className="xs" style={{ color: 'var(--danger)' }}>{err}</div>}</td>
                    <td>{kind[r.source_type] ?? r.source_type}</td>
                    <td>{r.chunks > 0 ? r.chunks : <span className="badge badge-warning">pendente</span>}</td>
                    <td>{r.indexed_at ? fmtDateTime(r.indexed_at) : '—'}</td>
                    <td><button className="btn btn-ghost btn-sm" disabled={!!busy[k] || !!bulk} onClick={() => void one(r)} aria-label={`${r.chunks > 0 ? 'Reindexar' : 'Indexar'} ${r.title}`}>
                      {busy[k] ?? (r.chunks > 0 ? 'Reindexar' : 'Indexar')}</button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      {Object.keys(errors).length > 0 && <Alert tone="warning">Algumas fontes não foram indexadas. Veja o motivo na linha correspondente.</Alert>}
    </div>
  );
}
