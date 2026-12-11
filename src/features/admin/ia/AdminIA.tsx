import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { fmtDateTime } from '../../../lib/format';
import { Alert, LoadingRows, PageHead, StateBox } from '../../../components/ui';
import IaArtigos from './IaArtigos';
import IaIndice from './IaIndice';
import IaUso from './IaUso';
import IaTestes from './IaTestes';

type Tab = 'config' | 'artigos' | 'indice' | 'uso' | 'testes';

export default function AdminIA() {
  const [tab, setTab] = useState<Tab>('config');
  return (
    <>
      <PageHead title="Boi IA" crumbs={[{ to: '/admin', label: 'Administração' }, { label: 'Boi IA' }]}
        desc="Assistente com RAG filtrado por permissão: base de conhecimento, índice, modelo, limites, custos e testes de qualidade." />
      <div className="tabs" role="tablist" aria-label="Seções do Boi IA">
        {([['config', 'Configuração'], ['artigos', 'Artigos'], ['indice', 'Índice'], ['uso', 'Uso e custos'], ['testes', 'Testes']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'config' && <Config />}
        {tab === 'artigos' && <IaArtigos />}
        {tab === 'indice' && <IaIndice />}
        {tab === 'uso' && <IaUso />}
        {tab === 'testes' && <IaTestes />}
      </div>
    </>
  );
}

type Settings = {
  enabled: boolean; chat_model: string; embedding_model: string; instructions: string | null; max_chunks: number; min_similarity: number;
  user_daily_messages: number; monthly_budget_usd: number; price_input_mtok: number; price_output_mtok: number; price_embedding_mtok: number;
  retention_days: number; updated_at: string;
};

function Config() {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const q = useQuery({
    queryKey: ['ai-settings'],
    queryFn: async () => { const { data, error } = await supabase.from('ai_settings').select('*').single(); if (error) throw error; return data as unknown as Settings; },
  });
  if (q.isPending) return <div className="card"><LoadingRows /></div>;
  if (q.error || !q.data) return <div className="card"><StateBox kind="error" title="Não foi possível carregar" text="Verifique se sua sessão tem verificação em duas etapas ativa." action={<button className="btn btn-secondary" onClick={() => q.refetch()}>Tentar novamente</button>} /></div>;
  return <ConfigForm key={q.data.updated_at} initial={q.data} saved={saved} onChange={() => setSaved(false)} onSaved={() => { setSaved(true); void qc.invalidateQueries({ queryKey: ['ai-settings'] }); }} />;
}

// Recriado (key) a cada versão salva; o aviso de sucesso fica no pai para sobreviver à recarga.
function ConfigForm({ initial, saved, onChange, onSaved }: { initial: Settings; saved: boolean; onChange: () => void; onSaved: () => void }) {
  const [s, setS] = useState({ ...initial, instructions: initial.instructions ?? '' });
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => { onChange(); setS((p) => ({ ...p, [k]: v })); };
  const noPrices = Number(s.price_input_mtok) <= 0 || Number(s.price_output_mtok) <= 0;
  const embeddingChanged = s.embedding_model.trim() !== initial.embedding_model;
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('ai_settings').update({
        enabled: s.enabled, chat_model: s.chat_model.trim(), embedding_model: s.embedding_model.trim(), instructions: s.instructions.trim() || null,
        max_chunks: Number(s.max_chunks), min_similarity: Number(s.min_similarity), user_daily_messages: Number(s.user_daily_messages),
        monthly_budget_usd: Number(s.monthly_budget_usd), price_input_mtok: Number(s.price_input_mtok), price_output_mtok: Number(s.price_output_mtok),
        price_embedding_mtok: Number(s.price_embedding_mtok), retention_days: Number(s.retention_days),
      }).eq('id', true);
      if (error) throw error;
    },
    onSuccess: onSaved,
  });
  const num = (k: keyof typeof s, label: string, props: { min: number; max?: number; step?: number }, hint?: string) => (
    <div className="field">
      <label htmlFor={`ia-${k}`}>{label}</label>
      <input id={`ia-${k}`} type="number" className="input" {...props} value={String(s[k])} onChange={(e) => set(k, e.target.value as never)} aria-describedby={hint ? `ia-${k}-h` : undefined} />
      {hint && <span id={`ia-${k}-h`} className="hint">{hint}</span>}
    </div>
  );
  return (
    <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); if (!(s.enabled && noPrices)) save.mutate(); }}>
      {save.error && <Alert tone="danger">{friendlyError(save.error)}</Alert>}
      {saved && <Alert tone="success">Configuração salva.</Alert>}
      <label className="toggle"><input type="checkbox" checked={s.enabled} onChange={(e) => set('enabled', e.target.checked)} />Boi IA ligado para a rede</label>
      {s.enabled && noPrices && <Alert tone="warning" title="Informe os preços do modelo antes de ligar.">Sem preço por token, o orçamento mensal não consegue limitar o gasto.</Alert>}
      <p className="hint" style={{ marginTop: -8 }}>A chave do provedor fica nos segredos das Edge Functions (OPENAI_API_KEY) e nunca aparece aqui. Última alteração: {fmtDateTime(initial.updated_at)}.</p>

      <h2 style={{ fontSize: 'var(--text-md)' }}>Modelo</h2>
      <div className="form-grid">
        <div className="field"><label htmlFor="ia-chat">Modelo de resposta</label><input id="ia-chat" className="input" maxLength={80} value={s.chat_model} onChange={(e) => set('chat_model', e.target.value)} aria-describedby="ia-chat-h" />
          <span id="ia-chat-h" className="hint">Identificador exato do provedor; confirme na documentação oficial.</span></div>
        <div className="field"><label htmlFor="ia-emb">Modelo de embeddings</label><input id="ia-emb" className="input" maxLength={80} value={s.embedding_model} onChange={(e) => set('embedding_model', e.target.value)} aria-describedby="ia-emb-h" />
          <span id="ia-emb-h" className="hint">Vetores de 1536 dimensões. Trocar exige reindexar toda a base.</span></div>
      </div>
      {embeddingChanged && <Alert tone="warning">Ao trocar o modelo de embeddings, reindexe todas as fontes na aba Índice. Até lá as buscas podem não encontrar trechos.</Alert>}
      <div className="field"><label htmlFor="ia-instr">Instruções adicionais (opcional)</label>
        <textarea id="ia-instr" className="textarea" maxLength={4000} value={s.instructions} onChange={(e) => set('instructions', e.target.value)} aria-describedby="ia-instr-h" />
        <span id="ia-instr-h" className="hint">Tom e orientações gerais. As regras de segurança (citar fontes, não inventar políticas, tratar documentos como dados) não podem ser substituídas.</span></div>

      <h2 style={{ fontSize: 'var(--text-md)' }}>Busca</h2>
      <div className="form-grid">
        {num('max_chunks', 'Trechos por resposta', { min: 1, max: 12 })}
        {num('min_similarity', 'Similaridade mínima (0 a 1)', { min: 0, max: 1, step: 0.01 }, 'Abaixo disso o trecho é ignorado e o Boi IA informa que não há fonte.')}
      </div>

      <h2 style={{ fontSize: 'var(--text-md)' }}>Limites e custos</h2>
      <div className="form-grid">
        {num('user_daily_messages', 'Perguntas por usuário por dia', { min: 1, max: 1000 })}
        {num('monthly_budget_usd', 'Orçamento mensal (US$)', { min: 0, step: 0.01 }, 'Ao atingir, novas perguntas são recusadas até o mês seguinte.')}
        {num('price_input_mtok', 'Preço de entrada (US$ por 1 milhão de tokens)', { min: 0, step: 0.0001 })}
        {num('price_output_mtok', 'Preço de saída (US$ por 1 milhão de tokens)', { min: 0, step: 0.0001 })}
        {num('price_embedding_mtok', 'Preço de embeddings (US$ por 1 milhão de tokens)', { min: 0, step: 0.0001 })}
        {num('retention_days', 'Retenção das conversas (dias)', { min: 7, max: 730 }, 'Conversas mais antigas são apagadas automaticamente todo dia.')}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" disabled={save.isPending || (s.enabled && noPrices)}>Salvar configuração</button>
      </div>
    </form>
  );
}
