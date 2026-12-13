import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { ASSET_COLUMNS, signedUrls, type BkAsset, type BkCategory } from './shared';

// A RLS entrega só o que o perfil pode ver. Metadados ficam em cache por 5 min; arquivos originais nunca vêm na listagem.
export function useBkCategories() {
  return useQuery({
    queryKey: ['bk-categories'], staleTime: 5 * 60_000,
    queryFn: async () => { const { data, error } = await supabase.from('brand_kit_categories').select('*').eq('is_active', true).order('sort_order'); if (error) throw error; return data as BkCategory[]; },
  });
}

export function useBkAssets(opts: { admin?: boolean } = {}) {
  const uid = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['bk-assets', opts.admin ? 'admin' : 'portal', uid], staleTime: 5 * 60_000,
    queryFn: async () => {
      const rows: BkAsset[] = [];
      for (let from = 0; ; from += 1000) { // PostgREST limita a 1000 por página
        let q = supabase.from('brand_kit_assets').select(ASSET_COLUMNS).order('sort_order').order('title').range(from, from + 999);
        if (!opts.admin) q = q.neq('status', 'archived');
        const { data, error } = await q;
        if (error) throw error;
        rows.push(...(data as unknown as BkAsset[]));
        if (data.length < 1000) break;
      }
      return rows;
    },
  });
}

export function useThumbs(paths: (string | null | undefined)[]) {
  const key = paths.filter(Boolean).join('|');
  return useQuery({
    queryKey: ['bk-thumbs', key], enabled: !!key, staleTime: 50 * 60_000,
    queryFn: () => signedUrls(paths.filter(Boolean) as string[]),
    placeholderData: (prev) => prev,
  });
}

export function useSignedFile(path: string | null | undefined) {
  return useQuery({
    queryKey: ['bk-file', path], enabled: !!path, staleTime: 50 * 60_000,
    queryFn: async () => { const { data, error } = await supabase.storage.from('brand-kit').createSignedUrl(path!, 3600); if (error) throw error; return data.signedUrl; },
  });
}
