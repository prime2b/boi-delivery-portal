-- P1 · Home: banners segmentados (FR-01) com audiência explícita e Storage privado.

-- Audiência genérica, reutilizada pelos módulos de conteúdo das próximas fases.
create table public.content_audiences (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('banner')), -- ampliado nas fases seguintes
  content_id uuid not null,
  kind text not null check (kind in ('all', 'region', 'franchise', 'role')),
  target_id uuid,
  target_role text references public.roles(key),
  created_at timestamptz not null default now(),
  check (
    (kind = 'all' and target_id is null and target_role is null)
    or (kind in ('region', 'franchise') and target_id is not null and target_role is null)
    or (kind = 'role' and target_role is not null and target_id is null)
  )
);
create index content_audiences_content_idx on public.content_audiences(content_type, content_id);

create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 90),
  subtitle text check (subtitle is null or length(subtitle) <= 200),
  image_path text, -- objeto no bucket privado "banners"
  link_route text check (link_route is null or link_route ~ '^/portal(/[a-z0-9/_-]*)?$'), -- só links internos
  link_label text check (link_label is null or length(link_label) <= 40),
  position int not null default 100,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index banners_live_idx on public.banners(status, starts_at, ends_at);
create trigger banners_updated before update on public.banners for each row execute function authz.set_updated_at();
create trigger banners_audit after insert or update or delete on public.banners for each row execute function authz.audit_row();
create trigger content_audiences_audit after insert or update or delete on public.content_audiences for each row execute function authz.audit_row();

-- O usuário atual pertence à audiência do conteúdo?
create or replace function authz.audience_matches(p_type text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.content_audiences a
    where a.content_type = p_type and a.content_id = p_id and (
      (a.kind = 'all' and authz.is_active_user())
      or (a.kind = 'franchise' and a.target_id in (select authz.my_franchise_ids()))
      or (a.kind = 'region' and a.target_id in (
            select f.region_id from public.franchises f where f.id in (select authz.my_franchise_ids())))
      or (a.kind = 'role' and a.target_role in (
            select r.key from public.memberships m join public.roles r on r.id = m.role_id
            where m.user_id = (select auth.uid()) and m.status = 'active'
              and (r.scope = 'franchise' and m.franchise_id in (select authz.my_franchise_ids())
                   or r.scope = 'network' and authz.has_aal2())))
    )
  )
$$;

create or replace function authz.banner_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.banners b
    where b.id = p_id and b.status = 'published'
      and b.starts_at <= now() and (b.ends_at is null or b.ends_at > now())
  ) and authz.audience_matches('banner', p_id)
$$;

revoke all on function authz.audience_matches(text, uuid), authz.banner_visible(uuid) from public;
grant execute on function authz.audience_matches(text, uuid), authz.banner_visible(uuid) to authenticated;

alter table public.content_audiences enable row level security;
alter table public.banners enable row level security;

-- Banner: visível ao público elegível dentro da vigência; administradores da home veem todos.
create policy banners_select on public.banners for select to authenticated
  using ((select authz.has_permission('home.manage')) or authz.banner_visible(id));
create policy banners_insert on public.banners for insert to authenticated
  with check ((select authz.has_permission('home.manage')) and created_by = (select auth.uid()));
create policy banners_update on public.banners for update to authenticated
  using ((select authz.has_permission('home.manage'))) with check ((select authz.has_permission('home.manage')));
create policy banners_delete on public.banners for delete to authenticated using ((select authz.has_permission('home.manage')));

-- Segmentação só é visível/editável por quem administra o conteúdo.
create policy content_audiences_all on public.content_audiences for all to authenticated
  using (content_type = 'banner' and (select authz.has_permission('home.manage')))
  with check (content_type = 'banner' and (select authz.has_permission('home.manage')));

grant select, insert, update, delete on public.banners, public.content_audiences to authenticated;
grant all on public.banners, public.content_audiences to service_role;

-- ---------------------------------------------------------------------------
-- Storage privado de imagens de banner (URLs assinadas curtas no app)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('banners', 'banners', false, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy banners_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'banners' and (
    authz.has_permission('home.manage')
    or exists (select 1 from public.banners b where b.image_path = storage.objects.name and authz.banner_visible(b.id))
  )
);
create policy banners_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'banners' and authz.has_permission('home.manage'));
create policy banners_objects_update on storage.objects for update to authenticated
  using (bucket_id = 'banners' and authz.has_permission('home.manage'))
  with check (bucket_id = 'banners' and authz.has_permission('home.manage'));
create policy banners_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'banners' and authz.has_permission('home.manage'));
