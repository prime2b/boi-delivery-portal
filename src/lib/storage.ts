import { supabase } from './supabase';

// Nome de arquivo seguro para o caminho no Storage (sem acentos, espaços ou "..").
export function safeFileName(name: string) {
  const base = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/\.{2,}/g, '.').replace(/^-+|-+$/g, '');
  return (base || 'arquivo').slice(0, 120);
}

// Envia para {prefixo}/{uuid}/{arquivo} e devolve o caminho. O Storage aplica RLS e limites do bucket.
export async function uploadPrivate(bucket: string, prefix: string, file: File) {
  const path = `${prefix}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (error) throw error;
  return path;
}

// Download por URL assinada de curta duração (60 s). Nunca expõe URL pública.
// `track` registra o download para os relatórios (só aceita conteúdo que o próprio usuário vê); falha no registro
// não impede o download.
export async function downloadPrivate(bucket: string, path: string, fileName?: string, track?: { type: 'document_version' | 'campaign_asset' | 'gallery_item'; id: string }) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60, fileName ? { download: fileName } : undefined);
  if (error) throw error;
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  if (track) await supabase.from('download_events').insert({ content_type: track.type, content_id: track.id }).then(() => undefined, () => undefined);
}

export const fmtSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
