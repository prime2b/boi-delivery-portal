import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';

export type Membership = {
  membership_id: string; franchise_id: string | null; franchise_name: string | null; region_id: string | null;
  role_key: string; role_name: string; role_scope: 'network' | 'franchise'; status: string; permissions: string[];
};
export type Aal = { currentLevel: string | null; nextLevel: string | null };

type AuthState = {
  session: Session | null;
  loading: boolean;
  memberships: Membership[];
  active: Membership[];
  isNetwork: boolean;
  hasFranchise: boolean;
  aal: Aal | null;
  profileName: string | null;
  can: (permission: string, franchiseId?: string | null) => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  recovery: boolean;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
      setReady(true);
      if (event === 'SIGNED_OUT') qc.clear();
    });
    return () => sub.subscription.unsubscribe();
  }, [qc]);

  const uid = session?.user.id;
  const ctxQuery = useQuery({
    queryKey: ['my-context', uid, session?.access_token.slice(-12)],
    enabled: !!uid,
    queryFn: async () => {
      // Ativa convites pendentes do próprio usuário (idempotente) antes de ler o contexto.
      await supabase.rpc('accept_invitations');
      const [{ data: ms, error }, { data: aal }, { data: prof }] = await Promise.all([
        supabase.rpc('my_context'),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.from('profiles').select('full_name').eq('id', uid!).maybeSingle(),
      ]);
      if (error) throw error;
      return { memberships: (ms ?? []) as Membership[], aal: aal as Aal | null, name: prof?.full_name ?? null };
    },
  });

  const memberships = useMemo(() => ctxQuery.data?.memberships ?? [], [ctxQuery.data]);
  const active = useMemo(() => memberships.filter((m) => m.status === 'active'), [memberships]);
  const aal = ctxQuery.data?.aal ?? null;
  const isNetwork = active.some((m) => m.role_scope === 'network');

  // Apenas para a interface (mostrar/ocultar). O banco decide de verdade.
  const can = useCallback((permission: string, franchiseId?: string | null) =>
    active.some((m) => m.permissions.includes(permission) && (
      (m.role_scope === 'network' && aal?.currentLevel === 'aal2') ||
      (m.role_scope === 'franchise' && (franchiseId === undefined || m.franchise_id === franchiseId))
    )), [active, aal]);

  const value: AuthState = {
    session,
    loading: !ready || (!!uid && ctxQuery.isPending),
    memberships, active, isNetwork,
    hasFranchise: active.some((m) => m.role_scope === 'franchise'),
    aal, profileName: ctxQuery.data?.name ?? null, can, recovery,
    refresh: async () => { await qc.invalidateQueries({ queryKey: ['my-context'] }); },
    signOut: async () => { await supabase.auth.signOut(); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fora do AuthProvider');
  return v;
}
