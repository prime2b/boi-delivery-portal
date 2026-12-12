// P9 · API real: platform-health (permissão, nunca devolve segredos, teste de conexão no provedor falso),
// busca global e registro de downloads pela REST com a RLS do usuário.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addMembership, admin, createUser, elevateToAal2, invoke, must, run, signIn } from './helpers';

let fake: ChildProcess;
let superC: SupabaseClient, superNoMfa: SupabaseClient, gestor: SupabaseClient, titularA: SupabaseClient, titularB: SupabaseClient;
let docA = '', verA = '', docB = '';

const secrets = () => readFileSync('supabase/functions/.env', 'utf8').split('\n').map((l) => l.split('=').slice(1).join('=')).filter((v) => v.length >= 8);

beforeAll(async () => {
  fake = spawn('node', ['tests/fixtures/fake-openai.mjs', '54399'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 600));
  const [fa, fb] = (await Promise.all(['A', 'B'].map(async (n) => (await must(admin.from('franchises').insert({ name: `P9 API ${n} ${run}` }).select('id').single())).id as string))) as [string, string];
  const [sa, sn, ge, ta, tb] = await Promise.all([createUser('p9-super'), createUser('p9-super-sem-mfa'), createUser('p9-gestor'), createUser('p9-titular-a'), createUser('p9-titular-b')]);
  await addMembership(sa.id, null, 'superadmin');
  await addMembership(sn.id, null, 'superadmin');
  await addMembership(ge.id, null, 'gestor');
  await addMembership(ta.id, fa, 'titular');
  await addMembership(tb.id, fb, 'titular');
  [superC, superNoMfa, gestor, titularA, titularB] = await Promise.all([signIn(sa.email), signIn(sn.email), signIn(ge.email), signIn(ta.email), signIn(tb.email)]);
  await Promise.all([elevateToAal2(superC), elevateToAal2(gestor)]);

  for (const [fr, set] of [[fa, (d: string, v: string) => { docA = d; verA = v; }], [fb, (d: string) => { docB = d; }]] as const) {
    const d = (await must(admin.from('documents').insert({ title: `Guia Quokka ${run} ${fr === fa ? 'A' : 'B'}` }).select('id').single())).id as string;
    const v = (await must(admin.from('document_versions').insert({ document_id: d, version: 1, storage_path: `${d}/v1/g.pdf`, file_name: 'g.pdf', mime: 'application/pdf', size_bytes: 10 }).select('id').single())).id as string;
    await must(admin.from('content_audiences').insert({ content_type: 'document', content_id: d, kind: 'franchise', target_id: fr }));
    await must(admin.from('documents').update({ status: 'published', published_at: new Date().toISOString(), current_version_id: v }).eq('id', d));
    set(d, v);
  }
});
afterAll(async () => {
  fake?.kill();
  if (docA || docB) await admin.from('documents').delete().in('id', [docA, docB].filter(Boolean));
});

describe('platform-health', () => {
  it('sem sessão: 401', async () => {
    expect((await invoke(null, 'platform-health', {})).status).toBe(401);
  });
  it('franqueado, gestor e superadmin sem MFA: 403', async () => {
    for (const c of [titularA, gestor, superNoMfa]) expect((await invoke(c, 'platform-health', {})).status).toBe(403);
  });
  it('superadmin com MFA: estado real, sem valores de segredos', async () => {
    const r = await invoke(superC, 'platform-health', {});
    expect(r.status).toBe(200);
    const p = r.body.providers as { openai: { configured: boolean; test_provider?: boolean } };
    expect(p.openai.configured).toBe(true);
    expect(p.openai.test_provider).toBe(true);
    expect((r.body.platform as Record<string, unknown>).modules).toBeTruthy();
    const text = JSON.stringify(r.body);
    for (const s of secrets()) expect(text).not.toContain(s);
  });
  it('testar conexões chama só a listagem gratuita do provedor configurado', async () => {
    const r = await invoke(superC, 'platform-health', { action: 'check' });
    expect(r.status).toBe(200);
    const o = (r.body.providers as { openai: { probe?: { ok: boolean; status: number } } }).openai.probe;
    expect(o).toMatchObject({ ok: true, status: 200 });
  });
});

describe('busca global e downloads pela REST', () => {
  it('cada franquia acha só o próprio documento', async () => {
    const a = await must<{ id: string }[]>(titularA.rpc('global_search', { p_q: `quokka ${run}`, p_area: 'portal' }));
    const b = await must<{ id: string }[]>(titularB.rpc('global_search', { p_q: `quokka ${run}`, p_area: 'portal' }));
    expect(a.map((h) => h.id)).toEqual([docA]);
    expect(b.map((h) => h.id)).toEqual([docB]);
  });
  it('anônimo não busca', async () => {
    const { anonClient } = await import('./helpers');
    const r = await anonClient().rpc('global_search', { p_q: 'quokka', p_area: 'portal' });
    expect(r.error).toBeTruthy();
  });
  it('download só de conteúdo visível e só em nome próprio', async () => {
    expect((await titularA.from('download_events').insert({ content_type: 'document_version', content_id: verA })).error).toBeNull();
    expect((await titularB.from('download_events').insert({ content_type: 'document_version', content_id: verA })).error).toBeTruthy();
    const n = await must<{ user_id: string }[]>(admin.from('download_events').select('user_id').eq('content_id', verA));
    expect(n).toHaveLength(1);
  });
  it('relatório conta o download no período', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const rep = await must<{ downloads: Record<string, number> }>(gestor.rpc('admin_usage_report', { p_from: today, p_to: today }));
    expect(Object.values(rep.downloads).some((v) => typeof v === 'number' && v >= 1)).toBe(true);
    expect((await titularA.rpc('admin_usage_report', { p_from: today, p_to: today })).error?.code).toBe('42501');
  });
});
