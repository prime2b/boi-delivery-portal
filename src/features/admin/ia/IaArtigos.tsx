import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, Modal, QueryState, StatusBadge } from '../../../components/ui';
import AudienceEditor, { loadAudience, saveAudience, type AudienceValue } from '../../../components/AudienceEditor';
import { aiErrorText, indexSource } from '../../ia/api';

type Article = { id: string; title: string; body: string; status: string; updated_at: string };
type Draft = { id?: string; title: string; body: string; status: 'draft' | 'published' | 'archived'; audience: AudienceValue };

export default function IaArtigos() {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);
  const q = useQuery({
    queryKey: ['ai-articles'],
    queryFn: async () => { const { data, error } = await supabase.from('knowledge_articles').select('id,title,body,status,updated_at').order('updated_at', { ascending: false }); if (error) throw error; return data as Article[]; },
  });
  const open = async (a?: Article) => {
    setMsg(null);
    if (!a) { setEdit({ title: '', body: '', status: 'draft', audience: { kind: 'all', targets: [] } }); return; }
    const audience = await loadAudience('article', a.id).catch(() => ({ kind: 'all' as const, targets: [] }));
    setEdit({ id: a.id, title: a.title, body: a.body, status: a.status as Draft['status'], audience });
  };
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      let id = d.id;
      if (id) { const { error } = await supabase.from('knowledge_articles').update({ title: d.title.trim(), body: d.body.trim(), status: d.status }).eq('id', id); if (error) throw error; }
      else { const { data, error } = await supabase.from('knowledge_articles').insert({ title: d.title.trim(), body: d.body.trim(), status: d.status }).select('id').single(); if (error) throw error; id = data.id; }
      await saveAudience('article', id, d.audience);
      // Artigo publicado é reindexado na hora; a edição já removeu os trechos antigos do índice.
      if (d.status !== 'published') return { indexed: null as number | null, indexError: null as string | null };
      try { const r = await indexSource({ source_type: 'article', source_id: id }); return { indexed: r.chunks ?? 0, indexError: null }; }
      catch (e) { return { indexed: null, indexError: aiErrorText(e) }; }
    },
    onSuccess: (r) => {
      setEdit(null);
      setMsg(r.indexError ? { tone: 'warning', text: `Artigo salvo, mas a indexação falhou: ${r.indexError} Tente de novo na aba Índice.` }
        : { tone: 'success', text: r.indexed != null ? `Artigo publicado e indexado (${r.indexed} trechos).` : 'Artigo salvo. Rascunhos e arquivados não entram nas respostas.' });
      void qc.invalidateQueries({ queryKey: ['ai-articles'] });
      void qc.invalidateQueries({ queryKey: ['ai-knowledge'] });
    },
  });
  const valid = edit && edit.title.trim().length >= 3 && edit.body.trim().length >= 10 && (edit.audience.kind === 'all' || edit.audience.targets.length > 0);
  return (
    <div className="stack">
      <div className="row-between">
        <p className="small muted" style={{ maxWidth: 640 }}>Textos oficiais curtos (perguntas frequentes, orientações) usados pelo Boi IA além dos documentos e aulas. Só artigos publicados e dentro da audiência entram nas respostas.</p>
        <button className="btn btn-primary" onClick={() => void open()}><Plus size={16} aria-hidden="true" />Novo artigo</button>
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="card">
        <QueryState isPending={q.isPending} error={q.error} onRetry={() => q.refetch()} empty={(q.data ?? []).length === 0} emptyTitle="Nenhum artigo" emptyText="Crie artigos para complementar documentos e aulas.">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Artigos">
            <table>
              <caption className="sr-only">Artigos da base de conhecimento</caption>
              <thead><tr><th scope="col">Título</th><th scope="col">Status</th><th scope="col">Atualizado</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>{(q.data ?? []).map((a) => (
                <tr key={a.id}>
                  <td style={{ fontWeight: 600 }}>{a.title}</td><td><StatusBadge status={a.status} /></td><td>{fmtDateTime(a.updated_at)}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => void open(a)} aria-label={`Editar ${a.title}`}>Editar</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </QueryState>
      </div>
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? 'Editar artigo' : 'Novo artigo'} wide>
        {edit && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(edit); }}>
            {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
            <div className="field"><label htmlFor="art-t">Título</label><input id="art-t" className="input" maxLength={160} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div className="field"><label htmlFor="art-b">Texto</label><textarea id="art-b" className="textarea" style={{ minHeight: 200 }} maxLength={30000} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} aria-describedby="art-b-h" />
              <span id="art-b-h" className="hint">{edit.body.length.toLocaleString('pt-BR')} de 30.000 caracteres. Escreva apenas informação oficial e vigente.</span></div>
            <div className="field"><label htmlFor="art-s">Status</label>
              <select id="art-s" className="select" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as Draft['status'] })}>
                <option value="draft">Rascunho</option><option value="published">Publicado</option><option value="archived">Arquivado</option>
              </select></div>
            <AudienceEditor value={edit.audience} onChange={(audience) => setEdit({ ...edit, audience })} />
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEdit(null)}>Cancelar</button>
              <button className="btn btn-primary" disabled={!valid || save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
