-- P2 · Central de Marketing manual (FR-04): campanhas B2C/B2B/institucionais, peças privadas, vigência e audiência.

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 120),
  description text check (description is null or length(description) <= 2000),
  audience_type text not null check (audience_type in ('B2C', 'B2B', 'institucional')),
  objective text check (objective is null or length(objective) <= 500),
  instructions text check (instructions is null or length(instructions) <= 4000),
  captions text check (captions is null or length(captions) <= 4000),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index campaigns_live_idx on public.campaigns(status, starts_at, ends_at);
create trigger campaigns_updated before update on public.campaigns for each row execute function authz.set_updated_at();
create trigger campaigns_audit after insert or update or delete on public.campaigns for each row execute function authz.audit_row();

create table public.campaign_assets (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  format text check (format is null or length(format) <= 60),
  storage_path text not null unique,
  file_name text not null check (length(file_name) <= 200),
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 104857600),
  scan_status text not null default 'not_configured' check (scan_status in ('pending', 'clean', 'infected', 'not_configured')),
  position int not null default 100,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (storage_path like campaign_id::text || '/%' and storage_path not like '%..%')
);
create index campaign_assets_campaign_idx on public.campaign_assets(campaign_id, position);
create trigger campaign_assets_audit after insert or update or delete on public.campaign_assets for each row execute function authz.audit_row();

create or replace function authz.campaign_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.campaigns c
    where c.id = p_id and c.status = 'published' and c.starts_at <= now() and (c.ends_at is null or c.ends_at > now())
  ) and authz.audience_matches('campaign', p_id)
$$;
revoke all on function authz.campaign_visible(uuid) from public;
grant execute on function authz.campaign_visible(uuid) to authenticated;

alter table public.campaigns enable row level security;
alter table public.campaign_assets enable row level security;

create policy campaigns_select on public.campaigns for select to authenticated
  using ((select authz.can_manage_content()) or authz.campaign_visible(id));
create policy campaigns_insert on public.campaigns for insert to authenticated
  with check ((select authz.has_permission('content.edit')) and status = 'draft');
create policy campaigns_update on public.campaigns for update to authenticated
  using ((select authz.has_permission('content.edit'))) with check ((select authz.has_permission('content.edit')));

create policy campaign_assets_select on public.campaign_assets for select to authenticated
  using ((select authz.can_manage_content()) or authz.campaign_visible(campaign_id));
create policy campaign_assets_write on public.campaign_assets for all to authenticated
  using ((select authz.has_permission('content.edit'))) with check ((select authz.has_permission('content.edit')));

grant select on public.campaigns, public.campaign_assets to authenticated;
grant insert on public.campaigns to authenticated;
-- status/publicação somente pela RPC publish_campaign.
grant update (title, description, audience_type, objective, instructions, captions, starts_at, ends_at) on public.campaigns to authenticated;
grant insert, update, delete on public.campaign_assets to authenticated;
grant all on public.campaigns, public.campaign_assets to service_role;

create or replace function public.publish_campaign(p_campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.campaigns;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão para publicar' using errcode = '42501'; end if;
  select * into v from public.campaigns where id = p_campaign for update;
  if not found then raise exception 'Campanha inexistente' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.content_audiences where content_type = 'campaign' and content_id = p_campaign) then
    raise exception 'Defina a audiência antes de publicar' using errcode = '22023';
  end if;
  if not exists (select 1 from public.campaign_assets where campaign_id = p_campaign and scan_status <> 'infected') then
    raise exception 'Adicione ao menos uma peça antes de publicar' using errcode = '22023';
  end if;
  update public.campaigns set status = 'published', published_at = coalesce(published_at, now()) where id = p_campaign;
  perform authz.notify_audience('campaign', p_campaign, 'campaign:' || p_campaign, 'Nova campanha: ' || v.title,
    'Peças oficiais disponíveis na Central de Marketing.', '/portal/marketing/' || p_campaign);
end $$;

create or replace function public.archive_campaign(p_campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.campaigns set status = 'archived' where id = p_campaign;
end $$;

revoke all on function public.publish_campaign(uuid), public.archive_campaign(uuid) from public, anon;
grant execute on function public.publish_campaign(uuid), public.archive_campaign(uuid) to authenticated;

-- Storage privado das peças: {campaign_id}/{uuid}/{arquivo}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaigns', 'campaigns', false, 104857600, array['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'])
on conflict (id) do nothing;

create policy campaigns_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'campaigns' and (
    authz.can_manage_content()
    or exists (select 1 from public.campaign_assets a where a.storage_path = storage.objects.name and a.scan_status <> 'infected' and authz.campaign_visible(a.campaign_id))
  )
);
create policy campaigns_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'campaigns' and authz.has_permission('content.edit'));
create policy campaigns_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'campaigns' and authz.has_permission('content.edit'));
