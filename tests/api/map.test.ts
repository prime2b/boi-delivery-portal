// P6 · Mapa de oportunidades pela Edge Function `places` (Supabase LOCAL). O provedor é o FALSO de
// tests/fixtures/fake-places.mjs (somente testes): escopo territorial antes de qualquer custo, filtro pelo raio no
// servidor, ficha só de lugar visto pela franquia, nenhum dado licenciado gravado, orçamento e limite diário.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addMembership, admin, createUser, invoke, must, run, signIn } from './helpers';

let fake: ChildProcess;
let fa: string, fb: string, tShared: string, tExclusiveB: string, category: string;
let titularA: SupabaseClient, titularB: SupabaseClient, titularAId: string;
let seen: string[] = [];
const settings = (patch: Record<string, unknown>) => must(admin.from('map_settings').update(patch).eq('id', true));
const usage = async (user: string) => must<{ kind: string; status: string; cost_usd: number }[]>(
  admin.from('map_usage_events').select('kind,status,cost_usd').eq('user_id', user).order('created_at'));

beforeAll(async () => {
  fake = spawn('node', ['tests/fixtures/fake-places.mjs', '54397'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 600));
  fa = (await must(admin.from('franchises').insert({ name: `P6 API A ${run}` }).select('id').single())).id;
  fb = (await must(admin.from('franchises').insert({ name: `P6 API B ${run}` }).select('id').single())).id;
  tShared = (await must(admin.from('territories').insert({ name: `P6 API Centro ${run}`, city: 'Campinas', state: 'SP', center_lat: -22.9056, center_lng: -47.0608, radius_m: 3000 }).select('id').single())).id;
  tExclusiveB = (await must(admin.from('territories').insert({ name: `P6 API Norte ${run}`, city: 'Campinas', state: 'SP', center_lat: -22.85, center_lng: -47.06, radius_m: 2000 }).select('id').single())).id;
  await must(admin.from('franchise_territories').insert([
    { franchise_id: fa, territory_id: tShared, exclusive: false }, { franchise_id: fb, territory_id: tShared, exclusive: false },
    { franchise_id: fb, territory_id: tExclusiveB, exclusive: true }]));
  const [ta, tb] = await Promise.all([createUser('p6-titular-a'), createUser('p6-titular-b')]);
  titularAId = ta.id;
  await addMembership(ta.id, fa, 'titular');
  await addMembership(tb.id, fb, 'titular');
  [titularA, titularB] = await Promise.all([signIn(ta.email), signIn(tb.email)]);
  category = (await must(admin.from('map_categories').select('id').eq('label', 'Açougues').single())).id;
  await settings({ enabled: false });
});
afterAll(async () => {
  await settings({ enabled: false, overlap_mode: 'independent', user_daily_requests: 100, search_price_usd: 0, details_price_usd: 0, monthly_budget_usd: 50 });
  fake?.kill();
});

const search = (c: SupabaseClient | null, extra: Record<string, unknown> = {}) =>
  invoke(c, 'places', { action: 'search', territory_id: tShared, franchise_id: fa, category_id: category, ...extra });

describe('mapa de oportunidades (places)', () => {
  it('sem sessão: 401; mapa desligado: 403 sem custo', async () => {
    expect((await search(null)).status).toBe(401);
    const r = await search(titularA);
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('disabled');
    expect(await usage(titularAId)).toHaveLength(0);
    await settings({ search_price_usd: 0.035, details_price_usd: 0.02, monthly_budget_usd: 1000, user_daily_requests: 100, enabled: true });
  });

  it('território fora do escopo é recusado antes do provedor e sem registrar custo', async () => {
    expect((await invoke(titularA, 'places', { action: 'search', territory_id: tExclusiveB, franchise_id: fa, category_id: category })).status).toBe(403);
    expect((await invoke(titularA, 'places', { action: 'search', territory_id: tShared, franchise_id: fb, category_id: category })).status).toBe(403);
    expect((await invoke(titularA, 'places', { action: 'search', territory_id: tShared, franchise_id: null, category_id: category })).status).toBe(403);
    expect(await usage(titularAId)).toHaveLength(0);
  });

  it('busca: retângulo e máscara de campos no provedor, filtro pelo raio, sem contato na lista, só IDs gravados', async () => {
    const r = await search(titularA, { area: 'Cambuí' });
    expect(r.status).toBe(200);
    const results = r.body.results as Record<string, unknown>[];
    expect(results.length).toBe(6);
    expect(r.body.discarded_outside).toBe(2);
    expect(r.body.source).toBe('Google Maps');
    expect(r.body.next_page_token).toBeTruthy();
    for (const p of results) {
      expect(p.distance_m as number).toBeLessThanOrEqual(3000);
      for (const k of ['phone', 'phone_intl', 'website', 'hours']) expect(p).not.toHaveProperty(k);
      expect(p.shared_prospect).toBe(false);
    }
    const last = await (await fetch('http://127.0.0.1:54397/__ultima-requisicao')).json();
    expect(last.body.textQuery).toBe('açougue em Cambuí, Campinas - SP');
    expect(last.body.locationRestriction.rectangle.low.latitude).toBeLessThan(-22.9056);
    expect(last.mask).not.toMatch(/reviews|photos/);
    seen = results.map((p) => p.place_id as string);
    const rows = await must<Record<string, unknown>[]>(admin.from('opportunity_sightings').select('*').eq('franchise_id', fa));
    expect(rows.map((x) => x.place_id).sort()).toEqual([...seen].sort());
    expect(Object.keys(rows[0]!).sort()).toEqual(['first_seen_at', 'franchise_id', 'last_seen_at', 'place_id', 'territory_id']);
    expect(await usage(titularAId)).toEqual([{ kind: 'search', status: 'succeeded', cost_usd: 0.035 }]);
  });

  it('ficha: só de lugar visto pela própria franquia; traz contato, fonte e horário da consulta', async () => {
    expect((await invoke(titularB, 'places', { action: 'details', place_id: seen[0], franchise_id: fb })).status).toBe(403);
    expect((await invoke(titularB, 'places', { action: 'details', place_id: seen[0], franchise_id: fa })).status).toBe(403);
    expect((await invoke(titularA, 'places', { action: 'details', place_id: 'FakeNuncaVisto123', franchise_id: fa })).status).toBe(403);
    const d = await invoke(titularA, 'places', { action: 'details', place_id: seen[0], franchise_id: fa });
    expect(d.status).toBe(200);
    expect((d.body.place as Record<string, unknown>).phone).toMatch(/^\(19\)/);
    expect(d.body.source).toBe('Google Maps');
    expect(Date.parse(d.body.fetched_at as string)).not.toBeNaN();
  });

  it('favoritos, notas e listas pela API aceitam só lugares vistos e respeitam a franquia', async () => {
    await must(titularA.from('opportunity_favorites').insert({ franchise_id: fa, place_id: seen[0] }));
    expect((await titularA.from('opportunity_favorites').insert({ franchise_id: fa, place_id: 'FakeNuncaVisto123' })).error).not.toBeNull();
    expect((await titularB.from('opportunity_favorites').insert({ franchise_id: fa, place_id: seen[1] })).error).not.toBeNull();
    const list = await must<{ id: string }>(titularA.from('visit_lists').insert({ franchise_id: fa, name: `Rota ${run}` }).select('id').single());
    await must(titularA.from('visit_list_items').insert({ list_id: list.id, place_id: seen[0] }));
    expect(await must(titularB.from('visit_lists').select('id').eq('id', list.id))).toHaveLength(0);
    expect((await titularB.from('map_usage_events').select('id')).error).not.toBeNull();
  });

  it('aviso configurável: B vê que o lugar está na lista de A no território compartilhado', async () => {
    await settings({ overlap_mode: 'flag_shared' });
    const r = await invoke(titularB, 'places', { action: 'search', territory_id: tShared, franchise_id: fb, category_id: category, area: 'Cambuí' });
    expect(r.status).toBe(200);
    const flagged = (r.body.results as { place_id: string; shared_prospect: boolean }[]).filter((p) => p.shared_prospect).map((p) => p.place_id);
    expect(flagged).toEqual([seen[0]]);
    await settings({ overlap_mode: 'independent' });
  });

  it('falha do provedor: erro visível e consulta sem custo', async () => {
    const r = await search(titularA, { category_id: null, text: 'FALHA-PROVEDOR' });
    expect(r.status).toBe(502);
    const u = await usage(titularAId);
    expect(u[u.length - 1]).toEqual({ kind: 'search', status: 'failed', cost_usd: 0 });
  });

  it('limite diário por usuário: 429 sem chamar o provedor', async () => {
    await settings({ user_daily_requests: 2 }); // 2 sucessos hoje (busca e ficha); falhas não contam
    const r = await search(titularA);
    expect(r.status).toBe(429);
    expect(r.body.code).toBe('daily_limit');
  });
});
