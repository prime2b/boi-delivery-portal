import { supabase } from '../../lib/supabase';

export type FeedVersion = { id: string; title: string; body: string; post_type: string; cta_route: string | null; cta_label: string | null; must_read: boolean };
export type FeedItem = { id: string; pinned: boolean; published_at: string; version: FeedVersion };
export const POST_TYPES: Record<string, string> = { comunicado: 'Comunicado', campanha: 'Campanha', treinamento: 'Treinamento', sazonal: 'Sazonal', boas_praticas: 'Boas práticas' };

// Feed publicado (RLS limita à audiência; filtros extras evitam rascunhos para quem também administra).
export async function fetchFeed(limit = 20) {
  const { data, error } = await supabase.from('feed_posts')
    .select('id,pinned,published_at,version:feed_post_versions!feed_posts_published_fk(id,title,body,post_type,cta_route,cta_label,must_read)')
    .not('published_version_id', 'is', null).not('published_at', 'is', null).neq('status', 'archived')
    .order('pinned', { ascending: false }).order('published_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data as unknown as FeedItem[]).filter((d) => d.version);
}

export async function fetchMyFeedReads(userId: string) {
  const { data, error } = await supabase.from('feed_reads').select('post_version_id').eq('user_id', userId);
  if (error) throw error;
  return new Set(data.map((r) => r.post_version_id));
}
