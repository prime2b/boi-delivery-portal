// P7 · Sugestões pela API REST e Storage (Supabase LOCAL): privacidade do autor (inclusive na mesma franquia),
// campos internos escondidos, transição com justificativa, notificação e anexos por URL assinada.
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addMembership, admin, createUser, elevateToAal2, must, run, signIn } from './helpers';

let fa: string, fb: string;
let gestor: SupabaseClient, equipeA: SupabaseClient, titularA: SupabaseClient, titularB: SupabaseClient;
let equipeAId: string, suggestionId: string, path: string, category: string;
const pdf = new TextEncoder().encode('%PDF-1.4\n% sugestao\n');

beforeAll(async () => {
  fa = (await must(admin.from('franchises').insert({ name: `P7 API A ${run}` }).select('id').single())).id;
  fb = (await must(admin.from('franchises').insert({ name: `P7 API B ${run}` }).select('id').single())).id;
  const [g, ea, ta, tb] = await Promise.all([createUser('p7-gestor'), createUser('p7-equipe-a'), createUser('p7-titular-a'), createUser('p7-titular-b')]);
  equipeAId = ea.id;
  await addMembership(g.id, null, 'gestor');
  await addMembership(ea.id, fa, 'equipe');
  await addMembership(ta.id, fa, 'titular');
  await addMembership(tb.id, fb, 'titular');
  [gestor, equipeA, titularA, titularB] = await Promise.all([signIn(g.email), signIn(ea.email), signIn(ta.email), signIn(tb.email)]);
  await elevateToAal2(gestor);
  category = (await must(equipeA.from('suggestion_categories').select('id').eq('name', 'Treinamento').single())).id;
});

describe('sugestões', () => {
  it('colaborador envia sugestão e anexa arquivo no bucket privado', async () => {
    suggestionId = await must(equipeA.rpc('submit_suggestion', { p_franchise: fa, p_category: category, p_title: `Trilha de cortes ${run}`, p_description: 'Curso curto sobre cortes de churrasco para a equipe de balcão.' })) as string;
    path = `${suggestionId}/${crypto.randomUUID()}/ideia.pdf`;
    await must(equipeA.storage.from('suggestions').upload(path, pdf, { contentType: 'application/pdf' }));
    await must(equipeA.rpc('add_suggestion_attachment', { p_suggestion: suggestionId, p_path: path, p_file_name: 'ideia.pdf', p_mime: 'application/pdf', p_size: pdf.length }));
    const signed = await equipeA.storage.from('suggestions').createSignedUrl(path, 60);
    expect(signed.error).toBeNull();
    expect((await fetch(signed.data!.signedUrl)).status).toBe(200);
  });

  it('titular da mesma franquia e outra franquia não acessam: tabela, RPC e Storage', async () => {
    for (const c of [titularA, titularB]) {
      expect(await must(c.from('suggestions').select('id').eq('id', suggestionId))).toHaveLength(0);
      expect(await must(c.from('suggestion_attachments').select('id').eq('suggestion_id', suggestionId))).toHaveLength(0);
      expect((await c.storage.from('suggestions').createSignedUrl(path, 60)).error).not.toBeNull();
      expect((await c.rpc('reply_suggestion', { p_suggestion: suggestionId, p_body: 'intromissão' })).error).not.toBeNull();
      expect((await c.storage.from('suggestions').upload(`${suggestionId}/x/hack.pdf`, pdf, { contentType: 'application/pdf' })).error).not.toBeNull();
    }
  });

  it('prioridade e responsável são internos: nem o autor nem select(*) os leem pela API', async () => {
    expect((await equipeA.from('suggestions').select('priority').eq('id', suggestionId)).error).not.toBeNull();
    expect((await equipeA.from('suggestions').select('assignee_id').eq('id', suggestionId)).error).not.toBeNull();
    expect((await equipeA.from('suggestions').select('*').eq('id', suggestionId)).error).not.toBeNull();
    expect((await equipeA.rpc('admin_suggestions')).error).not.toBeNull();
  });

  it('gestor tria: prioridade, status com justificativa e resposta; autor é notificado e vê a justificativa', async () => {
    await must(gestor.rpc('set_suggestion_priority', { p_suggestion: suggestionId, p_priority: 'media' }));
    expect((await gestor.rpc('change_suggestion_status', { p_suggestion: suggestionId, p_status: 'planejada', p_reason: '' })).error?.message).toMatch(/justificativa/);
    await must(gestor.rpc('change_suggestion_status', { p_suggestion: suggestionId, p_status: 'planejada', p_reason: 'Entra no calendário do Boi Ensina de março.' }));
    await must(gestor.rpc('reply_suggestion', { p_suggestion: suggestionId, p_body: 'Nota: falar com o time de treinamento.', p_internal: true }));
    const { data: n } = await admin.from('notifications').select('title,body,deep_link').eq('user_id', equipeAId).like('event_key', `suggestion:${suggestionId}:%`);
    expect(n).toHaveLength(1);
    expect(n![0]!.body).toBe('Entra no calendário do Boi Ensina de março.');
    expect(n![0]!.deep_link).toBe(`/portal/sugestoes/${suggestionId}`);
    expect(await must(equipeA.from('suggestion_messages').select('id').eq('suggestion_id', suggestionId))).toHaveLength(0);
    const ev = await must(equipeA.from('suggestion_events').select('event,data').eq('suggestion_id', suggestionId).eq('event', 'status'));
    expect((ev[0].data as { justificativa: string }).justificativa).toBe('Entra no calendário do Boi Ensina de março.');
    expect(await must(equipeA.from('suggestion_events').select('id').eq('suggestion_id', suggestionId).eq('internal', true))).toHaveLength(0);
  });
});
