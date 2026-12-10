import { functionsUrl, supabase } from '../../lib/supabase';

export type Member = {
  membership_id: string; user_id: string; full_name: string | null; email: string; franchise_id: string | null; franchise_name: string | null;
  role_key: string; role_name: string; role_scope: string; status: string; created_at: string; activated_at: string | null;
  invitation_status: string | null; invitation_expires_at: string | null; can_manage: boolean;
};

export async function listMembers(franchiseId?: string | null) {
  const { data, error } = await supabase.rpc('list_members', franchiseId ? { p_franchise: franchiseId } : {});
  if (error) throw error;
  return (data ?? []) as Member[];
}

export async function inviteMember(body: { email: string; franchise_id: string | null; role_key: string; full_name?: string }) {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/invite-member`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, 'x-correlation-id': crypto.randomUUID() },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string; email_sent?: boolean; existing_user?: boolean; correlation_id?: string };
  if (!res.ok) throw Object.assign(new Error(json.error ?? 'Falha ao convidar'), { status: res.status, correlationId: json.correlation_id });
  return json;
}

export async function setMembershipStatus(id: string, status: 'active' | 'suspended' | 'revoked') {
  const { error } = await supabase.rpc('set_membership_status', { p_membership: id, p_status: status });
  if (error) throw error;
}
