-- P9 · Brand Kit: permissões (edição x aprovação), visibilidade por perfil, Storage, importação idempotente, versões, referências de IA.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0012-0000000000a1', 'bk.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0012-0000000000a2', 'bk.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0012-0000000000a3', 'bk.atendimento@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0012-0000000000b1', 'bk.titular@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0012-00000000000a', 'BK A');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0012-0000000000a1', '00000000-0000-0000-0012-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0012-0000000000a2', '00000000-0000-0000-0012-0000000000a2', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0012-0000000000a3', '00000000-0000-0000-0012-0000000000a3', null, (select id from roles where key = 'atendimento'), 'active'),
  ('30000000-0000-0000-0012-0000000000b1', '00000000-0000-0000-0012-0000000000b1', '20000000-0000-0000-0012-00000000000a', (select id from roles where key = 'titular'), 'active');

select is((select count(*)::int from brand_kit_categories where parent_id is null), 11, '11 categorias principais');
select is((select count(*)::int from brand_kit_categories where parent_id is not null), 14, '6 do banco de imagens + 8 de templates');

set local role authenticated;
create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

-- ======================================================== edição (marketing) x aprovação (superadmin)
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a2', 'aal2');
select lives_ok($$ insert into brand_kit_assets (catalog_id, category_id, title, asset_type, storage_path, mime_type, file_size, sha256, tags)
  values ('t-logo-dark', (select id from brand_kit_categories where slug = 'logotipos'), 'Logo Dark', 'image', 'files/aaa/logo-dark.png', 'image/png', 1000, repeat('a', 64), array['logo','dark']) $$,
  'marketing cadastra ativo (nasce oculto)');
select throws_ok($$ insert into brand_kit_assets (category_id, title, asset_type, storage_path, status, visibility)
  values ((select id from brand_kit_categories where slug = 'logotipos'), 'Já publicado', 'image', 'files/x.png', 'approved', 'franchisees') $$, '42501', null, 'não nasce aprovado nem visível');
select throws_ok($$ insert into brand_kit_assets (category_id, title, asset_type, storage_path, ai_reference_enabled)
  values ((select id from brand_kit_categories where slug = 'logotipos'), 'IA direto', 'image', 'files/y.png', true) $$, '42501', null, 'não liga referência de IA ao criar');
select throws_ok($$ update brand_kit_assets set status = 'approved' where catalog_id = 't-logo-dark' $$, '42501', null, 'marketing não aprova pelo UPDATE (coluna protegida)');
select throws_ok($$ update brand_kit_assets set visibility = 'franchisees' where catalog_id = 't-logo-dark' $$, '42501', null, 'nem muda visibilidade');
select throws_ok($$ select set_brand_kit_status(array[(select id from brand_kit_assets where catalog_id = 't-logo-dark')], 'approved', 'franchisees') $$, '42501', null, 'RPC de aprovação exige content.publish');
select throws_ok($$ select set_brand_kit_ai_reference(array[(select id from brand_kit_assets where catalog_id = 't-logo-dark')], true) $$, '42501', null, 'IA também só com content.publish');
select is((select version from brand_kit_asset_versions where asset_id = (select id from brand_kit_assets where catalog_id = 't-logo-dark')), 1, 'versão 1 criada junto com o ativo');
select ok(exists (select 1 from brand_kit_activity_logs where action = 'created'), 'atividade registrada');

-- titular não vê nada ainda
select pg_temp.act_as('00000000-0000-0000-0012-0000000000b1');
select is((select count(*)::int from brand_kit_assets), 0, 'franqueado não vê ativo oculto/em revisão');
select is((select count(*)::int from brand_kit_activity_logs), 0, 'franqueado não vê o histórico administrativo');
select throws_ok($$ insert into brand_kit_assets (category_id, title, asset_type, storage_path) values ((select id from brand_kit_categories where slug = 'logotipos'), 'Intruso', 'image', 'files/z.png') $$, '42501', null, 'franqueado não cadastra');

-- aprovação pela franqueadora
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a1', 'aal2');
select is(set_brand_kit_status(array[(select id from brand_kit_assets where catalog_id = 't-logo-dark')], 'approved', 'franchisees'), 1, 'superadmin aprova e libera para a rede');
select ok((select approved_by is not null and approved_at is not null from brand_kit_assets where catalog_id = 't-logo-dark'), 'aprovador e data registrados');
select is(set_brand_kit_ai_reference(array[(select id from brand_kit_assets where catalog_id = 't-logo-dark')], true), 1, 'marca como referência de IA');
select is((select count(*)::int from brand_kit_ai_references()), 1, 'função de referências de IA devolve o ativo');
select is((select count(*)::int from brand_kit_ai_references(array['mascote'])), 0, 'filtro por categoria');

select pg_temp.act_as('00000000-0000-0000-0012-0000000000b1');
select is((select count(*)::int from brand_kit_assets), 1, 'franqueado vê o ativo aprovado e liberado');
select is((select count(*)::int from brand_kit_ai_references()), 1, 'e a referência de IA aprovada');

-- níveis de acesso: "franqueadora" não aparece ao franqueado; aparece à equipe interna
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a1', 'aal2');
insert into brand_kit_assets (catalog_id, category_id, title, asset_type, storage_path, status, visibility) values
  ('t-restrito', (select id from brand_kit_categories where slug = 'franquias'), 'Proposta restrita', 'pdf', 'files/bbb/proposta.pdf', 'in_review', 'hidden');
select is(set_brand_kit_status(array[(select id from brand_kit_assets where catalog_id = 't-restrito')], 'approved', 'franchisor'), 1, 'libera só para a franqueadora');
select pg_temp.act_as('00000000-0000-0000-0012-0000000000b1');
select is((select count(*)::int from brand_kit_assets where catalog_id = 't-restrito'), 0, 'franqueado não vê material restrito à franqueadora');
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a3', 'aal2');
select is((select count(*)::int from brand_kit_assets where catalog_id = 't-restrito'), 1, 'equipe interna vê');

-- Storage: arquivo só para quem pode ver o ativo
reset role;
insert into storage.objects (bucket_id, name, owner) values ('brand-kit', 'files/aaa/logo-dark.png', null), ('brand-kit', 'files/bbb/proposta.pdf', null);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0012-0000000000b1');
select is((select count(*)::int from storage.objects where bucket_id = 'brand-kit'), 1, 'franqueado baixa só o arquivo liberado');
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a2', 'aal2');
select is((select count(*)::int from storage.objects where bucket_id = 'brand-kit'), 2, 'franqueadora acessa os dois');

-- importação idempotente
select is((import_brand_kit_asset(jsonb_build_object('catalog_id', 'imp-1', 'category', 'mascote', 'title', 'Mascote A', 'storage_path', 'files/ccc/m.png',
  'mime_type', 'image/png', 'file_size', 10, 'sha256', repeat('c', 64), 'tags', jsonb_build_array('x')))) ->> 'action', 'created', 'importa novo');
select is((import_brand_kit_asset(jsonb_build_object('catalog_id', 'imp-1', 'category', 'mascote', 'title', 'Mascote A', 'storage_path', 'files/ccc/m.png',
  'mime_type', 'image/png', 'file_size', 10, 'sha256', repeat('c', 64)))) ->> 'action', 'skipped', 'repetir a importação não duplica');
select is((select count(*)::int from brand_kit_assets where catalog_id = 'imp-1'), 1, 'um único registro');
select is((select status || '/' || visibility from brand_kit_assets where catalog_id = 'imp-1'), 'in_review/hidden', 'importado entra em revisão e oculto (nada publicado sozinho)');
select throws_ok($$ select import_brand_kit_asset(jsonb_build_object('catalog_id', 'imp-2', 'category', 'inexistente', 'title', 'x', 'storage_path', 'a')) $$, '22023', null, 'categoria desconhecida é recusada');
select is((import_brand_kit_asset(jsonb_build_object('catalog_id', 'imp-p', 'category', 'pendencias', 'title', 'Character sheet', 'asset_type', 'placeholder'))) ->> 'action', 'created', 'item em desenvolvimento sem arquivo');
select is((select status from brand_kit_assets where catalog_id = 'imp-p'), 'in_development', 'placeholder fica em desenvolvimento');

-- substituição com versionamento
reset role;
insert into storage.objects (bucket_id, name, owner) values ('brand-kit', 'files/ddd/m2.png', null);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a2', 'aal2');
select is(replace_brand_kit_asset((select id from brand_kit_assets where catalog_id = 'imp-1'), 'files/ddd/m2.png', null, repeat('d', 64), 20, 'image/png', 10, 10, 'Nova versão do mascote'), 2, 'substituição gera versão 2');
select is((select count(*)::int from brand_kit_asset_versions where asset_id = (select id from brand_kit_assets where catalog_id = 'imp-1')), 2, 'histórico guarda as duas versões');
select is((import_brand_kit_asset(jsonb_build_object('catalog_id', 'imp-1', 'category', 'mascote', 'title', 'Mascote A', 'storage_path', 'files/ddd/m2.png', 'mime_type', 'image/png', 'file_size', 20, 'sha256', repeat('d', 64)))) ->> 'action', 'skipped', 'mesma versão nova importada de novo é ignorada');

-- arquivar, restaurar e excluir de forma controlada
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a1', 'aal2');
select is(set_brand_kit_status(array[(select id from brand_kit_assets where catalog_id = 't-logo-dark')], 'archived'), 1, 'arquiva');
select is((select visibility || '/' || ai_reference_enabled::text from brand_kit_assets where catalog_id = 't-logo-dark'), 'hidden/false', 'arquivado sai da vitrine e da IA');
select pg_temp.act_as('00000000-0000-0000-0012-0000000000b1');
select is((select count(*)::int from brand_kit_assets where catalog_id = 't-logo-dark'), 0, 'franqueado deixa de ver o arquivado');
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a1', 'aal2');
select throws_ok($$ select delete_brand_kit_asset((select id from brand_kit_assets where catalog_id = 't-restrito')) $$, '22023', null, 'não exclui item aprovado');
select lives_ok($$ select delete_brand_kit_asset((select id from brand_kit_assets where catalog_id = 't-logo-dark')) $$, 'exclui item arquivado');
select ok(exists (select 1 from brand_kit_activity_logs where action = 'deleted'), 'exclusão fica no histórico');

-- downloads registrados só para o que o usuário enxerga
select pg_temp.act_as('00000000-0000-0000-0012-0000000000b1');
select pg_temp.act_as('00000000-0000-0000-0012-0000000000a1', 'aal2');
insert into brand_kit_assets (catalog_id, category_id, title, asset_type, storage_path, status, visibility) values
  ('t-aberto', (select id from brand_kit_categories where slug = 'mascote'), 'Aberto', 'image', 'files/eee/a.png', 'in_review', 'hidden');
select set_brand_kit_status(array[(select id from brand_kit_assets where catalog_id = 't-aberto')], 'approved', 'franchisees');
insert into ids select 'aberto', id from brand_kit_assets where catalog_id = 't-aberto';
insert into ids select 'restrito', id from brand_kit_assets where catalog_id = 't-restrito';
select pg_temp.act_as('00000000-0000-0000-0012-0000000000b1');
select lives_ok($$ insert into download_events (content_type, content_id) select 'brand_kit_asset', id from ids where k = 'aberto' $$, 'registra download de ativo que o franqueado vê');
select throws_ok($$ insert into download_events (content_type, content_id) select 'brand_kit_asset', id from ids where k = 'restrito' $$, '42501', null, 'não registra download de ativo restrito');
select * from finish();
rollback;
