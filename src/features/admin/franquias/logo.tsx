import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { fmtSize, uploadPrivate } from '../../../lib/storage';
import { Mono } from './parts';

export const LOGO_BUCKET = 'franchise-logos';
export const LOGO_MAX = 5 * 1024 * 1024;
const LOGO_MIMES = ['image/png', 'image/jpeg', 'image/webp'];

export function logoProblem(f: File): string | null {
  if (!LOGO_MIMES.includes(f.type)) return 'Use uma imagem PNG, JPG ou WebP.';
  if (f.size > LOGO_MAX) return `A imagem tem ${fmtSize(f.size)}. O limite é 5 MB.`;
  return null;
}

/** Envia a imagem ao Storage privado e grava o caminho na franquia. */
export async function uploadLogo(franchiseId: string, file: File): Promise<string> {
  const problem = logoProblem(file); if (problem) throw new Error(problem);
  const path = await uploadPrivate(LOGO_BUCKET, franchiseId, file);
  const { error } = await supabase.from('franchises').update({ logo_path: path }).eq('id', franchiseId);
  if (error) throw error;
  return path;
}

/** URL assinada (1 h) da imagem da franquia; sem imagem, devolve null e a tela usa o monograma. */
export function useLogoUrl(path: string | null | undefined) {
  const q = useQuery({
    queryKey: ['franchise-logo', path], enabled: !!path, staleTime: 50 * 60_000,
    queryFn: async () => { const { data, error } = await supabase.storage.from(LOGO_BUCKET).createSignedUrl(path!, 3600); if (error) throw error; return data.signedUrl; },
  });
  return path ? q.data ?? null : null;
}

/** Monograma ou imagem da franquia (carrega a URL assinada sozinho). */
export function FranchiseAvatar({ name, logoPath, size, verified }: { name: string; logoPath?: string | null; size?: 'sm' | 'lg'; verified?: boolean }) {
  return <Mono name={name} size={size} src={useLogoUrl(logoPath)} verified={verified} />;
}

/** Prévia local de um arquivo escolhido (libera a URL ao trocar). */
export function useObjectUrl(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

/** Campo do assistente: escolhe a imagem (o envio acontece depois que a franquia for criada). */
export function LogoPicker({ file, onFile, name }: { file: File | null; onFile: (f: File | null) => void; name: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const url = useObjectUrl(file);
  return (
    <div className="field" style={{ gridColumn: '1 / -1' }}>
      <label htmlFor="f-logo">Imagem da franquia</label>
      <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Mono name={name || '?'} size="sm" src={url} />
        <input ref={ref} id="f-logo" type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" aria-describedby="f-logo-h"
          onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (!f) return; const p = logoProblem(f); setProblem(p); if (!p) onFile(f); }} />
        <button type="button" className="btn btn-secondary" onClick={() => ref.current?.click()}><ImagePlus size={16} aria-hidden="true" />{file ? 'Trocar imagem' : 'Enviar imagem'}</button>
        {file && <span className="pill" data-testid="logo-chosen">{file.name} · {fmtSize(file.size)}<button type="button" className="btn btn-ghost btn-sm" aria-label="Remover a imagem escolhida" onClick={() => { onFile(null); setProblem(null); }}><X size={13} aria-hidden="true" /></button></span>}
      </div>
      <span id="f-logo-h" className="hint">Logotipo ou foto da unidade (PNG, JPG ou WebP, até 5 MB). Opcional: sem imagem, aparece o monograma com as iniciais.</span>
      {problem && <span className="field-error" role="alert">{problem}</span>}
    </div>
  );
}
