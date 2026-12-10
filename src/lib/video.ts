// Adaptador de provedor de vídeo (ADR-0007). Provedor atual: Storage privado do Supabase com URL assinada.
// Mux / Cloudflare Stream entram implementando o mesmo contrato, sem mudar as telas.
import { supabase } from './supabase';

export type Playback = { src: string; captions: string | null };
export type VideoLesson = { video_provider: string; video_path: string | null; captions_path: string | null };

const providers: Record<string, (l: VideoLesson) => Promise<Playback | null>> = {
  async storage(l) {
    if (!l.video_path) return null;
    const ttl = 2 * 60 * 60; // 2 h: suficiente para assistir sem expor link permanente
    const [v, c] = await Promise.all([
      supabase.storage.from('lesson-media').createSignedUrl(l.video_path, ttl),
      l.captions_path ? supabase.storage.from('lesson-media').createSignedUrl(l.captions_path, ttl) : Promise.resolve({ data: null, error: null }),
    ]);
    if (v.error) throw v.error;
    return { src: v.data.signedUrl, captions: c.data?.signedUrl ?? null };
  },
  async mux() { throw new Error('Provedor de vídeo Mux não configurado (ADR-0007).'); },
  async cloudflare() { throw new Error('Provedor de vídeo Cloudflare Stream não configurado (ADR-0007).'); },
};

export function getPlayback(l: VideoLesson) {
  const p = providers[l.video_provider];
  if (!p) throw new Error('Provedor de vídeo desconhecido.');
  return p(l);
}
