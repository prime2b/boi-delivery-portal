import { supabase, supabasePublishableKey, supabaseUrl } from './supabase';

// Nome de arquivo seguro para o caminho no Storage (sem acentos, espaços ou "..").
export function safeFileName(name: string) {
  const base = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/\.{2,}/g, '.').replace(/^-+|-+$/g, '');
  return (base || 'arquivo').slice(0, 120);
}

// Envia para {prefixo}/{uuid}/{arquivo} e devolve o caminho. O Storage aplica RLS e limites do bucket.
// Com `onProgress`, o envio usa XHR para informar os bytes enviados (fetch não expõe progresso de upload).
export async function uploadPrivate(bucket: string, prefix: string, file: File, onProgress?: (sent: number, total: number) => void) {
  const path = `${prefix}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  if (!onProgress) {
    const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
    if (error) throw error;
    return path;
  }
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error('Sessão expirada. Entre de novo para enviar arquivos.');
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${supabaseUrl}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', supabasePublishableKey);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded, e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress(file.size, file.size); resolve(); return; }
      let msg = `Falha no envio de “${file.name}” (${xhr.status}).`;
      try { const j = JSON.parse(xhr.responseText) as { message?: string }; if (j.message) msg = `“${file.name}”: ${j.message}`; } catch { /* mantém a mensagem padrão */ }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error(`Sem conexão ao enviar “${file.name}”. Tente de novo.`));
    xhr.send(file);
  });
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
