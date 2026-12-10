// Convida um membro para a rede ou para uma franquia (PRD §3, contrato `inviteMember`).
// Sem dependências externas: usa as APIs REST do Auth (GoTrue) e do PostgREST via fetch.
// Segurança: o token do solicitante é validado no Auth; a permissão é checada no banco (can_manage_role)
// e revalidada dentro da RPC create_invitation, executada com o JWT do solicitante (autoria e auditoria).
// O service role só cria/localiza o usuário no Auth e envia o e-mail de convite; nunca sai do servidor.
import { corsHeaders, env, json } from '../_shared/http.ts';

const ROLES = ['superadmin', 'gestor', 'marketing', 'treinamento', 'atendimento', 'titular', 'equipe'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

type Body = { email: string; franchise_id: string | null; role_key: string; full_name?: string };

function parse(raw: unknown): Body | string {
  if (!raw || typeof raw !== 'object') return 'Corpo inválido';
  const b = raw as Record<string, unknown>;
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 254) return 'E-mail inválido';
  const franchise_id = b.franchise_id === null || b.franchise_id === undefined ? null : String(b.franchise_id);
  if (franchise_id !== null && !UUID.test(franchise_id)) return 'Franquia inválida';
  const role_key = String(b.role_key ?? '');
  if (!ROLES.includes(role_key)) return 'Papel inválido';
  const full_name = typeof b.full_name === 'string' && b.full_name.trim() ? b.full_name.trim().slice(0, 120) : undefined;
  return { email, franchise_id, role_key, full_name };
}

Deno.serve(async (req) => {
  const correlationId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método não permitido' }, correlationId);

  try {
    const url = env('SUPABASE_URL');
    const anonKey = env('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY');
    const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');
    const site = Deno.env.get('APP_SITE_URL') ?? 'http://127.0.0.1:5173';

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json(req, 401, { error: 'Não autenticado' }, correlationId);

    const asUser = { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'x-correlation-id': correlationId };
    const asService = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
    const rpc = (headers: Record<string, string>, fn: string, args: unknown) =>
      fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) });

    // 1) Sessão válida (fonte autoritativa: Auth)
    const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
    if (!who.ok) return json(req, 401, { error: 'Sessão inválida' }, correlationId);

    // 2) Entrada
    const body = parse(await req.json().catch(() => null));
    if (typeof body === 'string') return json(req, 400, { error: body }, correlationId);

    // 3) Permissão (antes de tocar no Auth)
    const perm = await rpc(asUser, 'can_manage_role', { p_franchise: body.franchise_id, p_role_key: body.role_key });
    if (!perm.ok) throw new Error(`can_manage_role ${perm.status}`);
    if ((await perm.json()) !== true) return json(req, 403, { error: 'Sem permissão para convidar este papel nesta franquia' }, correlationId);

    // 4) Usuário no Auth: existente ou novo convite por e-mail
    const found = await rpc(asService, 'find_user_id_by_email', { p_email: body.email });
    if (!found.ok) throw new Error(`find_user_id_by_email ${found.status}`);
    let userId = (await found.json()) as string | null;
    let emailSent = false;
    if (!userId) {
      const inv = await fetch(`${url}/auth/v1/invite?redirect_to=${encodeURIComponent(`${site}/convite`)}`, {
        method: 'POST', headers: asService,
        body: JSON.stringify({ email: body.email, data: body.full_name ? { full_name: body.full_name } : {} }), // metadados só para exibição
      });
      if (!inv.ok) throw new Error(`auth invite ${inv.status}: ${(await inv.text()).slice(0, 200)}`);
      userId = ((await inv.json()) as { id: string }).id;
      emailSent = true;
    }

    // 5) Vínculo pendente + convite, com o JWT do solicitante (revalida permissão e audita autoria)
    const created = await rpc(asUser, 'create_invitation', { p_email: body.email, p_franchise: body.franchise_id, p_role_key: body.role_key, p_user: userId });
    if (!created.ok) {
      const err = (await created.json().catch(() => ({}))) as { code?: string; message?: string };
      const status = err.code === '42501' ? 403 : err.code === '23505' ? 409 : 400;
      return json(req, status, { error: err.message ?? 'Não foi possível criar o convite' }, correlationId);
    }
    return json(req, 201, { invitation_id: await created.json(), email_sent: emailSent, existing_user: !emailSent }, correlationId);
  } catch (e) {
    console.error(JSON.stringify({ fn: 'invite-member', correlationId, error: e instanceof Error ? e.message : String(e) }));
    return json(req, 500, { error: 'Não foi possível concluir o convite. Tente novamente.' }, correlationId);
  }
});
