import { Star } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type T = 'document' | 'campaign' | 'gallery_item';
export function useFavorites(type: T) {
  const uid = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['favorites', type, uid],
    queryFn: async () => { const { data, error } = await supabase.from('favorites').select('content_id').eq('content_type', type); if (error) throw error; return new Set(data.map((d) => d.content_id)); },
  });
}

export default function Favorite({ type, id, label }: { type: T; id: string; label: string }) {
  const qc = useQueryClient();
  const favs = useFavorites(type);
  const on = favs.data?.has(id) ?? false;
  const m = useMutation({
    mutationFn: async () => {
      const r = on ? await supabase.from('favorites').delete().eq('content_type', type).eq('content_id', id) : await supabase.from('favorites').insert({ content_type: type, content_id: id });
      if (r.error) throw r.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['favorites', type] }),
  });
  return (
    <button className="icon-btn" aria-pressed={on} aria-label={on ? `Remover ${label} dos favoritos` : `Favoritar ${label}`} disabled={m.isPending} onClick={() => m.mutate()}>
      <Star size={18} aria-hidden="true" fill={on ? 'var(--brand-accent)' : 'none'} />
    </button>
  );
}
