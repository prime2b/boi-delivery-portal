-- P9 · Imagem da franquia: só a rede envia; membros leem só a da própria franquia; caminho validado.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0015-0000000000a1', 'lg.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0015-0000000000b1', 'lg.titularA@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0015-0000000000b2', 'lg.titularB@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0015-00000000000a', 'Logo A'), ('20000000-0000-0000-0015-00000000000b', 'Logo B');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0015-0000000000a1', '00000000-0000-0000-0015-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0015-0000000000b1', '00000000-0000-0000-0015-0000000000b1', '20000000-0000-0000-0015-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0015-0000000000b2', '00000000-0000-0000-0015-0000000000b2', '20000000-0000-0000-0015-00000000000b', (select id from roles where key = 'titular'), 'active');
reset role;
insert into storage.objects (bucket_id, name) values ('franchise-logos', '20000000-0000-0000-0015-00000000000a/u1/logo.png'), ('franchise-logos', '20000000-0000-0000-0015-00000000000b/u1/logo.png');
set local role authenticated;

select pg_temp.act_as('00000000-0000-0000-0015-0000000000a1', 'aal2');
select lives_ok($$ update franchises set logo_path = '20000000-0000-0000-0015-00000000000a/u1/logo.png' where id = '20000000-0000-0000-0015-00000000000a' $$, 'rede grava o caminho da imagem');
select throws_ok($$ update franchises set logo_path = '20000000-0000-0000-0015-00000000000b/u1/logo.png' where id = '20000000-0000-0000-0015-00000000000a' $$, '23514', null, 'caminho de outra franquia é recusado');
select throws_ok($$ update franchises set logo_path = '20000000-0000-0000-0015-00000000000a/../x.png' where id = '20000000-0000-0000-0015-00000000000a' $$, '23514', null, 'caminho com .. é recusado');
select is((select count(*)::int from storage.objects where bucket_id = 'franchise-logos'), 2, 'rede lê as imagens de todas as franquias');

select pg_temp.act_as('00000000-0000-0000-0015-0000000000b1');
select is((select count(*)::int from storage.objects where bucket_id = 'franchise-logos'), 1, 'titular A lê só a imagem da própria franquia');
select is((select name from storage.objects where bucket_id = 'franchise-logos'), '20000000-0000-0000-0015-00000000000a/u1/logo.png', 'e é a da franquia A');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('franchise-logos', '20000000-0000-0000-0015-00000000000a/u2/x.png') $$, '42501', null, 'titular não envia imagem');
select results_eq($$ with u as (update franchises set logo_path = null where id = '20000000-0000-0000-0015-00000000000a' returning 1) select count(*)::int from u $$, $$ values (0) $$, 'titular não altera a imagem da franquia');
select * from finish();
rollback;
