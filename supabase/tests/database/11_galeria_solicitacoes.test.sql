-- P9 · Galeria de criativos e Solicitação de material: audiência, rascunho x publicado, Storage, isolamento entre franquias,
-- RPCs de pedido (prazo, cancelamento, entrega exige arquivo), notas internas escondidas e notificações.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0011-0000000000a1', 'g.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0011-0000000000a2', 'g.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0011-0000000000a3', 'g.atendimento@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0011-0000000000b1', 'g.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0011-0000000000b2', 'g.equipe.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0011-0000000000c1', 'g.titular.b@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0011-00000000000a', 'G A'), ('20000000-0000-0000-0011-00000000000b', 'G B');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0011-0000000000a1', '00000000-0000-0000-0011-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0011-0000000000a2', '00000000-0000-0000-0011-0000000000a2', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0011-0000000000a3', '00000000-0000-0000-0011-0000000000a3', null, (select id from roles where key = 'atendimento'), 'active'),
  ('30000000-0000-0000-0011-0000000000b1', '00000000-0000-0000-0011-0000000000b1', '20000000-0000-0000-0011-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0011-0000000000b2', '00000000-0000-0000-0011-0000000000b2', '20000000-0000-0000-0011-00000000000a', (select id from roles where key = 'equipe'), 'active'),
  ('30000000-0000-0000-0011-0000000000c1', '00000000-0000-0000-0011-0000000000c1', '20000000-0000-0000-0011-00000000000b', (select id from roles where key = 'titular'), 'active');

select is((select count(*)::int from role_permissions where permission_key = 'material_requests.manage'), 3, 'superadmin, gestor e marketing atendem solicitações');

set local role authenticated;

-- ======================================================== GALERIA
select pg_temp.act_as('00000000-0000-0000-0011-0000000000a2', 'aal2');
select lives_ok($$ insert into gallery_items (id, title, category, tags, format, storage_path, file_name, mime, size_bytes) values
  ('40000000-0000-0000-0011-000000000001', 'Post oferta de picanha', 'promocoes', array['picanha', 'feed'], 'Feed 1080x1080', '40000000-0000-0000-0011-000000000001/a/arte.png', 'arte.png', 'image/png', 1000) $$,
  'marketing cadastra item da galeria como rascunho');
select is((select kind from gallery_items where id = '40000000-0000-0000-0011-000000000001'), 'image', 'tipo derivado do arquivo (imagem)');
select lives_ok($$ insert into gallery_items (id, title, storage_path, poster_path, file_name, mime, size_bytes) values
  ('40000000-0000-0000-0011-000000000002', 'Vídeo institucional', '40000000-0000-0000-0011-000000000002/a/v.mp4', '40000000-0000-0000-0011-000000000002/a/capa.png', 'v.mp4', 'video/mp4', 5000) $$,
  'cadastra vídeo com capa');
select is((select kind from gallery_items where id = '40000000-0000-0000-0011-000000000002'), 'video', 'tipo derivado do arquivo (vídeo)');
select throws_ok($$ insert into gallery_items (title, storage_path, file_name, mime, size_bytes) values ('Caminho alheio', 'outro/arte.png', 'a.png', 'image/png', 10) $$,
  '23514', null, 'caminho precisa começar pelo id do item');
select throws_ok($$ insert into gallery_items (title, status, storage_path, file_name, mime, size_bytes) values ('Já publicado', 'published', 'x/a.png', 'a.png', 'image/png', 10) $$,
  '42501', null, 'não nasce publicado');
select throws_ok($$ update gallery_items set status = 'published' where id = '40000000-0000-0000-0011-000000000001' $$, '42501', null, 'status só muda pela RPC');
select throws_ok($$ select publish_gallery_item('40000000-0000-0000-0011-000000000001') $$, '42501', null, 'marketing (sem content.publish) não publica');
select throws_ok($$ insert into gallery_items (title, tags, storage_path, file_name, mime, size_bytes) values ('Muitas etiquetas', array['1','2','3','4','5','6','7','8','9'], 'z/a.png', 'a.png', 'image/png', 10) $$,
  '23514', null, 'no máximo 8 etiquetas');

select pg_temp.act_as('00000000-0000-0000-0011-0000000000b1');
select is((select count(*)::int from gallery_items), 0, 'franqueado não vê rascunho');

select pg_temp.act_as('00000000-0000-0000-0011-0000000000a1', 'aal2');
select throws_ok($$ select publish_gallery_item('40000000-0000-0000-0011-000000000001') $$, '22023', null, 'publicar sem audiência é recusado');
insert into content_audiences (content_type, content_id, kind, target_id) values ('gallery_item', '40000000-0000-0000-0011-000000000001', 'franchise', '20000000-0000-0000-0011-00000000000a');
insert into content_audiences (content_type, content_id, kind) values ('gallery_item', '40000000-0000-0000-0011-000000000002', 'all');
select lives_ok($$ select publish_gallery_item('40000000-0000-0000-0011-000000000001') $$, 'superadmin publica para a franquia A');
select lives_ok($$ select publish_gallery_item('40000000-0000-0000-0011-000000000002') $$, 'e o vídeo para toda a rede');

select pg_temp.act_as('00000000-0000-0000-0011-0000000000b2');
select is((select count(*)::int from gallery_items), 2, 'colaborador da franquia A vê os dois itens');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000c1');
select is((select count(*)::int from gallery_items), 1, 'franquia B vê só o item de toda a rede');
select is((select count(*)::int from gallery_items where id = '40000000-0000-0000-0011-000000000001'), 0, 'franquia B não vê o item da franquia A');
select throws_ok($$ insert into gallery_items (title, storage_path, file_name, mime, size_bytes) values ('Intruso', 'a/a.png', 'a.png', 'image/png', 10) $$, '42501', null, 'franqueado não cadastra item');
select throws_ok($$ select publish_gallery_item('40000000-0000-0000-0011-000000000002') $$, '42501', null, 'franqueado não publica');
update gallery_items set title = 'Pichado' where id = '40000000-0000-0000-0011-000000000002';  -- RLS não deixa linha alguma; conferido abaixo
select lives_ok($$ insert into download_events (content_type, content_id) values ('gallery_item', '40000000-0000-0000-0011-000000000002') $$, 'registra download de item que enxerga');
select throws_ok($$ insert into download_events (content_type, content_id) values ('gallery_item', '40000000-0000-0000-0011-000000000001') $$, '42501', null, 'não registra download de item que não enxerga');
select lives_ok($$ insert into favorites (content_type, content_id) values ('gallery_item', '40000000-0000-0000-0011-000000000002') $$, 'favorita item da galeria');
reset role;
select is((select count(*)::int from download_events where content_type = 'gallery_item'), 1, 'um único download registrado (o do item visível)');
select is((select title from gallery_items where id = '40000000-0000-0000-0011-000000000002'), 'Vídeo institucional', 'título do item continua intacto');
set local role authenticated;

-- arquivos no Storage seguem a audiência (objetos de teste inseridos como serviço)
reset role;
insert into storage.objects (bucket_id, name, owner) values
  ('gallery', '40000000-0000-0000-0011-000000000001/a/arte.png', null),
  ('gallery', '40000000-0000-0000-0011-000000000002/a/v.mp4', null),
  ('gallery', '40000000-0000-0000-0011-000000000002/a/capa.png', null);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0011-0000000000c1');
select is((select count(*)::int from storage.objects where bucket_id = 'gallery'), 2, 'franquia B acessa vídeo e capa, mas não a arte da franquia A');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000b1');
select is((select count(*)::int from storage.objects where bucket_id = 'gallery'), 3, 'franquia A acessa os três arquivos');

-- arquivar tira da vitrine; excluir só com item não publicado
select pg_temp.act_as('00000000-0000-0000-0011-0000000000a1', 'aal2');
select lives_ok($$ select archive_gallery_item('40000000-0000-0000-0011-000000000001') $$, 'superadmin arquiva');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000b1');
select is((select count(*)::int from gallery_items), 1, 'item arquivado some para a franquia');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000a2', 'aal2');
select lives_ok($$ delete from gallery_items where id = '40000000-0000-0000-0011-000000000001' $$, 'marketing exclui item arquivado');
delete from gallery_items where id = '40000000-0000-0000-0011-000000000002';
select is((select count(*)::int from gallery_items where id = '40000000-0000-0000-0011-000000000002'), 1, 'item publicado não pode ser excluído');

-- ======================================================== SOLICITAÇÕES
create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

select pg_temp.act_as('00000000-0000-0000-0011-0000000000b2');
select throws_ok($$ select create_material_request('20000000-0000-0000-0011-00000000000b', 'arte_redes', 'Pedido de outra franquia', 'Descrição longa o suficiente', null, current_date + 5) $$,
  '42501', null, 'não pede em nome de franquia sem vínculo');
select throws_ok($$ select create_material_request('20000000-0000-0000-0011-00000000000a', 'arte_redes', 'Pedido no passado', 'Descrição longa o suficiente', null, current_date - 2) $$,
  '22023', null, 'prazo no passado é recusado');
select throws_ok($$ insert into material_requests (franchise_id, requester_id, kind, title, description, deadline) values
  ('20000000-0000-0000-0011-00000000000a', '00000000-0000-0000-0011-0000000000b2', 'outro', 'Direto na tabela', 'Sem passar pela RPC aqui', current_date + 3) $$,
  '42501', null, 'inserção direta é recusada');
insert into ids select 'r1', create_material_request('20000000-0000-0000-0011-00000000000a', 'arte_redes', 'Arte para promoção de sábado', 'Preciso de uma arte de stories com a promoção de picanha.', 'Stories 1080x1920', current_date + 7);
select is((select status from material_requests where id = (select id from ids where k = 'r1')), 'nova', 'pedido nasce como nova');

reset role;
select is((select count(*)::int from notifications where event_key = 'matreq:' || (select id from ids where k = 'r1') || ':created'
  and user_id in ('00000000-0000-0000-0011-0000000000a1', '00000000-0000-0000-0011-0000000000a2')), 2, 'superadmin e marketing são avisados do pedido');
select is((select count(*)::int from notifications where event_key = 'matreq:' || (select id from ids where k = 'r1') || ':created'
  and user_id = '00000000-0000-0000-0011-0000000000a3'), 0, 'atendimento (sem a permissão) não é avisado');
set local role authenticated;

-- isolamento
select pg_temp.act_as('00000000-0000-0000-0011-0000000000b1');
select is((select count(*)::int from material_requests), 1, 'titular da mesma franquia vê o pedido do colaborador');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000c1');
select is((select count(*)::int from material_requests), 0, 'outra franquia não vê o pedido');
select is((select count(*)::int from material_request_messages), 0, 'nem as mensagens');
select throws_ok($$ select post_material_message((select id from ids where k = 'r1'), 'Intromissão') $$, '42501', null, 'outra franquia não escreve no pedido');
select throws_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'cancelada', null) $$, '42501', null, 'outra franquia não cancela');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000a3', 'aal2');
select is((select count(*)::int from material_requests), 0, 'atendimento (sem material_requests.manage) não vê pedidos');

-- atendimento da franqueadora
select pg_temp.act_as('00000000-0000-0000-0011-0000000000a2', 'aal2');
select is((select count(*)::int from material_requests), 1, 'marketing vê a fila');
select throws_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'cancelada', 'x') $$, '22023', null, 'franqueadora recusa em vez de cancelar');
select throws_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'recusada', null) $$, '22023', null, 'recusar exige motivo');
select throws_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'entregue', 'Pronto') $$, '22023', null, 'entregar exige arquivo de entrega');
select lives_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'em_analise', 'Recebido, vamos analisar.') $$, 'vai para análise');
select lives_ok($$ select post_material_message((select id from ids where k = 'r1'), 'Nota interna: cliente pede com urgência.', true) $$, 'registra nota interna');
select lives_ok($$ select post_material_message((select id from ids where k = 'r1'), 'Qual a oferta e o preço da picanha?') $$, 'responde à franquia');
select lives_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'aguardando_informacoes', 'Falta confirmar a oferta e o preço.') $$, 'pede informações');

select pg_temp.act_as('00000000-0000-0000-0011-0000000000b2');
select is((select count(*)::int from material_request_messages where internal), 0, 'franquia não vê nota interna');
select ok((select count(*) from material_request_messages) >= 4, 'franquia vê a conversa e as mudanças de status');
select ok(exists (select 1 from notifications where event_key like 'matreq:%:msg:%' and user_id = '00000000-0000-0000-0011-0000000000b2'), 'franquia é avisada da resposta');
select throws_ok($$ select post_material_message((select id from ids where k = 'r1'), 'Nota', true) $$, '42501', null, 'franquia não cria nota interna');
select lives_ok($$ select post_material_message((select id from ids where k = 'r1'), 'Oferta: R$ 49,90 o kg até domingo.') $$, 'franquia responde');

-- arquivos: referência pela franquia, entrega só pela franqueadora
reset role;
insert into storage.objects (bucket_id, name, owner) values
  ('material-requests', (select id from ids where k = 'r1') || '/ref/logo.png', null),
  ('material-requests', (select id from ids where k = 'r1') || '/ent/arte.png', null);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0011-0000000000b2');
select lives_ok($$ select add_material_request_file((select id from ids where k = 'r1'), 'reference', (select id from ids where k = 'r1') || '/ref/logo.png', 'logo.png', 'image/png', 1000) $$, 'franquia anexa referência');
select throws_ok($$ select add_material_request_file((select id from ids where k = 'r1'), 'deliverable', (select id from ids where k = 'r1') || '/ent/arte.png', 'arte.png', 'image/png', 1000) $$,
  '42501', null, 'franquia não anexa entrega');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000c1');
select is((select count(*)::int from storage.objects where bucket_id = 'material-requests'), 0, 'outra franquia não acessa os arquivos do pedido');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000a2', 'aal2');
select lives_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'em_producao', 'Em produção.') $$, 'vai para produção');
select lives_ok($$ select add_material_request_file((select id from ids where k = 'r1'), 'deliverable', (select id from ids where k = 'r1') || '/ent/arte.png', 'arte.png', 'image/png', 1000) $$, 'franqueadora anexa a entrega');
select lives_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'entregue', 'Arte entregue, qualquer ajuste é só avisar.') $$, 'entrega com arquivo');
select ok((select delivered_at is not null from material_requests where id = (select id from ids where k = 'r1')), 'data de entrega registrada');
select pg_temp.act_as('00000000-0000-0000-0011-0000000000b1');
select is((select count(*)::int from storage.objects where bucket_id = 'material-requests'), 2, 'titular baixa referência e entrega');
select throws_ok($$ select change_material_request_status((select id from ids where k = 'r1'), 'cancelada', null) $$, '22023', null, 'não cancela pedido já entregue');

-- cancelamento pela franquia antes da produção + encerrado bloqueia conversa
select pg_temp.act_as('00000000-0000-0000-0011-0000000000b1');
insert into ids select 'r2', create_material_request('20000000-0000-0000-0011-00000000000a', 'video', 'Vídeo de lançamento', 'Vídeo curto para o lançamento da unidade nova.', null, current_date);
select lives_ok($$ select change_material_request_status((select id from ids where k = 'r2'), 'cancelada', null) $$, 'franquia cancela pedido novo');
select throws_ok($$ select post_material_message((select id from ids where k = 'r2'), 'Voltei atrás') $$, '22023', null, 'pedido cancelado não recebe mensagem');
select throws_ok($$ select change_material_request_status((select id from ids where k = 'r2'), 'em_analise', null) $$, '42501', null, 'franquia não reabre');

-- revogação corta o acesso
reset role;
update memberships set status = 'revoked' where id = '30000000-0000-0000-0011-0000000000b2';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0011-0000000000b2');
select is((select count(*)::int from material_requests), 0, 'vínculo revogado perde o acesso aos pedidos');
select is((select count(*)::int from gallery_items), 0, 'e à galeria');

select * from finish();
rollback;
