-- P9 · Ata de reunião: categoria, data da reunião e visibilidade só para a franquia da audiência.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0016-0000000000a1', 'at.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0016-0000000000b1', 'at.titularA@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0016-0000000000b2', 'at.titularB@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0016-00000000000a', 'Ata A'), ('20000000-0000-0000-0016-00000000000b', 'Ata B');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0016-0000000000a1', '00000000-0000-0000-0016-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0016-0000000000b1', '00000000-0000-0000-0016-0000000000b1', '20000000-0000-0000-0016-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0016-0000000000b2', '00000000-0000-0000-0016-0000000000b2', '20000000-0000-0000-0016-00000000000b', (select id from roles where key = 'titular'), 'active');

select is((select count(*)::int from document_categories where name = 'Ata de reunião'), 1, 'categoria Ata de reunião existe');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0016-0000000000a1', 'aal2');
select lives_ok($$ insert into documents (id, title, category_id, meeting_date, status, published_at) values ('40000000-0000-0000-0016-000000000001', 'Ata 10/12 Ata A', (select id from document_categories where name = 'Ata de reunião'), '2026-12-10', 'draft', null) $$, 'admin cria a ata com data da reunião');
select throws_ok($$ update documents set meeting_date = '1999-01-01' where id = '40000000-0000-0000-0016-000000000001' $$, '23514', null, 'data fora do intervalo é recusada');
select lives_ok($$ update documents set meeting_date = '2026-12-11' where id = '40000000-0000-0000-0016-000000000001' $$, 'admin corrige a data da reunião');
select lives_ok($$ insert into content_audiences (content_type, content_id, kind, target_id) values ('document', '40000000-0000-0000-0016-000000000001', 'franchise', '20000000-0000-0000-0016-00000000000a') $$, 'audiência: só a franquia A');

reset role;
insert into document_versions (id, document_id, version, storage_path, file_name, mime, size_bytes) values ('50000000-0000-0000-0016-000000000001', '40000000-0000-0000-0016-000000000001', 1, '40000000-0000-0000-0016-000000000001/u/ata.pdf', 'ata.pdf', 'application/pdf', 1000);
update documents set status = 'published', published_at = now(), current_version_id = '50000000-0000-0000-0016-000000000001' where id = '40000000-0000-0000-0016-000000000001';   -- a publicação real passa pela RPC publish_document (testada em 02)
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0016-0000000000b1');
select is((select count(*)::int from documents where id = '40000000-0000-0000-0016-000000000001'), 1, 'titular A vê a ata da própria franquia');
select is((select meeting_date from documents where id = '40000000-0000-0000-0016-000000000001'), date '2026-12-11', 'com a data da reunião');
select pg_temp.act_as('00000000-0000-0000-0016-0000000000b2');
select is((select count(*)::int from documents where id = '40000000-0000-0000-0016-000000000001'), 0, 'titular B não vê a ata da franquia A');
select results_eq($$ with u as (update documents set meeting_date = null where id = '40000000-0000-0000-0016-000000000001' returning 1) select count(*)::int from u $$, $$ values (0) $$, 'titular não altera a data');
select * from finish();
rollback;
