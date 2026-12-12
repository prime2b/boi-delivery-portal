-- P8 · Automação editorial: configuração protegida, tarefas únicas por janela, claim com lease, retentativas com backoff,
-- orçamento atômico, cancelamento ao desligar, saída sempre em revisão e aprovação humana de campanha gerada.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0008-0000000000a1', 'p8.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0008-0000000000a3', 'p8.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0008-0000000000b1', 'p8.titular@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0008-00000000000a', 'P8 A');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0008-0000000000a1', '00000000-0000-0000-0008-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0008-0000000000a3', '00000000-0000-0000-0008-0000000000a3', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0008-0000000000b1', '00000000-0000-0000-0008-0000000000b1', '20000000-0000-0000-0008-00000000000a', (select id from roles where key = 'titular'), 'active');
-- Base local pode ter tarefas de outras suítes: isola as deste teste.
update generation_jobs set status = 'cancelled' where status in ('queued', 'running');

select is((select array_agg(r.key order by r.key) from role_permissions rp join roles r on r.id = rp.role_id where rp.permission_key = 'editorial.automate'),
  array['superadmin'], 'editorial.automate: só superadmin por padrão');
select is((select count(*)::int from editorial_configs where enabled), 0, 'automação nasce desligada nos dois módulos');
select is((select count(*)::int from cron.job where jobname = 'editorial-tick'), 1, 'agendador a cada minuto');

set local role authenticated;

-- ======================================================== configuração
select pg_temp.act_as('00000000-0000-0000-0008-0000000000b1');
select is((select count(*)::int from editorial_configs), 0, 'franqueado não lê a configuração');
select is((select count(*)::int from generation_jobs), 0, 'franqueado não lê as tarefas');
select throws_ok($$ select editorial_request_job('feed_post') $$, '42501', null, 'franqueado não gera rascunho');

select pg_temp.act_as('00000000-0000-0000-0008-0000000000a3', 'aal2');
select is((select count(*)::int from editorial_configs), 2, 'marketing lê as configurações');
update editorial_configs set enabled = true where kind = 'feed_post';
select is((select enabled from editorial_configs where kind = 'feed_post'), false, 'marketing não liga a automação (RLS)');
select throws_ok($$ select editorial_request_job('feed_post') $$, 'P0001', 'A automação está desligada', 'automação desligada recusa gerar agora');

select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal1');
update editorial_configs set enabled = true where kind = 'feed_post';
select is((select count(*)::int from editorial_configs), 0, 'superadmin sem MFA não lê nem altera a configuração');
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal2');
select throws_ok($$ update editorial_configs set enabled = true where kind = 'feed_post' $$, '22023', 'Defina a audiência antes de ligar', 'não liga sem audiência');
select throws_ok($$ update editorial_configs set themes = array['x'] where kind = 'feed_post' $$, '22023', null, 'tema curto demais é recusado');
select throws_ok($$ update editorial_configs set audience = '[{"kind":"franchise"}]' where kind = 'feed_post' $$, '23514', null, 'audiência malformada é recusada');
select throws_ok($$ update editorial_configs set template_ids = array['50000000-0000-0000-0008-000000000001'::uuid] where kind = 'marketing_campaign' $$, '22023',
  'Use somente templates oficiais publicados', 'template inexistente ou não publicado é recusado');
select lives_ok($$ update editorial_configs set enabled = true, audience = '[{"kind":"all"}]', weekly_limit = 21, monthly_budget_usd = 1,
  weekdays = array[0,1,2,3,4,5,6] where kind in ('feed_post', 'marketing_campaign') $$, 'superadmin com MFA liga com audiência e orçamento');
select is((select updated_by from editorial_configs where kind = 'feed_post'), '00000000-0000-0000-0008-0000000000a1'::uuid, 'quem alterou fica registrado');

-- ======================================================== gerar agora
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a3', 'aal2');
create temp table j (k text primary key, id uuid);
grant all on j to authenticated, service_role;
insert into j values ('m1', editorial_request_job('feed_post'));
select is((select status || '/' || trigger from generation_jobs where id = (select id from j where k = 'm1')), 'queued/manual', 'pedido manual vira tarefa na fila');
select throws_ok($$ select editorial_request_job('feed_post') $$, 'P0001', 'Já existe um rascunho sendo gerado. Aguarde terminar.', 'clique duplo não duplica a tarefa');
select throws_ok($$ select editorial_claim() $$, '42501', null, 'painel não executa o worker');

-- ======================================================== agendamento idempotente
reset role;
update editorial_configs set run_time = ((now() at time zone 'America/Sao_Paulo')::time - interval '1 minute') where kind = 'marketing_campaign';
select is(authz.editorial_enqueue_due() >= 1, true, 'janela do dia cria a tarefa agendada');
select is(authz.editorial_enqueue_due(), 0, 'segundo disparo na mesma janela não cria outra');
select is((select count(*)::int from generation_jobs where kind = 'marketing_campaign' and trigger = 'schedule' and status = 'queued'), 1, 'uma tarefa por janela');
insert into j select 's1', id from generation_jobs where kind = 'marketing_campaign' and trigger = 'schedule' and status = 'queued';
select throws_ok($$ insert into generation_jobs(kind, trigger, window_key, config_snapshot) select kind, 'schedule', window_key, '{}' from generation_jobs where id = (select id from j where k = 's1') $$,
  '23505', null, 'chave única por configuração + janela');

-- ======================================================== claim, retentativas e orçamento (service_role)
-- Deixa só a tarefa manual do feed elegível agora.
update generation_jobs set next_attempt_at = now() + interval '1 hour' where id = (select id from j where k = 's1');
set local role service_role;
select is((select id from editorial_claim()), (select id from j where k = 'm1'), 'claim pega a tarefa da fila');
select is((select status || '/' || attempts from generation_jobs where id = (select id from j where k = 'm1')), 'running/1', 'em execução, tentativa 1, com lease');
select is((select count(*)::int from editorial_claim()), 0, 'tarefa em execução com lease válido não é pega de novo');
select throws_ok($$ select editorial_reserve((select id from j where k = 'm1'), 5, 'gpt-teste') $$, 'P0001', 'Orçamento mensal da automação atingido',
  'orçamento recusa antes de chamar o provedor');
insert into j values ('a1', editorial_reserve((select id from j where k = 'm1'), 0.01, 'gpt-teste'));
select is(editorial_fail((select id from j where k = 'm1'), (select id from j where k = 'a1'), 'Provedor respondeu 503', true), 'retry', 'falha transitória volta para a fila');
select is((select status from generation_jobs where id = (select id from j where k = 'm1')), 'queued', 'na fila com backoff');
select is((select next_attempt_at > now() from generation_jobs where id = (select id from j where k = 'm1')), true, 'próxima tentativa no futuro (backoff)');
select is((select cost_usd from generation_attempts where id = (select id from j where k = 'a1')), 0::numeric, 'falha sem cobrança registrada não custa');
reset role;
update generation_jobs set next_attempt_at = now() where id = (select id from j where k = 'm1');
set local role service_role;
select editorial_claim();
select is(editorial_fail((select id from j where k = 'm1'), null, 'Tempo esgotado', true), 'retry', 'segunda falha transitória ainda tenta');
reset role;
update generation_jobs set next_attempt_at = now() where id = (select id from j where k = 'm1');
set local role service_role;
select editorial_claim();
select is(editorial_fail((select id from j where k = 'm1'), null, 'Provedor respondeu 503', true), 'failed', 'terceira falha é terminal');
select is((select status || '/' || attempts || '/' || error from generation_jobs where id = (select id from j where k = 'm1')), 'failed/3/Provedor respondeu 503',
  'falha terminal visível com o erro');
select is((select count(*)::int from feed_posts where generation_job_id = (select id from j where k = 'm1')), 0, 'falha não cria rascunho nem placeholder');

-- Lease vencido (worker caiu) é recuperado; reserva órfã deixa de contar.
reset role;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a3', 'aal2');
select lives_ok($$ select editorial_retry_job((select id from j where k = 'm1')) $$, 'retry manual de tarefa com falha');
reset role;
set local role service_role;
select editorial_claim();
insert into j values ('a2', editorial_reserve((select id from j where k = 'm1'), 0.01, 'gpt-teste'));
reset role;
update generation_jobs set lease_until = now() - interval '1 second' where id = (select id from j where k = 'm1');
set local role service_role;
select is((select attempts from editorial_claim()), 2, 'lease vencido: a tarefa é retomada como nova tentativa');
select is((select status from generation_attempts where id = (select id from j where k = 'a2')), 'failed', 'reserva da tentativa interrompida é liberada');

-- ======================================================== conclusão: rascunho em revisão, idempotente
insert into j values ('a3', editorial_reserve((select id from j where k = 'm1'), 0.01, 'gpt-teste'));
insert into j values ('p1', editorial_complete_text((select id from j where k = 'm1'), (select id from j where k = 'a3'),
  '{"title":"Cuidados no balcão","body":"Mantenha o balcão organizado e a vitrine limpa durante todo o expediente.","category":"boas_praticas","cta_route":"/portal/ensina","cta_label":"Ver cursos"}',
  500, 300, 0.0009, 'gpt-teste', 1200, 'resp_1', 'p8-v1'));
select is((select status || '/' || origin from feed_posts where id = (select id from j where k = 'p1')), 'in_review/ia', 'rascunho do feed entra em revisão, origem IA');
select is((select count(*)::int from content_audiences where content_type = 'feed_post' and content_id = (select id from j where k = 'p1')), 1, 'audiência da configuração aplicada');
select is((select published_version_id from feed_posts where id = (select id from j where k = 'p1')), null, 'nada publicado');
select is((select status from generation_jobs where id = (select id from j where k = 'm1')), 'succeeded', 'tarefa concluída');
select is((select cost_usd from generation_jobs where id = (select id from j where k = 'm1')), 0.0009::numeric, 'custo real registrado na tarefa');
select throws_ok($$ select editorial_complete_text((select id from j where k = 'm1'), null, '{"title":"x","body":"y"}', 0, 0, 0, 'm', 0, null, 'p8-v1') $$,
  '22023', null, 'segunda conclusão não duplica o rascunho');
select throws_ok($$ insert into feed_posts(status, generation_job_id) values ('draft', (select id from j where k = 'm1')) $$, '23505', null, 'um rascunho por tarefa');
select is((select count(*)::int from notifications where event_key = 'editorial:' || (select id from j where k = 'm1')), 1, 'revisor notificado');

reset role;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0008-0000000000b1');
select is((select count(*)::int from feed_posts where id = (select id from j where k = 'p1')), 0, 'conteúdo em revisão não chega ao portal');

-- Aprovação humana e edição posterior (fluxo do P2 vale para o gerado).
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal2');
select lives_ok($$ select review_feed_post((select id from j where k = 'p1'), 'approved') $$, 'humano aprova a versão gerada');
select lives_ok($$ select save_feed_draft((select id from j where k = 'p1'), 'Cuidados no balcão (ajustado)', 'Texto revisado pela equipe de marketing.', 'boas_praticas', null, null, false) $$, 'edição cria nova versão');
select is((select approved_version_id from feed_posts where id = (select id from j where k = 'p1')), null, 'edição invalida a aprovação');

-- ======================================================== desligar cancela pendentes; em execução não publica
reset role;
update generation_jobs set next_attempt_at = now() where id = (select id from j where k = 's1');
set local role service_role;
select is((select id from editorial_claim()), (select id from j where k = 's1'), 'claim da tarefa agendada de marketing');
reset role;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal2');
update editorial_configs set enabled = false where kind = 'marketing_campaign';
select is((select cancel_requested from generation_jobs where id = (select id from j where k = 's1')), true, 'desligar pede cancelamento da tarefa em execução');
reset role;
set local role service_role;
select is(editorial_complete_text((select id from j where k = 's1'), null, '{"title":"Campanha","concept":"c"}', 1, 1, 0.0001, 'gpt-teste', 10, null, 'p8-v1'), null,
  'tarefa cancelada não cria campanha');
select is((select status from generation_jobs where id = (select id from j where k = 's1')), 'cancelled', 'tarefa cancelada');
reset role;
insert into generation_jobs(kind, trigger, window_key, config_snapshot) values ('feed_post', 'manual', 'manual:teste-desligar', '{}');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal2');
update editorial_configs set enabled = false where kind = 'feed_post';
select is((select status from generation_jobs where window_key = 'manual:teste-desligar'), 'cancelled', 'desligar cancela a tarefa pendente');
reset role;
select is(authz.editorial_enqueue_due(), 0, 'desligada, não agenda');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal2');

-- ======================================================== campanha gerada: aprovação humana da versão
update editorial_configs set enabled = true where kind = 'marketing_campaign';
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a3', 'aal2');
insert into j values ('m3', editorial_request_job('marketing_campaign'));
reset role;
set local role service_role;
select editorial_claim();
insert into j values ('c1', editorial_complete_text((select id from j where k = 'm3'), null,
  '{"title":"Churrasco de domingo","concept":"Kits para o fim de semana","objective":"Lembrar o cliente do kit","briefing":"Fotos de cortes, tom acolhedor","caption":"Seu domingo pede churrasco.","cta":"Peça pelo app"}',
  600, 400, 0.001, 'gpt-teste', 1500, null, 'p8-v1'));
select is((select status || '/' || origin || '/' || review_status from campaigns where id = (select id from j where k = 'c1')), 'draft/ia/in_review', 'campanha gerada: rascunho em revisão');
reset role;
insert into campaign_assets(campaign_id, title, storage_path, file_name, mime, size_bytes)
values ((select id from j where k = 'c1'), 'Peça', (select id from j where k = 'c1') || '/x/peca.png', 'peca.png', 'image/png', 10);

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal2');
select throws_ok($$ select publish_campaign((select id from j where k = 'c1')) $$, '22023', null, 'campanha gerada não publica sem aprovação humana');
select throws_ok($$ insert into campaigns(title, audience_type, origin) values ('Falsa IA', 'B2C', 'ia') $$, '42501', null, 'painel não cria campanha com origem IA');
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a3', 'aal2');
select throws_ok($$ select review_campaign((select id from j where k = 'c1'), 'approved') $$, '42501', null, 'marketing sem content.approve não aprova');
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a1', 'aal2');
select throws_ok($$ select review_campaign((select id from j where k = 'c1'), 'changes_requested') $$, '22023', 'Informe o motivo', 'pedir ajustes exige motivo');
select lives_ok($$ select review_campaign((select id from j where k = 'c1'), 'approved') $$, 'humano aprova a versão da campanha');
select lives_ok($$ select publish_campaign((select id from j where k = 'c1')) $$, 'versão aprovada publica');
select is((select status from campaigns where id = (select id from j where k = 'c1')), 'published', 'publicada');
update campaigns set captions = 'Legenda alterada depois da aprovação.' where id = (select id from j where k = 'c1');
select is((select status || '/' || review_status from campaigns where id = (select id from j where k = 'c1')), 'draft/in_review', 'edição material tira do ar e volta para revisão');
select throws_ok($$ select publish_campaign((select id from j where k = 'c1')) $$, '22023', null, 'versão alterada precisa de nova aprovação');
select lives_ok($$ select review_campaign((select id from j where k = 'c1'), 'approved') $$, 'nova aprovação');
reset role;
insert into campaign_assets(campaign_id, title, storage_path, file_name, mime, size_bytes)
values ((select id from j where k = 'c1'), 'Peça extra', (select id from j where k = 'c1') || '/x/extra.png', 'extra.png', 'image/png', 10);
select is((select review_status from campaigns where id = (select id from j where k = 'c1')), 'in_review', 'nova peça também invalida a aprovação');

-- ======================================================== painel
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0008-0000000000a3', 'aal2');
select is(editorial_month_spend('feed_post') >= 0.0009, true, 'gasto do mês visível ao marketing');
select is((select count(*)::int from generation_attempts where job_id = (select id from j where k = 'm1')), 3, 'tentativas com custo registradas (falha, interrompida, sucesso)');
select pg_temp.act_as('00000000-0000-0000-0008-0000000000b1');
select throws_ok($$ select editorial_month_spend('feed_post') $$, '42501', null, 'franqueado não lê custos');

select * from finish();
rollback;
