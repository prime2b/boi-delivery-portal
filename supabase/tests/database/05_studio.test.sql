-- P5 · Marketing Studio: Brand Kit versionado e imutável, template com audiência e campos editáveis,
-- conformidade validada no banco (conversão em criação livre), fluxo de revisão humana sem autoaprovação,
-- exportação só de template conforme ou versão aprovada, revogação, isolamento entre franquias e limites atômicos.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
create function pg_temp.comp(p_text text default 'Dezembro chegou', p_logo_x int default 800) returns jsonb language sql immutable as $$
  select jsonb_build_object('v', 1, 'width', 1080, 'height', 1350, 'background', '#7A1416', 'layers', jsonb_build_array(
    jsonb_build_object('id', 'img', 'type', 'image', 'x', 0, 'y', 0, 'w', 1080, 'h', 900, 'src', 'brand:fotos/a.jpg', 'crop', jsonb_build_object('x', 0.5, 'y', 0.5, 'zoom', 1)),
    jsonb_build_object('id', 't1', 'type', 'text', 'x', 60, 'y', 1000, 'w', 960, 'h', 200, 'text', p_text, 'font', 'Nunito', 'weight', 800, 'size', 64, 'color', '#FFFFFF', 'align', 'center', 'lineHeight', 1.15),
    jsonb_build_object('id', 'logo', 'type', 'logo', 'x', p_logo_x, 'y', 40, 'w', 220, 'h', 220, 'logo', 'principal', 'locked', true)))
$$;
grant execute on function pg_temp.comp(text, int) to authenticated;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0005-0000000000a1', 'p5.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0005-0000000000b1', 'p5.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0005-0000000000b2', 'p5.equipe.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0005-0000000000c1', 'p5.titular.b@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0005-0000000000d1', 'p5.marketing@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0005-00000000000a', 'P5 A'), ('20000000-0000-0000-0005-00000000000b', 'P5 B');
insert into memberships (user_id, franchise_id, role_id, status) values
  ('00000000-0000-0000-0005-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('00000000-0000-0000-0005-0000000000b1', '20000000-0000-0000-0005-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('00000000-0000-0000-0005-0000000000b2', '20000000-0000-0000-0005-00000000000a', (select id from roles where key = 'equipe'), 'active'),
  ('00000000-0000-0000-0005-0000000000c1', '20000000-0000-0000-0005-00000000000b', (select id from roles where key = 'titular'), 'active'),
  ('00000000-0000-0000-0005-0000000000d1', null, (select id from roles where key = 'marketing'), 'active');

set local role authenticated;

-- ======================================================== configuração e Brand Kit
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select is((select count(*)::int from studio_settings), 0, 'franqueado não lê a configuração da IA visual');
select is((select ai_enabled from studio_status()), false, 'portal vê só se a IA visual está ligada (desligada por padrão)');
select throws_ok($$ insert into brand_kit_versions (logos) values ('[]') $$, '42501', null, 'franqueado não cria Brand Kit');

select pg_temp.act_as('00000000-0000-0000-0005-0000000000a1', 'aal2');
insert into brand_kit_versions (id, colors) values ('60000000-0000-0000-0005-000000000001', '[{"name":"Vermelho","hex":"#7A1416"}]');
select throws_ok($$ select publish_brand_kit('60000000-0000-0000-0005-000000000001') $$, '22023', 'Inclua ao menos um logotipo oficial', 'Brand Kit sem logotipo não publica');
update brand_kit_versions set logos = '[{"key":"principal","name":"Logo","path":"logos/principal.png"}]' where id = '60000000-0000-0000-0005-000000000001';
select is(publish_brand_kit('60000000-0000-0000-0005-000000000001'), 1, 'Brand Kit publicado como versão 1');
update brand_kit_versions set mandatory_text = 'x' where id = '60000000-0000-0000-0005-000000000001';
select is((select mandatory_text from brand_kit_versions where id = '60000000-0000-0000-0005-000000000001'), null, 'equipe não altera versão publicada do Brand Kit');
reset role;
select throws_ok($$ update brand_kit_versions set mandatory_text = 'x' where id = '60000000-0000-0000-0005-000000000001' $$, '42501', null,
  'versão publicada do Brand Kit é imutável mesmo com privilégio total');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0005-0000000000a1', 'aal2');
select throws_ok($$ update studio_settings set enabled = true $$, '22023', null, 'não liga a IA visual sem preço por imagem');

-- ======================================================== template oficial
insert into templates (id, title, draft_composition, draft_editable) values
  ('61000000-0000-0000-0005-000000000001', 'Dezembro chegou', pg_temp.comp(), '{"t1":{"maxChars":30,"maxLines":2},"img":{"replace":false}}');
select throws_ok($$ select publish_template('61000000-0000-0000-0005-000000000001') $$, '22023', 'Defina a audiência', 'template sem audiência não publica');
insert into content_audiences (content_type, content_id, kind, target_id) values ('template', '61000000-0000-0000-0005-000000000001', 'franchise', '20000000-0000-0000-0005-00000000000a');
select is(publish_template('61000000-0000-0000-0005-000000000001'), 1, 'template publicado como versão 1');
select throws_ok($$ update template_versions set editable = '{}' $$, '42501', null, 'versão de template é imutável');
update templates set draft_composition = pg_temp.comp('Rascunho novo') where id = '61000000-0000-0000-0005-000000000001';
select is((select composition -> 'layers' -> 1 ->> 'text' from template_versions where template_id = '61000000-0000-0000-0005-000000000001'), 'Dezembro chegou',
  'editar o rascunho não altera a versão publicada');

-- ======================================================== audiência e criação a partir do template
select pg_temp.act_as('00000000-0000-0000-0005-0000000000c1');
select is((select count(*)::int from templates where id = '61000000-0000-0000-0005-000000000001'), 0, 'titular B não vê template da franquia A');
select is((select count(*)::int from template_versions), 0, 'titular B não lê versões do template');
select throws_ok($$ select studio_create_from_template('61000000-0000-0000-0005-000000000001', '20000000-0000-0000-0005-00000000000b') $$, 'P0002', null,
  'titular B não cria projeto de template fora da audiência');
select throws_ok($$ select studio_create_from_template('61000000-0000-0000-0005-000000000001', '20000000-0000-0000-0005-00000000000a') $$, '42501', null,
  'titular B não cria projeto na franquia A');

select pg_temp.act_as('00000000-0000-0000-0005-0000000000b2');
select throws_ok($$ select studio_create_project('Teste', '20000000-0000-0000-0005-00000000000a', pg_temp.comp()) $$, '42501', null,
  'colaborador local sem studio.create não cria projeto');

select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select is((select count(*)::int from templates where id = '61000000-0000-0000-0005-000000000001'), 1, 'titular A vê o template da sua franquia');
create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values ('tpl', studio_create_from_template('61000000-0000-0000-0005-000000000001', '20000000-0000-0000-0005-00000000000a'));
select is((select kind from studio_projects where id = (select id from ids where k = 'tpl')), 'template', 'projeto nasce como template');
update studio_projects set composition = pg_temp.comp('Dezembro chegou em Campinas') where id = (select id from ids where k = 'tpl');
select is((select kind from studio_projects where id = (select id from ids where k = 'tpl')), 'template', 'alterar só o campo liberado mantém template');
select is((select kind from studio_export_check((select id from ids where k = 'tpl'))), 'template', 'template conforme pode ser exportado sem aprovação');
select is((select count(*)::int from studio_versions where project_id = (select id from ids where k = 'tpl') and reason = 'exported'), 1, 'exportação congela uma versão imutável');
select is((select count(*)::int from studio_export_check((select id from ids where k = 'tpl'))), 1, 'nova exportação do mesmo conteúdo reaproveita a versão');
select is((select count(*)::int from studio_versions where project_id = (select id from ids where k = 'tpl')), 1, 'sem versão duplicada para o mesmo hash');

insert into ids values ('tpl2', studio_create_from_template('61000000-0000-0000-0005-000000000001', '20000000-0000-0000-0005-00000000000a'));
update studio_projects set composition = pg_temp.comp('Dezembro chegou', 500) where id = (select id from ids where k = 'tpl2');
select is((select kind from studio_projects where id = (select id from ids where k = 'tpl2')), 'free', 'mover camada travada converte em criação livre');
select throws_ok($$ select * from studio_export_check((select id from ids where k = 'tpl2')) $$, '42501', 'Criação livre só pode ser exportada após aprovação',
  'criação livre não exporta antes da aprovação');

insert into ids values ('tpl3', studio_create_from_template('61000000-0000-0000-0005-000000000001', '20000000-0000-0000-0005-00000000000a'));
update studio_projects set composition = pg_temp.comp(repeat('x', 31)) where id = (select id from ids where k = 'tpl3');
select is((select kind from studio_projects where id = (select id from ids where k = 'tpl3')), 'free', 'texto acima do limite converte em criação livre');

-- ======================================================== isolamento entre franquias
select pg_temp.act_as('00000000-0000-0000-0005-0000000000c1');
select is((select count(*)::int from studio_projects), 0, 'titular B não vê projetos de A');
update studio_projects set title = 'invadido' where id = (select id from ids where k = 'tpl');
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select isnt((select title from studio_projects where id = (select id from ids where k = 'tpl')), 'invadido', 'titular B não altera projeto de A');
select pg_temp.act_as('00000000-0000-0000-0005-0000000000c1');
select throws_ok($$ select * from studio_export_check((select id from ids where k = 'tpl')) $$, 'P0002', null, 'titular B não exporta projeto de A');
select throws_ok($$ select studio_duplicate((select id from ids where k = 'tpl')) $$, 'P0002', null, 'titular B não duplica projeto de A');
select throws_ok($$ select studio_register_upload('00000000-0000-0000-0005-0000000000b1/a.png', 'image/png', 10, 10, 10) $$, '22023', null,
  'não registra ativo na pasta de outro usuário');

-- ======================================================== criação livre: revisão humana
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
insert into ids values ('free', studio_create_project('Promoção regional', '20000000-0000-0000-0005-00000000000a', pg_temp.comp('Livre')));
select is((select kind || '/' || status from studio_projects where id = (select id from ids where k = 'free')), 'free/draft', 'criação livre nasce como rascunho');
select throws_ok($$ select studio_submit((select id from ids where k = 'tpl')) $$, '22023', null, 'template conforme não vai para revisão');
insert into ids values ('v1', studio_submit((select id from ids where k = 'free')));
select is((select status from studio_projects where id = (select id from ids where k = 'free')), 'in_review', 'envio coloca o projeto em revisão');
select throws_ok($$ update studio_projects set composition = pg_temp.comp('Mudou') where id = (select id from ids where k = 'free') $$, '55000', null,
  'não edita durante a revisão');

reset role;
select ok((select count(*) > 0 from notifications where user_id = '00000000-0000-0000-0005-0000000000a1' and event_key like 'studio_submit:%'), 'revisor é notificado do envio');
set local role authenticated;

select pg_temp.act_as('00000000-0000-0000-0005-0000000000a1', 'aal1');
select throws_ok($$ select studio_review((select id from ids where k = 'free'), (select id from ids where k = 'v1'), 'approved') $$, '42501', null,
  'revisor sem MFA (aal2) não decide');
select pg_temp.act_as('00000000-0000-0000-0005-0000000000d1', 'aal2');
select throws_ok($$ select studio_review((select id from ids where k = 'free'), (select id from ids where k = 'v1'), 'approved') $$, '42501', null,
  'marketing sem studio.review não aprova (delegação explícita)');

select pg_temp.act_as('00000000-0000-0000-0005-0000000000a1', 'aal2');
select is((select count(*)::int from studio_projects where id = (select id from ids where k = 'tpl')), 0, 'revisor não vê rascunho privado');
select is((select count(*)::int from studio_projects where id = (select id from ids where k = 'free')), 1, 'revisor vê o projeto enviado');
select throws_ok($$ select studio_review((select id from ids where k = 'free'), (select id from ids where k = 'v1'), 'changes_requested') $$, '23514', null,
  'pedir ajustes exige nota');
select lives_ok($$ select studio_review((select id from ids where k = 'free'), (select id from ids where k = 'v1'), 'changes_requested', 'Ajuste o texto') $$, 'revisor pede ajustes');

select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select is((select status from studio_projects where id = (select id from ids where k = 'free')), 'changes_requested', 'autor vê ajustes solicitados');
update studio_projects set composition = pg_temp.comp('Livre ajustado') where id = (select id from ids where k = 'free');
insert into ids values ('v2', studio_submit((select id from ids where k = 'free')));

select pg_temp.act_as('00000000-0000-0000-0005-0000000000a1', 'aal2');
select throws_ok($$ select studio_review((select id from ids where k = 'free'), (select id from ids where k = 'v1'), 'approved') $$, '55000', null,
  'não aprova versão desatualizada');
select lives_ok($$ select studio_review((select id from ids where k = 'free'), (select id from ids where k = 'v2'), 'approved') $$, 'revisor aprova a versão 2');

select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select is((select version_id from studio_export_check((select id from ids where k = 'free'))), (select id from ids where k = 'v2'), 'exporta exatamente a versão aprovada');
update studio_projects set composition = pg_temp.comp('Mudança depois da aprovação') where id = (select id from ids where k = 'free');
select is((select status from studio_projects where id = (select id from ids where k = 'free')), 'draft', 'alteração material invalida a aprovação');
select throws_ok($$ select * from studio_export_check((select id from ids where k = 'free')) $$, '42501', null, 'versão alterada não exporta');
update studio_projects set composition = pg_temp.comp('Livre ajustado') where id = (select id from ids where k = 'free');
insert into ids values ('v3', studio_submit((select id from ids where k = 'free')));
select pg_temp.act_as('00000000-0000-0000-0005-0000000000a1', 'aal2');
select lives_ok($$ select studio_review((select id from ids where k = 'free'), (select id from ids where k = 'v3'), 'approved') $$, 'reaprovação após nova revisão');
select lives_ok($$ select studio_revoke((select id from ids where k = 'free'), 'Campanha encerrada') $$, 'revisor revoga a aprovação');
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select throws_ok($$ select * from studio_export_check((select id from ids where k = 'free')) $$, '42501', null, 'revogação bloqueia novas exportações');
select throws_ok($$ update studio_projects set composition = pg_temp.comp('x') where id = (select id from ids where k = 'free') $$, '55000', null,
  'projeto revogado não é editado (duplicar para continuar)');
select ok((select count(*) >= 3 from notifications where user_id = '00000000-0000-0000-0005-0000000000b1' and event_key like 'studio_%'), 'autor é notificado das decisões');
select isnt((select studio_duplicate((select id from ids where k = 'free'))), null, 'autor duplica a criação revogada');

-- Autoaprovação: o superadmin cria, envia e tenta aprovar a própria criação.
select pg_temp.act_as('00000000-0000-0000-0005-0000000000a1', 'aal2');
insert into ids values ('own', studio_create_project('Própria', null, pg_temp.comp('Própria')));
insert into ids values ('ownv', studio_submit((select id from ids where k = 'own')));
select throws_ok($$ select studio_review((select id from ids where k = 'own'), (select id from ids where k = 'ownv'), 'approved') $$, '42501',
  'O autor não pode revisar a própria criação', 'autor não aprova a própria criação');

-- Template arquivado deixa de exportar.
select lives_ok($$ select archive_template('61000000-0000-0000-0005-000000000001') $$, 'template arquivado');
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select throws_ok($$ select * from studio_export_check((select id from ids where k = 'tpl')) $$, '42501', null, 'template arquivado não exporta');

-- ======================================================== revogação de vínculo
reset role;
update memberships set status = 'revoked' where user_id = '00000000-0000-0000-0005-0000000000b1';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select is((select count(*)::int from studio_projects), 0, 'vínculo revogado perde acesso aos próprios projetos');
reset role;
update memberships set status = 'active' where user_id = '00000000-0000-0000-0005-0000000000b1';

-- ======================================================== orçamento e limites (somente servidor)
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select throws_ok($$ select studio_reserve('00000000-0000-0000-0005-0000000000b1', 'generate', 'x', null, null, null) $$, '42501', null,
  'reserva de geração só pelo servidor');
reset role;
set local role service_role;
select throws_like($$ select studio_reserve('00000000-0000-0000-0005-0000000000b1', 'generate', 'x', null, null, null) $$, '%desativada%', 'IA visual desligada recusa geração');
update studio_settings set enabled = true, price_per_image_usd = 0.05, user_daily_generations = 1, monthly_budget_usd = 1;
select throws_like($$ select studio_reserve('00000000-0000-0000-0005-0000000000b1', 'remove_background', 'x', null, null, null) $$, '%não validada%',
  'remoção de fundo bloqueada até validação');
create temp table gen as select studio_reserve('00000000-0000-0000-0005-0000000000b1', 'generate', 'Briefing de teste', null, null, 'c1') as id;
select throws_like($$ select studio_reserve('00000000-0000-0000-0005-0000000000b1', 'generate', 'x', null, null, null) $$, '%Limite diário%', 'limite diário por usuário');
select lives_ok($$ select studio_finalize((select id from gen), 'failed', 0, 100, 'Provedor indisponível', null, null) $$, 'falha do provedor é registrada');
select is((select status || '/' || coalesce(output_asset_id::text, 'sem arquivo') from studio_generations where id = (select id from gen)), 'failed/sem arquivo',
  'geração com falha não cria arquivo');
update studio_settings set user_daily_generations = 10, monthly_budget_usd = 0.04;
select throws_like($$ select studio_reserve('00000000-0000-0000-0005-0000000000c1', 'generate', 'x', null, null, null) $$, '%Orçamento mensal%', 'orçamento mensal respeitado');

-- ======================================================== separação em camadas (custo de N imagens)
update studio_settings set price_per_image_usd = 0.05, monthly_budget_usd = 0.30, user_daily_generations = 10;
select throws_like($$ select studio_reserve('00000000-0000-0000-0005-0000000000c1', 'decompose', 'x', null, null, null, 9) $$, '%inválida%',
  'quantidade de camadas fora da faixa é recusada');
create temp table dec as select studio_reserve('00000000-0000-0000-0005-0000000000c1', 'decompose', '[camadas: 4]', null, null, 'c2', 4) as id;
select is((select estimated_cost_usd::numeric from studio_generations where id = (select id from dec)), 0.20::numeric,
  'separação reserva o custo de todas as camadas (4 × preço)');
select throws_like($$ select studio_reserve('00000000-0000-0000-0005-0000000000c1', 'decompose', 'x', null, null, null, 3) $$, '%Orçamento mensal%',
  'camadas que passariam do orçamento são recusadas antes de chamar o provedor');
select lives_ok($$ select studio_finalize_layers((select id from dec), 'succeeded', 0.20, 100, null, 'p1',
  '[{"ref":"brand:camadas/x/0.png","width":10,"height":10,"index":0}]'::jsonb) $$, 'conclusão grava as camadas');
select is((select status || '/' || jsonb_array_length(output_layers) from studio_generations where id = (select id from dec)), 'succeeded/1',
  'camadas registradas na geração');
select lives_ok($$ select studio_finalize_layers((select id from gen), 'succeeded', 9, 1, null, null, '[]'::jsonb) $$, 'finalizar camadas de outra geração não falha…');
select is((select cost_usd::numeric from studio_generations where id = (select id from gen)), 0::numeric, '…e não altera geração que não é separação');
reset role;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0005-0000000000b1');
select throws_ok($$ select studio_finalize_layers(gen_random_uuid(), 'failed', 0, 1, null, null, null) $$, '42501', null,
  'conclusão da separação só pelo servidor');
select is(studio_can_edit_brand(), false, 'franqueado não grava camadas oficiais');
reset role;

-- ======================================================== reservas órfãs expiram na reserva seguinte
update studio_settings set monthly_budget_usd = 1000, user_daily_generations = 100;
insert into studio_generations(id, user_id, mode, prompt, status, model, estimated_cost_usd, created_at)
values ('00000000-0000-0000-0005-0000000000e1', '00000000-0000-0000-0005-0000000000c1', 'decompose', 'órfã', 'reserved', 'm', 0.2, now() - interval '20 minutes'),
       ('00000000-0000-0000-0005-0000000000e2', '00000000-0000-0000-0005-0000000000c1', 'generate', 'em curso', 'reserved', 'm', 0.05, now() - interval '1 minute');
select studio_reserve('00000000-0000-0000-0005-0000000000c1', 'generate', 'x', null, null, 'c3');
select is((select status || '/' || error from studio_generations where id = '00000000-0000-0000-0005-0000000000e1'), 'failed/Reserva expirada',
  'reserva órfã com mais de 15 min expira na reserva seguinte (sai do orçamento)');
select is((select status from studio_generations where id = '00000000-0000-0000-0005-0000000000e2'), 'reserved',
  'reserva recente (trabalho em curso) não é expirada');

select * from finish();
rollback;
