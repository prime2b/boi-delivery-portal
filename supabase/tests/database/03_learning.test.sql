-- P3 · Boi Ensina e Onboarding: visibilidade, gabarito protegido, tentativas, certificado, relatórios,
-- jornada com evidência validada, integração derivada e versões preservadas.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0003-0000000000a1', 'p3.trein@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0003-0000000000a2', 'p3.gestor@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0003-0000000000b1', 'p3.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0003-0000000000b2', 'p3.equipe.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0003-0000000000c1', 'p3.titular.b@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0003-00000000000a', 'P3 A'), ('20000000-0000-0000-0003-00000000000b', 'P3 B');
insert into memberships (user_id, franchise_id, role_id, status) values
  ('00000000-0000-0000-0003-0000000000a1', null, (select id from roles where key = 'treinamento'), 'active'),
  ('00000000-0000-0000-0003-0000000000a2', null, (select id from roles where key = 'gestor'), 'active'),
  ('00000000-0000-0000-0003-0000000000b1', '20000000-0000-0000-0003-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('00000000-0000-0000-0003-0000000000b2', '20000000-0000-0000-0003-00000000000a', (select id from roles where key = 'equipe'), 'active'),
  ('00000000-0000-0000-0003-0000000000c1', '20000000-0000-0000-0003-00000000000b', (select id from roles where key = 'titular'), 'active');
insert into storage.objects (bucket_id, name) values ('onboarding', 'placeholder');

set local role authenticated;

-- ======================================================== BOI ENSINA
select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select throws_ok($$ insert into courses (title) values ('hack') $$, '42501', null, 'franqueado não cria curso');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000a1', 'aal2'); -- treinamento
insert into courses (id, title, required) values ('60000000-0000-0000-0003-000000000001', 'Prospecção', true);
insert into course_modules (id, course_id, title, position) values ('61000000-0000-0000-0003-000000000001', '60000000-0000-0000-0003-000000000001', 'Módulo 1', 1);
insert into lessons (id, course_id, module_id, title, position) values
  ('62000000-0000-0000-0003-000000000001', '60000000-0000-0000-0003-000000000001', '61000000-0000-0000-0003-000000000001', 'Aula 1', 1),
  ('62000000-0000-0000-0003-000000000002', '60000000-0000-0000-0003-000000000001', '61000000-0000-0000-0003-000000000001', 'Aula 2', 2);
select throws_ok($$ select set_course_status('60000000-0000-0000-0003-000000000001', 'published') $$, '22023', null, 'publicar curso sem audiência é recusado');
insert into content_audiences (content_type, content_id, kind, target_id) values ('course', '60000000-0000-0000-0003-000000000001', 'franchise', '20000000-0000-0000-0003-00000000000a');
select lives_ok($$ select set_course_status('60000000-0000-0000-0003-000000000001', 'published') $$, 'treinamento publica curso para a franquia A');
select lives_ok($$ select save_assessment('60000000-0000-0000-0003-000000000001', 'Prova', 50, 2,
  '[{"prompt":"Pergunta 1?","options":["A","B"],"correct":1},{"prompt":"Pergunta 2?","options":["A","B","C"],"correct":2}]'::jsonb) $$, 'treinamento publica avaliação v1');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000c1');
select is((select count(*)::int from courses where id = '60000000-0000-0000-0003-000000000001'), 0, 'franquia B não vê o curso');
select throws_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000001', 10, true) $$, '42501', null, 'franquia B não registra progresso');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select is((select count(*)::int from lessons where course_id = '60000000-0000-0000-0003-000000000001'), 2, 'titular A vê as aulas');
select throws_ok($$ select correct_index from assessment_questions $$, '42501', null, 'gabarito (correct_index) não é legível pelo aluno');
select throws_ok($$ select answers from assessment_attempts $$, '42501', null, 'respostas brutas não são legíveis');
select throws_ok($$ select * from assessment_answer_key((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001')) $$, '42501', null, 'aluno não acessa o gabarito pela RPC');
select throws_ok($$ select * from submit_assessment((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'), array[1,2]) $$, '22023', null, 'avaliação exige aulas concluídas');
select lives_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000001', 120, true) $$, 'aula 1 concluída');
select lives_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000002', 60, true) $$, 'aula 2 concluída');
select lives_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000001', 5, false) $$, 'progresso não regride');
select is((select seconds_watched from lesson_progress where lesson_id = '62000000-0000-0000-0003-000000000001' and user_id = '00000000-0000-0000-0003-0000000000b1'), 120, 'segundos assistidos mantidos (monótono)');
select results_eq($$ select score, passed, attempts_used from submit_assessment((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'), array[0,0]) $$,
  $$ values (0, false, 1) $$, 'tentativa 1: nota 0, reprovado');
select results_eq($$ select score, passed from submit_assessment((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'), array[1,0]) $$,
  $$ values (50, true) $$, 'tentativa 2: nota 50 (mínimo), aprovado');
select is((select count(*)::int from certificates where user_id = '00000000-0000-0000-0003-0000000000b1'), 1, 'certificado emitido');
select ok(exists (select 1 from notifications where title = 'Certificado emitido: Prospecção'), 'titular notificado do certificado');
select throws_ok($$ select * from submit_assessment((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'), array[1,2]) $$, '22023', null, 'nova tentativa após certificado é recusada');

-- colaborador reprova até o limite
select pg_temp.act_as('00000000-0000-0000-0003-0000000000b2');
select lives_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000001', 1, true) $$, 'colaborador conclui aula 1');
select lives_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000002', 1, true) $$, 'colaborador conclui aula 2');
select lives_ok($$ select * from submit_assessment((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'), array[0,0]) $$, 'colaborador tentativa 1');
select lives_ok($$ select * from submit_assessment((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'), array[0,0]) $$, 'colaborador tentativa 2');
select throws_ok($$ select * from submit_assessment((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'), array[1,2]) $$, '22023', null, 'limite de tentativas respeitado');
select is((select count(*)::int from certificates where user_id = '00000000-0000-0000-0003-0000000000b1'), 0, 'colaborador não vê certificado do titular');

-- relatórios por papel
select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select is((select count(*)::int from lesson_progress where user_id = '00000000-0000-0000-0003-0000000000b2'), 2, 'titular vê progresso da própria equipe');
select is((select count(*)::int from course_progress_report('60000000-0000-0000-0003-000000000001')), 2, 'relatório do titular: 2 pessoas da franquia A');
select pg_temp.act_as('00000000-0000-0000-0003-0000000000c1');
select is((select count(*)::int from lesson_progress where user_id in ('00000000-0000-0000-0003-0000000000b1', '00000000-0000-0000-0003-0000000000b2')), 0, 'titular B não vê histórico da franquia A');
select is((select count(*)::int from certificates where user_id = '00000000-0000-0000-0003-0000000000b1'), 0, 'titular B não vê certificado de A');
select is((select count(*)::int from course_progress_report('60000000-0000-0000-0003-000000000001')), 0, 'relatório para titular B vem vazio');
select pg_temp.act_as('00000000-0000-0000-0003-0000000000a1', 'aal2');
select is((select count(*)::int from course_progress_report('60000000-0000-0000-0003-000000000001') where certificate_code is not null), 1, 'treinamento vê o certificado no relatório');
select is((select count(*)::int from assessment_answer_key((select id from assessments where course_id = '60000000-0000-0000-0003-000000000001'))), 2, 'treinamento lê o gabarito pela RPC');

-- pré-requisito e curso sem avaliação
insert into courses (id, title) values ('60000000-0000-0000-0003-000000000002', 'Avançado');
insert into course_modules (id, course_id, title) values ('61000000-0000-0000-0003-000000000002', '60000000-0000-0000-0003-000000000002', 'Módulo único');
insert into lessons (id, course_id, module_id, title) values ('62000000-0000-0000-0003-000000000003', '60000000-0000-0000-0003-000000000002', '61000000-0000-0000-0003-000000000002', 'Única');
insert into course_prerequisites (course_id, requires_course_id) values ('60000000-0000-0000-0003-000000000002', '60000000-0000-0000-0003-000000000001');
insert into content_audiences (content_type, content_id, kind) values ('course', '60000000-0000-0000-0003-000000000002', 'all');
select lives_ok($$ select set_course_status('60000000-0000-0000-0003-000000000002', 'published') $$, 'curso avançado publicado');
select pg_temp.act_as('00000000-0000-0000-0003-0000000000b2');
select throws_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000003', 1, true) $$, '42501', null, 'pré-requisito não cumprido bloqueia o curso');
select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select lives_ok($$ select save_lesson_progress('62000000-0000-0000-0003-000000000003', 1, true) $$, 'titular com pré-requisito conclui a aula única');
select is((select count(*)::int from certificates where course_id = '60000000-0000-0000-0003-000000000002'), 1, 'curso sem avaliação emite certificado na última aula');
select is((select course from verify_certificate((select code from certificates where course_id = '60000000-0000-0000-0003-000000000002'))), 'Avançado', 'verificação do certificado por código');

-- ======================================================== ONBOARDING
reset role;
insert into documents (id, title, status) values ('30000000-0000-0000-0003-000000000001', 'Manual P3', 'draft');
insert into storage.objects (bucket_id, name) values ('documents', '30000000-0000-0000-0003-000000000001/v/m.pdf');
insert into document_versions (id, document_id, version, storage_path, file_name, mime, size_bytes) values ('31000000-0000-0000-0003-000000000001', '30000000-0000-0000-0003-000000000001', 1, '30000000-0000-0000-0003-000000000001/v/m.pdf', 'm.pdf', 'application/pdf', 10);
update documents set status = 'published', current_version_id = '31000000-0000-0000-0003-000000000001' where id = '30000000-0000-0000-0003-000000000001';
insert into content_audiences (content_type, content_id, kind) values ('document', '30000000-0000-0000-0003-000000000001', 'all');
set local role authenticated;

select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select throws_ok($$ insert into onboarding_templates (name) values ('hack') $$, '42501', null, 'franqueado não cria modelo de jornada');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000a2', 'aal2'); -- gestor
insert into onboarding_templates (id, name) values ('70000000-0000-0000-0003-000000000001', 'Jornada padrão');
create temporary table _v (id uuid) on commit drop;
grant all on _v to authenticated;
insert into _v select publish_onboarding_version('70000000-0000-0000-0003-000000000001', '[
  {"phase":"Boas-vindas","title":"Assistir apresentação","required":true,"due_days":3},
  {"phase":"Documentação","title":"Enviar contrato social","required":true,"due_days":10,"needs_evidence":true},
  {"phase":"Documentação","title":"Ler o manual","required":true,"link_type":"document","link_id":"30000000-0000-0000-0003-000000000001"},
  {"phase":"Comercial","title":"Concluir Prospecção","required":true,"link_type":"course","link_id":"60000000-0000-0000-0003-000000000001"},
  {"phase":"Extras","title":"Conhecer o mapa","required":false}
]'::jsonb);
create temporary table _a (id uuid) on commit drop;
grant all on _a to authenticated;
insert into _a select assign_onboarding('20000000-0000-0000-0003-00000000000a', (select id from _v), current_date - 20);
select throws_ok($$ select assign_onboarding('20000000-0000-0000-0003-00000000000a', (select id from _v)) $$, '23505', null, 'uma jornada ativa por franquia');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000c1');
select is((select count(*)::int from onboarding_assignments where id = (select id from _a)), 0, 'franquia B não vê a jornada de A');
select throws_ok($$ select * from onboarding_overview((select id from _a)) $$, '42501', null, 'franquia B não acessa a visão da jornada');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000b2');
select is((select count(*)::int from onboarding_overview((select id from _a))), 5, 'colaborador vê a jornada da franquia');
select throws_ok($$ select complete_onboarding_step((select id from _a), (select step_id from onboarding_overview((select id from _a)) where title = 'Assistir apresentação')) $$, '42501', null, 'colaborador não conclui etapas');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select is((select status from onboarding_overview((select id from _a)) where title = 'Concluir Prospecção'), 'done', 'etapa de curso concluída automaticamente pelo certificado');
select ok((select count(*) from onboarding_overview((select id from _a)) where due_date < current_date and status <> 'done') >= 1, 'prazos relativos calculados (há etapas vencidas)');
select throws_ok($$ select complete_onboarding_step((select id from _a), (select step_id from onboarding_overview((select id from _a)) where title = 'Enviar contrato social')) $$, '22023', null, 'etapa com evidência não pode ser marcada sem validação');
select throws_ok($$ select complete_onboarding_step((select id from _a), (select step_id from onboarding_overview((select id from _a)) where title = 'Ler o manual')) $$, '22023', null, 'etapa de documento não é marcada manualmente');
select lives_ok($$ select complete_onboarding_step((select id from _a), (select step_id from onboarding_overview((select id from _a)) where title = 'Assistir apresentação')) $$, 'titular conclui etapa manual');
reset role;
insert into storage.objects (bucket_id, name) select 'onboarding', (select id from _a)::text || '/' || (select step_id from onboarding_overview((select id from _a)) where title = 'Enviar contrato social')::text || '/x/contrato.pdf';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select lives_ok($$ select submit_onboarding_evidence((select id from _a), (select step_id from onboarding_overview((select id from _a)) where title = 'Enviar contrato social'),
  (select id from _a)::text || '/' || (select step_id from onboarding_overview((select id from _a)) where title = 'Enviar contrato social')::text || '/x/contrato.pdf', 'contrato.pdf') $$, 'titular envia evidência');
select is((select status from onboarding_overview((select id from _a)) where title = 'Enviar contrato social'), 'submitted', 'evidência aguardando validação');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000a2', 'aal2');
select throws_ok($$ select review_onboarding_evidence((select id from _a), (select step_id from onboarding_overview((select id from _a)) where title = 'Enviar contrato social'), false) $$, '22023', null, 'recusa exige motivo');
select lives_ok($$ select review_onboarding_evidence((select id from _a), (select step_id from onboarding_overview((select id from _a)) where title = 'Enviar contrato social'), true, 'ok') $$, 'gestor valida a evidência');
select is((select status from onboarding_assignments where id = (select id from _a)), 'active', 'jornada segue ativa: falta ler o manual');

select pg_temp.act_as('00000000-0000-0000-0003-0000000000b1');
select lives_ok($$ select confirm_document_read('31000000-0000-0000-0003-000000000001') $$, 'titular confirma leitura do manual');
select is((select status from onboarding_overview((select id from _a)) where title = 'Ler o manual'), 'done', 'etapa de documento concluída automaticamente pela leitura');
select is((select status from onboarding_assignments where id = (select id from _a)), 'completed', 'jornada concluída quando todas as obrigatórias terminam (opcional pendente)');
select ok(exists (select 1 from notifications where title = 'Jornada de onboarding concluída'), 'franquia notificada da conclusão');

-- nova versão do modelo não altera jornada atribuída
select pg_temp.act_as('00000000-0000-0000-0003-0000000000a2', 'aal2');
select lives_ok($$ select publish_onboarding_version('70000000-0000-0000-0003-000000000001', '[{"phase":"Nova","title":"Etapa nova"}]'::jsonb) $$, 'nova versão do modelo publicada');
select is((select template_version_id from onboarding_assignments where id = (select id from _a)), (select id from _v), 'jornada atribuída mantém a versão original');
select is((select count(*)::int from onboarding_overview((select id from _a))), 5, 'etapas da jornada preservadas');

select * from finish();
rollback;
