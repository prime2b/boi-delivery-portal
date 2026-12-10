import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

// URL assinada curta (5 min) para objeto privado; o Storage aplica RLS na assinatura.
export function useSignedUrl(bucket: string, path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed-url', bucket, path],
    enabled: !!path,
    staleTime: 4 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path!, 300);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}
