// Testes de API contra o Supabase LOCAL (PRD §11): acesso cruzado, convite real por e-mail,
// colaborador sem permissão, revogação imediata, MFA obrigatório, banners e Storage segmentados.
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addMembership, admin, anonClient, createUser, elevateToAal2, invoke, inviteLink, must, PASSWORD, run, sessionFromLink, signIn } from './helpers';

let fa: string, fb: string;
let titularA: SupabaseClient, titularB: SupabaseClient, superAal1: SupabaseClient, superAal2: SupabaseClient;
let titularAId: string;
const collabEmail = `colab.${run}@teste.local`;
let collab: SupabaseClient;
let collabMembership: string;
let bannerA: string;

beforeAll(async () => {
  const region = (await must(admin.from('regions').insert({ name: `Região API ${run}` }).select('id').single())).id;
  fa = (await must(admin.from('franchises').insert({ name: `API A ${run}`, region_id: region }).select('id').single())).id;
  fb = (await must(admin.from('franchises').insert({ name: `API B ${run}` }).select('id').single())).id;
  const [ta, tb, sa] = await Promise.all([createUser('titular-a'), createUser('titular-b'), createUser('super')]);
  titularAId = ta.id;
  await addMembership(ta.id, fa, 'titular');
  await addMembership(tb.id, fb, 'titular');
  await addMembership(sa.id, null, 'superadmin');
  [titularA, titularB, superAal1, superAal2] = await Promise.all([signIn(ta.email), signIn(tb.email), signIn(sa.email), signIn(sa.email)]);
  await elevateToAal2(superAal2);
});

describe('cadastro e autenticação', () => {
  it('cadastro público está desabilitado', async () => {
    const { error } = await anonClient().auth.signUp({ email: `intruso.${run}@teste.local`, password: PASSWORD });
    expect(error).not.toBeNull();
  });
  it('anônimo não lê dados', async () => {
    const { data, error } = await anonClient().from('franchises').select('id');
    expect(error ?? (data ?? []).length === 0).toBeTruthy();
  });
});

describe('isolamento entre franquias (API REST)', () => {
  it('titular A vê apenas a franquia A', async () => {
    const rows = await must(titularA.from('franchises').select('id'));
    expect(rows.map((r: { id: string }) => r.id)).toEqual([fa]);
  });
  it('titular A não lê nem altera a franquia B por id', async () => {
    expect(await must(titularA.from('franchises').select('id').eq('id', fb))).toHaveLength(0);
    expect(await must(titularA.from('franchises').update({ name: 'hack' }).eq('id', fb).select('id'))).toHaveLength(0);
  });
  it('titular A não cria vínculo diretamente nem usa RPC exclusiva do servidor', async () => {
    const ins = await titularA.from('memberships').insert({ user_id: titularAId, franchise_id: fb, role_id: (await must(admin.from('roles').select('id').eq('key', 'titular').single())).id });
    expect(ins.error).not.toBeNull();
    const rpc = await titularA.rpc('find_user_id_by_email', { p_email: 'x@y.z' });
    expect(rpc.error).not.toBeNull();
  });
});

describe('convite real (Edge Function + e-mail + aceite)', () => {
  it('sem token é recusado', async () => {
    expect((await invoke(null, 'invite-member', { email: 'a@b.c', franchise_id: fa, role_key: 'equipe' })).status).toBe(401);
  });
  it('titular A não convida titular (anti-elevação) nem convida na franquia B', async () => {
    expect((await invoke(titularA, 'invite-member', { email: `x1.${run}@teste.local`, franchise_id: fa, role_key: 'titular' })).status).toBe(403);
    expect((await invoke(titularA, 'invite-member', { email: `x2.${run}@teste.local`, franchise_id: fb, role_key: 'equipe' })).status).toBe(403);
    expect((await invoke(titularA, 'invite-member', { email: `x3.${run}@teste.local`, franchise_id: null, role_key: 'gestor' })).status).toBe(403);
  });
  it('titular A convida colaborador; e-mail chega; aceite ativa o vínculo', async () => {
    const r = await invoke(titularA, 'invite-member', { email: collabEmail, franchise_id: fa, role_key: 'equipe', full_name: 'Colaborador API' });
    expect(r.status).toBe(201);
    expect(r.body.email_sent).toBe(true);
    const link = await inviteLink(collabEmail);
    const { client, redirect } = await sessionFromLink(link);
    expect(redirect).toMatch(/\/convite$/);
    collab = client;
    // Antes do aceite: vínculo pendente não dá acesso
    expect(await must(collab.from('franchises').select('id'))).toHaveLength(0);
    await must(collab.auth.updateUser({ password: PASSWORD }));
    expect(await must(collab.rpc('accept_invitations'))).toBe(1);
    const ctx = await must(collab.rpc('my_context')) as { franchise_id: string; role_key: string; status: string; membership_id: string }[];
    expect(ctx).toHaveLength(1);
    expect(ctx[0]).toMatchObject({ franchise_id: fa, role_key: 'equipe', status: 'active' });
    collabMembership = ctx[0]!.membership_id;
    expect((await must<{ id: string }[]>(collab.from('franchises').select('id'))).map((x) => x.id)).toEqual([fa]);
    const notes = await must<{ event_key: string }[]>(collab.from('notifications').select('event_key'));
    expect(notes.some((n) => n.event_key.startsWith('welcome:'))).toBe(true);
  });
  it('convite repetido para o mesmo vínculo é recusado (409)', async () => {
    expect((await invoke(titularA, 'invite-member', { email: collabEmail, franchise_id: fa, role_key: 'equipe' })).status).toBe(409);
  });
  it('colaborador não convida ninguém', async () => {
    expect((await invoke(collab, 'invite-member', { email: `x4.${run}@teste.local`, franchise_id: fa, role_key: 'equipe' })).status).toBe(403);
  });
});

describe('MFA obrigatório para a franqueadora', () => {
  it('superadmin sem MFA (aal1) não vê franquias nem cria', async () => {
    expect(await must(superAal1.from('franchises').select('id').in('id', [fa, fb]))).toHaveLength(0);
    expect((await superAal1.from('franchises').insert({ name: `sem mfa ${run}` })).error).not.toBeNull();
  });
  it('superadmin com MFA (aal2) vê todas e cria', async () => {
    expect(await must(superAal2.from('franchises').select('id').in('id', [fa, fb]))).toHaveLength(2);
    expect((await superAal2.from('franchises').insert({ name: `com mfa ${run}` })).error).toBeNull();
  });
});

describe('banners segmentados e Storage privado', () => {
  it('banner da franquia A aparece só para a franquia A (também por id e no Storage)', async () => {
    const me = (await superAal2.auth.getUser()).data.user!.id;
    bannerA = (await must(superAal2.from('banners').insert({ title: `Só A ${run}`, status: 'published', created_by: me }).select('id').single())).id;
    const path = `${bannerA}/teste.png`;
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (ch) => ch.charCodeAt(0));
    await must(superAal2.storage.from('banners').upload(path, png, { contentType: 'image/png' }));
    await must(superAal2.from('banners').update({ image_path: path }).eq('id', bannerA));
    await must(superAal2.from('content_audiences').insert({ content_type: 'banner', content_id: bannerA, kind: 'franchise', target_id: fa }));

    expect(await must(titularA.from('banners').select('id').eq('id', bannerA))).toHaveLength(1);
    expect(await must(titularB.from('banners').select('id').eq('id', bannerA))).toHaveLength(0);
    expect((await titularA.storage.from('banners').createSignedUrl(path, 60)).error).toBeNull();
    expect((await titularB.storage.from('banners').createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await titularA.storage.from('banners').upload(`${bannerA}/hack.png`, png, { contentType: 'image/png' })).error).not.toBeNull();
  });
  it('arquivar o banner remove da home imediatamente', async () => {
    await must(superAal2.from('banners').update({ status: 'archived' }).eq('id', bannerA));
    expect(await must(titularA.from('banners').select('id').eq('id', bannerA))).toHaveLength(0);
  });
});

describe('revogação e auditoria', () => {
  it('revogação pelo titular encerra o acesso do colaborador na sessão já aberta', async () => {
    await must(titularA.rpc('set_membership_status', { p_membership: collabMembership, p_status: 'revoked' }));
    expect(await must(collab.from('franchises').select('id'))).toHaveLength(0);
    expect(await must(collab.from('banners').select('id'))).toHaveLength(0);
  });
  it('titular não lê auditoria; superadmin vê o convite com autoria do titular', async () => {
    expect(await must(titularA.from('audit_logs').select('id'))).toHaveLength(0);
    const logs = await must(superAal2.from('audit_logs').select('actor_id,action,entity').eq('entity', 'invitations').eq('actor_id', titularAId));
    expect(logs.length).toBeGreaterThan(0);
  });
});
