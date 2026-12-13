import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);

// Somente chave pública no navegador. Autorização real: RLS + funções no banco.
export const supabase = createClient<Database>(url ?? 'http://invalid.local', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});

export const functionsUrl = `${url ?? ''}/functions/v1`;

// Usados só pelo envio de arquivos com progresso (XHR); a chave é a publicável, nunca a de serviço.
export const supabaseUrl = url ?? '';
export const supabasePublishableKey = key ?? '';
