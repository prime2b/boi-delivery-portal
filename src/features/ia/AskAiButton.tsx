import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bot } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';

// Abre o Boi IA já no contexto do documento ou curso. Só aparece com o assistente ligado.
export default function AskAiButton({ type, id, small }: { type: 'document' | 'course'; id: string; small?: boolean }) {
  const uid = useAuth().session?.user.id;
  const st = useQuery({
    queryKey: ['ai-status', uid],
    staleTime: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc('ai_status'); if (error) throw error; return data[0] ?? null; },
  });
  if (!st.data?.enabled) return null;
  return (
    <Link to={`/portal/ia?escopo=${type}:${id}`} className={`btn btn-secondary${small ? ' btn-sm' : ''}`}>
      <Bot size={16} aria-hidden="true" />Perguntar ao Boi IA
    </Link>
  );
}
