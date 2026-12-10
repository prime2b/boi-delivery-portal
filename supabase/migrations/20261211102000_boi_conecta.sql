-- P2 · Boi Conecta (FR-08): feed oficial e unilateral com versões imutáveis, aprovação e agendamento.
-- Escrita somente por RPCs com checagem de permissão; franqueados não têm grant de escrita.

create table public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'changes_requested', 'approved', 'scheduled', 'published', 'rejected', 'archived')),
  current_version_id uuid,
  approved_version_id uuid,
  published_version_id uuid,
  pinned boolean not null default false,
  publish_at timestamptz,
  published_at timestamptz,
  origin text not null default 'manual' check (origin in ('manual', 'ia')),
  review_note text check (review_note is null or length(review_note) <= 1000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feed_posts_feed_idx on public.feed_posts(status, pinned desc, published_at desc);
create trigger feed_posts_updated before update on public.feed_posts for each row execute function authz.set_updated_at();
create trigger feed_posts_audit after insert or update or delete on public.feed_posts for each row execute function authz.audit_row();

create table public.feed_post_versions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  version int not null,
  title text not null check (length(trim(title)) between 3 and 140),
  body text not null check (length(trim(body)) between 3 and 8000),
  post_type text not null default 'comunicado' check (post_type in ('comunicado', 'campanha', 'treinamento', 'sazonal', 'boas_praticas')),
  cta_route text check (cta_route is null or cta_route ~ '^/portal(/[a-z0-9/_-]*)?$'),
  cta_label text check (cta_label is null or length(cta_label) <= 40),
  must_read boolean not null default false,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (post_id, version)
);
alter table public.feed_posts
  add constraint feed_posts_current_fk foreign key (current_version_id) references public.feed_post_versions(id) on delete set null,
  add constraint feed_posts_approved_fk foreign key (approved_version_id) references public.feed_post_versions(id) on delete set null,
  add constraint feed_posts_published_fk foreign key (published_version_id) references public.feed_post_versions(id) on delete set null;

create table public.feed_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_version_id uuid not null references public.feed_post_versions(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, post_version_id)
);

-- Visível ao franqueado: versão publicada (ou agendada com horário atingido), não arquivada e na audiência.
create or replace function authz.feed_post_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.feed_posts p
    where p.id = p_id and p.published_version_id is not null and p.status <> 'archived'
      -- já publicada (continua visível enquanto uma nova versão está em revisão) ou agendada com horário atingido
      and (p.published_at is not null or (p.status = 'scheduled' and p.publish_at <= now()))
  ) and authz.audience_matches('feed_post', p_id)
$$;
create or replace function authz.can_edit_feed() returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.has_permission('content.edit') or authz.has_permission('content.approve') or authz.has_permission('content.publish')
$$;
revoke all on function authz.feed_post_visible(uuid), authz.can_edit_feed() from public;
grant execute on function authz.feed_post_visible(uuid), authz.can_edit_feed() to authenticated;

alter table public.feed_posts enable row level security;
alter table public.feed_post_versions enable row level security;
alter table public.feed_reads enable row level security;

create policy feed_posts_select on public.feed_posts for select to authenticated
  using ((select authz.can_edit_feed()) or authz.feed_post_visible(id));
-- Franqueado só lê a versão publicada; histórico e rascunhos somente para a equipe.
create policy feed_post_versions_select on public.feed_post_versions for select to authenticated using (
  (select authz.can_edit_feed())
  or exists (select 1 from public.feed_posts p where p.id = post_id and p.published_version_id = feed_post_versions.id and authz.feed_post_visible(p.id))
);
create policy feed_reads_select on public.feed_reads for select to authenticated
  using (user_id = (select auth.uid()) or (select authz.can_edit_feed()));

grant select on public.feed_posts, public.feed_post_versions, public.feed_reads to authenticated;
grant all on public.feed_posts, public.feed_post_versions, public.feed_reads to service_role;

-- ---------------------------------------------------------------------------
-- Fluxo editorial
-- ---------------------------------------------------------------------------
-- Salva rascunho criando nova versão imutável. Editar invalida aprovação e cancela agendamento.
create or replace function public.save_feed_draft(p_post uuid, p_title text, p_body text, p_type text, p_cta_route text,
  p_cta_label text, p_must_read boolean, p_pinned boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_post uuid := p_post; v_next int; v_ver uuid; v_status text;
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão para editar o feed' using errcode = '42501'; end if;
  if v_post is null then
    insert into public.feed_posts(status, created_by, pinned) values ('draft', auth.uid(), coalesce(p_pinned, false)) returning id into v_post;
  else
    select status into v_status from public.feed_posts where id = v_post for update;
    if not found then raise exception 'Publicação inexistente' using errcode = 'P0002'; end if;
    if v_status in ('archived', 'rejected') then raise exception 'Publicação encerrada não pode ser editada' using errcode = '22023'; end if;
  end if;
  select coalesce(max(version), 0) + 1 into v_next from public.feed_post_versions where post_id = v_post;
  insert into public.feed_post_versions(post_id, version, title, body, post_type, cta_route, cta_label, must_read, author_id)
  values (v_post, v_next, trim(p_title), trim(p_body), coalesce(p_type, 'comunicado'), nullif(p_cta_route, ''), nullif(trim(coalesce(p_cta_label, '')), ''), coalesce(p_must_read, false), auth.uid())
  returning id into v_ver;
  -- Uma publicação já publicada continua exibindo a versão publicada até a nova ser aprovada e publicada.
  update public.feed_posts set current_version_id = v_ver, pinned = coalesce(p_pinned, pinned),
    approved_version_id = null, publish_at = case when status = 'scheduled' then null else publish_at end,
    status = case when status = 'published' then 'published' else 'draft' end,
    review_note = null
  where id = v_post;
  -- Agendamento anterior cancelado: a versão publicada agendada deixa de valer.
  update public.feed_posts set published_version_id = null where id = v_post and status = 'draft' and published_at is null;
  return v_post;
end $$;

create or replace function public.submit_feed_post(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if not exists (select 1 from public.content_audiences where content_type = 'feed_post' and content_id = p_post) then
    raise exception 'Defina a audiência antes de enviar para revisão' using errcode = '22023';
  end if;
  update public.feed_posts set status = 'in_review' where id = p_post and status in ('draft', 'changes_requested', 'published') and current_version_id is not null
    and (status <> 'published' or current_version_id is distinct from published_version_id);
  if not found then raise exception 'Estado não permite envio para revisão' using errcode = '22023'; end if;
end $$;

-- Aprovação humana referencia a versão atual (imutável).
create or replace function public.review_feed_post(p_post uuid, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.feed_posts;
begin
  if not authz.has_permission('content.approve') then raise exception 'Sem permissão para aprovar' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'changes_requested', 'rejected') then raise exception 'Decisão inválida' using errcode = '22023'; end if;
  if p_decision <> 'approved' and coalesce(trim(p_note), '') = '' then raise exception 'Informe o motivo' using errcode = '22023'; end if;
  select * into v from public.feed_posts where id = p_post for update;
  if not found or v.status <> 'in_review' then raise exception 'Publicação não está em revisão' using errcode = '22023'; end if;
  update public.feed_posts set status = p_decision, review_note = nullif(trim(p_note), ''),
    approved_version_id = case when p_decision = 'approved' then current_version_id end
  where id = p_post;
end $$;

-- Publica agora ou agenda a versão aprovada; revalida estado, versão e audiência na mesma transação.
create or replace function public.publish_feed_post(p_post uuid, p_publish_at timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.feed_posts; v_title text; v_must boolean;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão para publicar' using errcode = '42501'; end if;
  select * into v from public.feed_posts where id = p_post for update;
  if not found or v.status <> 'approved' or v.approved_version_id is null or v.approved_version_id <> v.current_version_id then
    raise exception 'Somente a versão aprovada e atual pode ser publicada' using errcode = '22023';
  end if;
  if not exists (select 1 from public.content_audiences where content_type = 'feed_post' and content_id = p_post) then
    raise exception 'Publicação sem audiência' using errcode = '22023';
  end if;
  if p_publish_at is not null and p_publish_at > now() + interval '1 minute' then
    if v.published_at is not null then raise exception 'Atualização de publicação já no ar deve ser publicada imediatamente' using errcode = '22023'; end if;
    update public.feed_posts set status = 'scheduled', publish_at = p_publish_at, published_version_id = v.approved_version_id where id = p_post;
    return;
  end if;
  update public.feed_posts set status = 'published', publish_at = null, published_version_id = v.approved_version_id, published_at = now() where id = p_post;
  select title, must_read into v_title, v_must from public.feed_post_versions where id = v.approved_version_id;
  perform authz.notify_audience('feed_post', p_post, 'feed:' || v.approved_version_id,
    case when v_must then 'Leitura obrigatória: ' || v_title else 'Novo comunicado: ' || v_title end,
    'Publicado pela franqueadora no Boi Conecta.', '/portal/conecta/' || p_post);
end $$;

-- Executado pelo agendador: efetiva publicações agendadas cujo horário chegou e notifica (idempotente).
create or replace function authz.publish_due_feed_posts() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select p.id, p.published_version_id, v.title, v.must_read from public.feed_posts p
           join public.feed_post_versions v on v.id = p.published_version_id
           where p.status = 'scheduled' and p.publish_at <= now() for update of p skip locked loop
    update public.feed_posts set status = 'published', published_at = now() where id = r.id;
    perform authz.notify_audience('feed_post', r.id, 'feed:' || r.published_version_id,
      case when r.must_read then 'Leitura obrigatória: ' || r.title else 'Novo comunicado: ' || r.title end,
      'Publicado pela franqueadora no Boi Conecta.', '/portal/conecta/' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function authz.publish_due_feed_posts() from public, anon, authenticated;

create or replace function public.archive_feed_post(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.feed_posts set status = 'archived', pinned = false where id = p_post;
end $$;

create or replace function public.set_feed_pinned(p_post uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.feed_posts set pinned = p_pinned where id = p_post;
end $$;

create or replace function public.confirm_feed_read(p_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_post uuid;
begin
  select id into v_post from public.feed_posts where published_version_id = p_version;
  if v_post is null or not authz.feed_post_visible(v_post) then raise exception 'Publicação indisponível' using errcode = '42501'; end if;
  insert into public.feed_reads(user_id, post_version_id) values (auth.uid(), p_version) on conflict do nothing;
end $$;

create or replace function public.feed_read_stats(p_post uuid)
returns table (version_id uuid, audience int, reads int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.can_edit_feed() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query select p.published_version_id, (select count(*)::int from authz.audience_user_ids('feed_post', p_post)),
    (select count(*)::int from public.feed_reads r where r.post_version_id = p.published_version_id)
  from public.feed_posts p where p.id = p_post;
end $$;

revoke all on function public.save_feed_draft(uuid, text, text, text, text, text, boolean, boolean), public.submit_feed_post(uuid),
  public.review_feed_post(uuid, text, text), public.publish_feed_post(uuid, timestamptz), public.archive_feed_post(uuid),
  public.set_feed_pinned(uuid, boolean), public.confirm_feed_read(uuid), public.feed_read_stats(uuid) from public, anon;
grant execute on function public.save_feed_draft(uuid, text, text, text, text, text, boolean, boolean), public.submit_feed_post(uuid),
  public.review_feed_post(uuid, text, text), public.publish_feed_post(uuid, timestamptz), public.archive_feed_post(uuid),
  public.set_feed_pinned(uuid, boolean), public.confirm_feed_read(uuid), public.feed_read_stats(uuid) to authenticated;

-- Agendador (pg_cron): a cada minuto efetiva publicações agendadas.
create extension if not exists pg_cron;
select cron.schedule('boi-conecta-publicar-agendados', '* * * * *', 'select authz.publish_due_feed_posts()');
