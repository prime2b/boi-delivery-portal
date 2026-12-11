-- P7 · Sugestões: canal privado autor ↔ franqueadora, campos internos escondidos, transições com justificativa,
-- notificações ao autor e à equipe, isolamento (inclusive dentro da mesma franquia) e revogação.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0007-0000000000a1', 'p7.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0007-0000000000a2', 'p7.gestor@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0007-0000000000a3', 'p7.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0007-0000000000b1', 'p7.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0007-0000000000b2', 'p7.equipe.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0007-0000000000c1', 'p7.titular.b@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0007-00000000000a', 'P7 A'), ('20000000-0000-0000-0007-00000000000b', 'P7 B');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0007-0000000000a1', '00000000-0000-0000-0007-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0007-0000000000a2', '00000000-0000-0000-0007-0000000000a2', null, (select id from roles where key = 'gestor'), 'active'),
  ('30000000-0000-0000-0007-0000000000a3', '00000000-0000-0000-0007-0000000000a3', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0007-0000000000b1', '00000000-0000-0000-0007-0000000000b1', '20000000-0000-0000-0007-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0007-0000000000b2', '00000000-0000-0000-0007-0000000000b2', '20000000-0000-0000-0007-00000000000a', (select id from roles where key = 'equipe'), 'active'),
  ('30000000-0000-0000-0007-0000000000c1', '00000000-0000-0000-0007-0000000000c1', '20000000-0000-0000-0007-00000000000b', (select id from roles where key = 'titular'), 'active');

select is((select count(*)::int from role_permissions rp join roles r on r.id = rp.role_id where rp.permission_key = 'suggestions.manage'), 2,
  'só superadmin e gestor triam sugestões');

set local role authenticated;

-- ======================================================== envio
select pg_temp.act_as('00000000-0000-0000-0007-0000000000b2');
select throws_ok($$ select submit_suggestion('20000000-0000-0000-0007-00000000000b', (select id from suggestion_categories where name = 'Outros'), 'Ideia de outra franquia', 'Descrição longa o suficiente') $$,
  '42501', null, 'não envia sugestão por franquia sem vínculo');
select throws_ok($$ insert into suggestions (franchise_id, author_id, category_id, title, description) values
  ('20000000-0000-0000-0007-00000000000a', '00000000-0000-0000-0007-0000000000b2', (select id from suggestion_categories where name = 'Outros'), 'Direto', 'Sem passar pela RPC') $$,
  '42501', null, 'inserção direta na tabela é recusada');
create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
insert into ids select 's1', submit_suggestion('20000000-0000-0000-0007-00000000000a', (select id from suggestion_categories where name = 'Produto e cardápio'),
  'Kit churrasco de fim de ano', 'Montar um kit com cortes, carvão e sal grosso para dezembro.');
select is((select status from suggestions where id = (select id from ids where k = 's1')), 'recebida', 'sugestão nasce recebida');
select throws_ok($$ select priority from suggestions $$, '42501', null, 'autor não lê a prioridade interna');
select throws_ok($$ select assignee_id from suggestions $$, '42501', null, 'autor não lê o responsável interno');
select throws_ok($$ select * from admin_suggestions() $$, '42501', null, 'franqueado não acessa a fila administrativa');
select throws_ok($$ select change_suggestion_status((select id from ids where k = 's1'), 'concluida', 'Eu mesmo aprovo') $$, '42501', null,
  'autor não muda o status da própria sugestão');

-- notificação à equipe que tria (sem responsável: todos com suggestions.manage)
reset role;
select is((select count(*)::int from notifications where event_key = 'suggestion:' || (select id from ids where k = 's1') || ':created'
  and user_id in ('00000000-0000-0000-0007-0000000000a1', '00000000-0000-0000-0007-0000000000a2', '00000000-0000-0000-0007-0000000000a3')), 2,
  'nova sugestão notifica superadmin e gestor (não o marketing)');
set local role authenticated;

-- ======================================================== isolamento
select pg_temp.act_as('00000000-0000-0000-0007-0000000000b1');
select is((select count(*)::int from suggestions), 0, 'titular da mesma franquia não vê sugestão do colaborador');
select throws_ok($$ select reply_suggestion((select id from ids where k = 's1'), 'Intromissão') $$, '42501', null, 'titular não responde sugestão alheia');
select pg_temp.act_as('00000000-0000-0000-0007-0000000000c1');
select is((select count(*)::int from suggestions), 0, 'outra franquia não vê a sugestão');
select is((select count(*)::int from suggestion_events), 0, 'outra franquia não vê o histórico');
select pg_temp.act_as('00000000-0000-0000-0007-0000000000a3', 'aal2');
select is((select count(*)::int from suggestions), 0, 'marketing (sem suggestions.manage) não vê sugestões');

-- ======================================================== triagem
select pg_temp.act_as('00000000-0000-0000-0007-0000000000a2', 'aal2');
select is((select count(*)::int from admin_suggestions() where id = (select id from ids where k = 's1')), 1, 'gestor vê a sugestão na fila');
select throws_ok($$ select assign_suggestion((select id from ids where k = 's1'), '00000000-0000-0000-0007-0000000000a3') $$, '22023', null,
  'responsável precisa triar sugestões');
select lives_ok($$ select assign_suggestion((select id from ids where k = 's1'), '00000000-0000-0000-0007-0000000000a1') $$, 'gestor atribui ao superadmin');
select lives_ok($$ select set_suggestion_priority((select id from ids where k = 's1'), 'alta') $$, 'gestor define prioridade');
select throws_ok($$ select set_suggestion_priority((select id from ids where k = 's1'), 'urgente') $$, '22023', null, 'prioridade inválida recusada');
select is((select priority from admin_suggestion_internal((select id from ids where k = 's1'))), 'alta', 'prioridade gravada');
select throws_ok($$ select change_suggestion_status((select id from ids where k = 's1'), 'em_analise', '') $$, '22023', 'Informe a justificativa',
  'mudança de status exige justificativa');
select lives_ok($$ select change_suggestion_status((select id from ids where k = 's1'), 'em_analise', 'Vamos avaliar com compras e marketing.') $$, 'status em análise');
select throws_ok($$ select change_suggestion_status((select id from ids where k = 's1'), 'em_analise', 'De novo, mesmo status.') $$, '22023', null,
  'mesmo status recusado');
select lives_ok($$ select reply_suggestion((select id from ids where k = 's1'), 'Fornecedor de carvão precisa ser homologado.', true) $$, 'nota interna');
select lives_ok($$ select reply_suggestion((select id from ids where k = 's1'), 'Obrigado! Qual seria o preço-alvo do kit?') $$, 'resposta ao autor');
select is((select count(*)::int from notifications where user_id = '00000000-0000-0000-0007-0000000000a1'
  and event_key like 'suggestion:' || (select id from ids where k = 's1') || ':assigned:%'), 0, 'gestor não lê notificação do superadmin (RLS)');

reset role;
select is((select count(*)::int from notifications where user_id = '00000000-0000-0000-0007-0000000000a1'
  and event_key like 'suggestion:' || (select id from ids where k = 's1') || ':assigned:%'), 1, 'atribuição notifica o responsável');
select is((select count(*)::int from notifications where user_id = '00000000-0000-0000-0007-0000000000b2'
  and event_key like 'suggestion:' || (select id from ids where k = 's1') || ':%'), 2, 'autor notificado da mudança de status e da resposta (não da nota interna)');
select is((select body from notifications where user_id = '00000000-0000-0000-0007-0000000000b2'
  and event_key like 'suggestion:' || (select id from ids where k = 's1') || ':status:%'), 'Vamos avaliar com compras e marketing.', 'a justificativa vai na notificação');
set local role authenticated;

-- ======================================================== visão do autor
select pg_temp.act_as('00000000-0000-0000-0007-0000000000b2');
select is((select status from suggestions where id = (select id from ids where k = 's1')), 'em_analise', 'autor vê o novo status');
select is((select count(*)::int from suggestion_messages), 1, 'autor vê a resposta e não a nota interna');
select is((select count(*)::int from suggestion_events where internal), 0, 'autor não vê eventos internos (atribuição e prioridade)');
select is((select data->>'justificativa' from suggestion_events where event = 'status'), 'Vamos avaliar com compras e marketing.', 'autor vê a justificativa');
select throws_ok($$ select reply_suggestion((select id from ids where k = 's1'), 'Interno?', true) $$, '42501', null, 'autor não cria nota interna');
select lives_ok($$ select reply_suggestion((select id from ids where k = 's1'), 'Algo entre R$ 150 e R$ 180.') $$, 'autor complementa');
reset role;
select is((select count(*)::int from notifications where event_key like 'suggestion:' || (select id from ids where k = 's1') || ':complement:%'), 1,
  'complemento notifica só o responsável atribuído');
set local role authenticated;

-- ======================================================== encerramento
select pg_temp.act_as('00000000-0000-0000-0007-0000000000a1', 'aal2');
select lives_ok($$ select change_suggestion_status((select id from ids where k = 's1'), 'nao_aprovada', 'Não cabe na logística deste ano.') $$, 'superadmin encerra');
select pg_temp.act_as('00000000-0000-0000-0007-0000000000b2');
select throws_ok($$ select reply_suggestion((select id from ids where k = 's1'), 'Mas e se...') $$, '22023', null, 'autor não complementa sugestão encerrada');
select is((select count(*)::int from suggestion_events where event = 'status'), 2, 'histórico com duas mudanças de status');

-- ======================================================== anexos e Storage
select pg_temp.act_as('00000000-0000-0000-0007-0000000000b1');
select throws_ok($$ select add_suggestion_attachment((select id from ids where k = 's1'), (select id from ids where k = 's1') || '/x/a.pdf', 'a.pdf', 'application/pdf', 10) $$,
  '42501', null, 'titular não anexa em sugestão alheia');
reset role;
insert into storage.objects (bucket_id, name, owner) values ('suggestions', (select id from ids where k = 's1') || '/x/a.pdf', '00000000-0000-0000-0007-0000000000a1');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0007-0000000000a1', 'aal2');
select lives_ok($$ select add_suggestion_attachment((select id from ids where k = 's1'), (select id from ids where k = 's1') || '/x/a.pdf', 'a.pdf', 'application/pdf', 10) $$,
  'franqueadora anexa arquivo');
select pg_temp.act_as('00000000-0000-0000-0007-0000000000b2');
select is((select count(*)::int from storage.objects where bucket_id = 'suggestions'), 1, 'autor lê o anexo no Storage');
select pg_temp.act_as('00000000-0000-0000-0007-0000000000c1');
select is((select count(*)::int from storage.objects where bucket_id = 'suggestions'), 0, 'outra franquia não lê o anexo no Storage');

-- ======================================================== revogação
reset role;
update memberships set status = 'revoked', revoked_at = now() where id = '30000000-0000-0000-0007-0000000000b2';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0007-0000000000b2');
select is((select count(*)::int from suggestions), 0, 'vínculo revogado perde acesso às próprias sugestões');
select is((select count(*)::int from storage.objects where bucket_id = 'suggestions'), 0, 'vínculo revogado perde acesso ao anexo');

-- ======================================================== categorias
select throws_ok($$ insert into suggestion_categories (name) values ('Hackeada') $$, '42501', null, 'franqueado não cria categoria');
select pg_temp.act_as('00000000-0000-0000-0007-0000000000a2', 'aal2');
select lives_ok($$ insert into suggestion_categories (name) values ('Sustentabilidade') $$, 'gestor cria categoria');

select * from finish();
rollback;
