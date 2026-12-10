// P2 · Testes de API contra o Supabase LOCAL: documentos (Storage e versão vigente), campanhas por região,
// Boi Conecta (franqueado não publica; rascunho não vaza) e chamados (nota interna invisível via REST).
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addMembership, admin, createUser, elevateToAal2, must, run, signIn } from './helpers';

let fa: string, fb: string, r1: string;
let superC: SupabaseClient, titularA: SupabaseClient, titularB: SupabaseClient, atendente: SupabaseClient;
let titularAId: string;
let docId: string, docPath: string, campaignId: string, postId: string, ticketId: string;

const pdf = new TextEncoder().encode('%PDF-1.4\n% teste\n');
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

beforeAll(async () => {
  r1 = (await must(admin.from('regions').insert({ name: `P2 API R1 ${run}` }).select('id').single())).id;
  const r2 = (await must(admin.from('regions').insert({ name: `P2 API R2 ${run}` }).select('id').single())).id;
  fa = (await must(admin.from('franchises').insert({ name: `P2 API A ${run}`, region_id: r1 }).select('id').single())).id;
  fb = (await must(admin.from('franchises').insert({ name: `P2 API B ${run}`, region_id: r2 }).select('id').single())).id;
  const [sa, ta, tb, at] = await Promise.all([createUser('p2-super'), createUser('p2-titular-a'), createUser('p2-titular-b'), createUser('p2-atendente')]);
  titularAId = ta.id;
  await addMembership(sa.id, null, 'superadmin');
  await addMembership(ta.id, fa, 'titular');
  await addMembership(tb.id, fb, 'titular');
  await addMembership(at.id, null, 'atendimento');
  const dep = (await must(admin.from('departments').select('id').eq('name', 'Suporte à rede').single())).id;
  await must(admin.from('staff_departments').insert({ user_id: at.id, department_id: dep }));
  [superC, titularA, titularB, atendente] = await Promise.all([signIn(sa.email), signIn(ta.email), signIn(tb.email), signIn(at.email)]);
  await elevateToAal2(superC);
  await elevateToAal2(atendente);
});

describe('documentos', () => {
  it('superadmin envia arquivo, registra versão, define audiência (franquia A) e publica', async () => {
    docId = (await must(superC.from('documents').insert({ title: `Guia ${run}` }).select('id').single())).id;
    docPath = `${docId}/${crypto.randomUUID()}/guia.pdf`;
    await must(superC.storage.from('documents').upload(docPath, pdf, { contentType: 'application/pdf' }));
    const ver = await must(superC.rpc('add_document_version', { p_document: docId, p_path: docPath, p_file_name: 'guia.pdf', p_mime: 'application/pdf', p_size: pdf.length, p_requires_read: true }));
    await must(superC.from('content_audiences').insert({ content_type: 'document', content_id: docId, kind: 'franchise', target_id: fa }));
    await must(superC.rpc('publish_document', { p_document: docId, p_version: ver }));
  });
  it('titular A lê, baixa (URL assinada) e confirma leitura; titular B não obtém nada', async () => {
    expect(await must(titularA.from('documents').select('id').eq('id', docId))).toHaveLength(1);
    const signed = await titularA.storage.from('documents').createSignedUrl(docPath, 60);
    expect(signed.error).toBeNull();
    const file = await fetch(signed.data!.signedUrl);
    expect(file.status).toBe(200);
    const v = (await must(titularA.from('documents').select('current_version_id').eq('id', docId).single())).current_version_id;
    await must(titularA.rpc('confirm_document_read', { p_version: v }));
    expect(await must(titularB.from('documents').select('id').eq('id', docId))).toHaveLength(0);
    expect((await titularB.storage.from('documents').createSignedUrl(docPath, 60)).error).not.toBeNull();
    expect((await titularB.rpc('confirm_document_read', { p_version: v })).error).not.toBeNull();
  });
  it('franqueado não envia arquivos nem cria documentos', async () => {
    expect((await titularA.storage.from('documents').upload(`${docId}/x/hack.pdf`, pdf, { contentType: 'application/pdf' })).error).not.toBeNull();
    expect((await titularA.from('documents').insert({ title: 'hack' })).error).not.toBeNull();
  });
});

describe('campanhas', () => {
  it('campanha publicada para a região 1 aparece só para a franquia A, com a peça', async () => {
    campaignId = (await must(superC.from('campaigns').insert({ title: `Campanha ${run}`, audience_type: 'B2B' }).select('id').single())).id;
    const path = `${campaignId}/${crypto.randomUUID()}/peca.png`;
    await must(superC.storage.from('campaigns').upload(path, png, { contentType: 'image/png' }));
    await must(superC.from('campaign_assets').insert({ campaign_id: campaignId, title: 'Feed', storage_path: path, file_name: 'peca.png', mime: 'image/png', size_bytes: png.length }));
    expect(await must(titularA.from('campaigns').select('id').eq('id', campaignId))).toHaveLength(0); // rascunho
    await must(superC.from('content_audiences').insert({ content_type: 'campaign', content_id: campaignId, kind: 'region', target_id: r1 }));
    await must(superC.rpc('publish_campaign', { p_campaign: campaignId }));
    expect(await must(titularA.from('campaigns').select('id').eq('id', campaignId))).toHaveLength(1);
    expect((await titularA.storage.from('campaigns').createSignedUrl(path, 60)).error).toBeNull();
    expect(await must(titularB.from('campaigns').select('id').eq('id', campaignId))).toHaveLength(0);
    expect((await titularB.storage.from('campaigns').createSignedUrl(path, 60)).error).not.toBeNull();
  });
});

describe('Boi Conecta', () => {
  it('franqueado não publica: insert direto e RPC são recusados no backend', async () => {
    expect((await titularA.from('feed_posts').insert({ status: 'published' })).error).not.toBeNull();
    expect((await titularA.rpc('save_feed_draft', { p_post: null as unknown as string, p_title: 'Meu post', p_body: 'texto do franqueado', p_type: 'comunicado', p_cta_route: '', p_cta_label: '', p_must_read: false })).error).not.toBeNull();
  });
  it('fluxo completo: rascunho invisível → aprovação → publicação para a rede; notificação única', async () => {
    postId = await must(superC.rpc('save_feed_draft', { p_post: null as unknown as string, p_title: `Comunicado ${run}`, p_body: 'Texto oficial.', p_type: 'comunicado', p_cta_route: '', p_cta_label: '', p_must_read: true }));
    await must(superC.from('content_audiences').insert({ content_type: 'feed_post', content_id: postId, kind: 'all' }));
    expect(await must(titularA.from('feed_posts').select('id').eq('id', postId))).toHaveLength(0);
    await must(superC.rpc('submit_feed_post', { p_post: postId }));
    await must(superC.rpc('review_feed_post', { p_post: postId, p_decision: 'approved' }));
    expect(await must(titularB.from('feed_posts').select('id').eq('id', postId))).toHaveLength(0);
    await must(superC.rpc('publish_feed_post', { p_post: postId }));
    expect(await must(titularB.from('feed_posts').select('id').eq('id', postId))).toHaveLength(1);
    const notes = await must<{ id: string }[]>(titularB.from('notifications').select('id').eq('title', `Leitura obrigatória: Comunicado ${run}`));
    expect(notes).toHaveLength(1);
    // republicar não duplica notificação
    expect((await superC.rpc('publish_feed_post', { p_post: postId })).error).not.toBeNull();
  });
  it('nova versão em edição não vaza para o franqueado', async () => {
    await must(superC.rpc('save_feed_draft', { p_post: postId, p_title: 'Rascunho secreto', p_body: 'ainda em revisão', p_type: 'comunicado', p_cta_route: '', p_cta_label: '', p_must_read: false }));
    const titles = (await must<{ title: string }[]>(titularB.from('feed_post_versions').select('title').eq('post_id', postId))).map((v) => v.title);
    expect(titles).toEqual([`Comunicado ${run}`]);
  });
});

describe('atendimento', () => {
  it('titular A abre chamado; nota interna do atendente não aparece para ele via REST', async () => {
    const cat = (await must(titularA.from('ticket_categories').select('id').eq('name', 'Dúvida operacional').single())).id;
    ticketId = await must(titularA.rpc('create_ticket', { p_franchise: fa, p_category: cat, p_subject: `Ajuda ${run}`, p_body: 'Preciso de ajuda.', p_priority: 'alta' }));
    await must(atendente.rpc('reply_ticket', { p_ticket: ticketId, p_body: 'NOTA INTERNA sigilosa', p_internal: true }));
    await must(atendente.rpc('reply_ticket', { p_ticket: ticketId, p_body: 'Resposta pública', p_internal: false }));
    const msgs = await must<{ body: string }[]>(titularA.from('ticket_messages').select('body').eq('ticket_id', ticketId));
    expect(msgs.map((m) => m.body)).not.toContain('NOTA INTERNA sigilosa');
    expect(msgs.map((m) => m.body)).toContain('Resposta pública');
    const staffMsgs = await must<{ body: string }[]>(atendente.from('ticket_messages').select('body').eq('ticket_id', ticketId));
    expect(staffMsgs.map((m) => m.body)).toContain('NOTA INTERNA sigilosa');
  });
  it('titular B não vê nem responde o chamado; atendente notificado do novo chamado', async () => {
    expect(await must(titularB.from('tickets').select('id').eq('id', ticketId))).toHaveLength(0);
    expect((await titularB.rpc('reply_ticket', { p_ticket: ticketId, p_body: 'intruso', p_internal: false })).error).not.toBeNull();
    const n = await must<{ title: string }[]>(atendente.from('notifications').select('title').like('title', 'Novo chamado #%'));
    expect(n.length).toBeGreaterThan(0);
  });
  it('anexo do solicitante: ele e o atendente baixam; outro franqueado não', async () => {
    const path = `${ticketId}/${crypto.randomUUID()}/print.png`;
    await must(titularA.storage.from('tickets').upload(path, png, { contentType: 'image/png' }));
    await must(titularA.rpc('add_ticket_attachment', { p_ticket: ticketId, p_path: path, p_file_name: 'print.png', p_mime: 'image/png', p_size: png.length, p_internal: false }));
    expect((await titularA.storage.from('tickets').createSignedUrl(path, 60)).error).toBeNull();
    expect((await atendente.storage.from('tickets').createSignedUrl(path, 60)).error).toBeNull();
    expect((await titularB.storage.from('tickets').createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await titularB.storage.from('tickets').upload(`${ticketId}/x/hack.png`, png, { contentType: 'image/png' })).error).not.toBeNull();
  });
  it('resolução, avaliação e auditoria do fluxo', async () => {
    await must(atendente.rpc('change_ticket_status', { p_ticket: ticketId, p_status: 'resolvido' }));
    await must(titularA.rpc('rate_ticket', { p_ticket: ticketId, p_rating: 5, p_comment: 'ótimo' }));
    const ev = await must<{ event: string }[]>(atendente.from('ticket_events').select('event').eq('ticket_id', ticketId));
    expect(ev.map((e) => e.event)).toEqual(expect.arrayContaining(['created', 'internal_note', 'reply', 'attachment', 'status', 'rated']));
    const evReq = await must<{ event: string }[]>(titularA.from('ticket_events').select('event').eq('ticket_id', ticketId));
    expect(evReq.map((e) => e.event)).not.toContain('internal_note');
    void titularAId;
  });
});
