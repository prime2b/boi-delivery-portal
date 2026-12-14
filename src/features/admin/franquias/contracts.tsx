import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Loader2, Paperclip, Upload, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { friendlyError } from '../../../lib/errors';
import { downloadPrivate, fmtSize, uploadPrivate } from '../../../lib/storage';
import { fmtDate } from '../../../lib/format';
import { Alert } from '../../../components/ui';

export const CONTRACT_BUCKET = 'franchise-contracts';
export const CONTRACT_MAX = 50 * 1024 * 1024;
const MIMES: Record<string, string> = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
export const CONTRACT_ACCEPT = '.pdf,.docx,.png,.jpg,.jpeg,application/pdf';

/** Tipo aceito (pelo MIME informado ou, na falta dele, pela extensão) ou null. */
export function contractMime(f: File): string | null {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  const byExt = MIMES[ext];
  if (!byExt) return null;
  return !f.type || f.type === byExt || (byExt === MIMES.jpg && f.type === 'image/jpeg') ? byExt : null;
}
export function contractProblem(f: File): string | null {
  if (!contractMime(f)) return 'Use um arquivo PDF, Word (.docx) ou imagem (PNG/JPG).';
  if (f.size > CONTRACT_MAX) return `O arquivo tem ${fmtSize(f.size)}. O limite é 50 MB.`;
  if (f.size === 0) return 'O arquivo está vazio.';
  return null;
}

/** Envia o arquivo ao Storage privado e registra a nova versão do contrato. Devolve o número da versão. */
export async function attachContract(franchiseId: string, file: File): Promise<number> {
  const mime = contractMime(file);
  if (!mime || contractProblem(file)) throw new Error(contractProblem(file) ?? 'Arquivo não aceito.');
  const path = await uploadPrivate(CONTRACT_BUCKET, franchiseId, new File([file], file.name, { type: mime }));
  const { data, error } = await supabase.rpc('add_franchise_contract', { p_franchise: franchiseId, p_path: path, p_file_name: file.name, p_mime: mime, p_size: file.size });
  if (error) throw error;
  return data as number;
}

/** Campo de arquivo do assistente: escolhe o contrato; o envio acontece depois que a franquia for criada. */
export type ReadState = { s: 'idle' | 'reading' | 'done' | 'kept' | 'none' | 'error'; filled?: string[]; kept?: string[] };
export function ContractPicker({ file, onFile, read, onReplace }: { file: File | null; onFile: (f: File | null) => void; read?: ReadState; onReplace?: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="field" style={{ gridColumn: '1 / -1' }}>
      <label htmlFor="f-contrato-arquivo">Arquivo do contrato</label>
      <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <input ref={ref} id="f-contrato-arquivo" type="file" className="sr-only" accept={CONTRACT_ACCEPT} aria-describedby="f-contrato-arquivo-h"
          onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (!f) return; const p = contractProblem(f); setProblem(p); if (!p) onFile(f); }} />
        <button type="button" className="btn btn-secondary" onClick={() => ref.current?.click()}><Paperclip size={16} aria-hidden="true" />{file ? 'Trocar arquivo' : 'Anexar contrato'}</button>
        {file && (
          <span className="pill" data-testid="contract-chosen"><FileText size={13} aria-hidden="true" />{file.name} · {fmtSize(file.size)}
            <button type="button" className="btn btn-ghost btn-sm" aria-label="Remover o contrato anexado" onClick={() => { onFile(null); setProblem(null); }}><X size={13} aria-hidden="true" /></button></span>
        )}
      </div>
      <span id="f-contrato-arquivo-h" className="hint">PDF, Word (.docx) ou imagem, até 50 MB. Fica guardado em área privada, visível só para quem gerencia a rede. O envio acontece ao criar a franquia.</span>
      {problem && <span className="field-error" role="alert">{problem}</span>}
      {read?.s === 'reading' && <span className="hint" role="status"><Loader2 size={13} className="spin" aria-hidden="true" /> Lendo o contrato para preencher o cadastro…</span>}
      {read?.s === 'done' && <Alert tone="success" title="Li o contrato e preenchi o cadastro.">Preenchido: {read.filled?.join(', ')}.{read.kept?.length ? ` Mantive o que você já tinha digitado em: ${read.kept.join(', ')}.` : ''} Confira cada campo nas próximas etapas antes de criar a franquia: a leitura é automática e pode errar.</Alert>}
      {read?.s === 'kept' && <Alert tone="info" title="Li o contrato, mas os campos já estavam preenchidos.">Mantive o que está na tela ({read.kept?.join(', ')}). <button type="button" className="btn btn-secondary btn-sm" onClick={onReplace}>Usar os dados do contrato</button></Alert>}
      {read?.s === 'none' && <Alert tone="info" title="Não encontrei dados para preencher.">O texto do arquivo não trouxe os campos esperados (ou é uma imagem sem texto). Preencha o cadastro à mão; o contrato será guardado normalmente.</Alert>}
      {read?.s === 'error' && <Alert tone="warning" title="Não consegui ler o arquivo.">Preencha o cadastro à mão; o contrato será guardado normalmente.</Alert>}
    </div>
  );
}

type Row = { id: string; version: number; storage_path: string; file_name: string; size_bytes: number; created_at: string };

/** Seção "Contrato" da ficha: versões enviadas, download por URL assinada e envio de nova versão. */
export function ContractSection({ franchiseId, canEdit }: { franchiseId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ['franchise-contracts', franchiseId],
    queryFn: async () => {
      const { data, error } = await supabase.from('franchise_contracts').select('id,version,storage_path,file_name,size_bytes,created_at').eq('franchise_id', franchiseId).order('version', { ascending: false });
      if (error) throw error;
      return data as Row[];
    },
  });
  const send = useMutation({
    mutationFn: (f: File) => attachContract(franchiseId, f),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['franchise-contracts', franchiseId] }),
  });
  const get = useMutation({ mutationFn: (r: Row) => downloadPrivate(CONTRACT_BUCKET, r.storage_path, r.file_name) });
  const rows = list.data ?? [];
  return (
    <section className="card card-pad ff-card stack" aria-labelledby="ff-contrato">
      <div className="row-between">
        <h2 id="ff-contrato">Contrato</h2>
        {canEdit && (
          <>
            <input ref={ref} type="file" className="sr-only" aria-label="Escolher arquivo do contrato" accept={CONTRACT_ACCEPT} data-testid="contract-upload"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const p = contractProblem(f); setProblem(p); if (!p) send.mutate(f); }} />
            <button className="btn btn-ghost btn-sm" disabled={send.isPending} onClick={() => ref.current?.click()}><Upload size={13} aria-hidden="true" />{send.isPending ? 'Enviando…' : rows.length ? 'Enviar nova versão' : 'Enviar contrato'}</button>
          </>
        )}
      </div>
      {problem && <Alert tone="danger">{problem}</Alert>}
      {send.error && <Alert tone="danger">{friendlyError(send.error)}</Alert>}
      {get.error && <Alert tone="danger">{friendlyError(get.error)}</Alert>}
      {list.isPending ? <p className="small muted" role="status">Carregando…</p> : list.error ? <p className="small muted">Não foi possível carregar o contrato.</p> : rows.length === 0 ? (
        <p className="small muted">Nenhum contrato anexado{canEdit ? '. Envie o arquivo assinado (PDF, Word ou imagem).' : '.'}</p>
      ) : (
        <ul className="list-plain">{rows.map((r) => (
          <li key={r.id} className="row-between" style={{ padding: '8px 0' }}>
            <span><b className="small">{r.file_name}</b><div className="xs muted">Versão {r.version}{r.version === rows[0]!.version ? ' (atual)' : ''} · {fmtSize(r.size_bytes)} · {fmtDate(r.created_at)}</div></span>
            <button className="btn btn-secondary btn-sm" disabled={get.isPending} onClick={() => get.mutate(r)} aria-label={`Baixar ${r.file_name}, versão ${r.version}`}><Download size={13} aria-hidden="true" />Baixar</button>
          </li>
        ))}</ul>
      )}
      <p className="xs muted">Acesso restrito a quem gerencia a rede. O titular e a equipe da franquia não veem este arquivo.</p>
    </section>
  );
}
