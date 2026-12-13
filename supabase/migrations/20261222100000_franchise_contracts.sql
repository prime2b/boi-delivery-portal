-- P9 · Contrato da franquia: arquivo (PDF, Word ou imagem digitalizada) anexado ao cadastro, com versões e Storage privado.
-- Acesso só de quem gerencia a rede (network.manage): nem o titular nem a equipe da franquia leem o contrato por aqui.

create table public.franchise_contracts (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  version int not null check (version >= 1),
  storage_path text not null unique,
  file_name text not null check (length(file_name) <= 200),
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (franchise_id, version),
  check (storage_path like franchise_id::text || '/%' and storage_path not like '%..%')
);
create index franchise_contracts_franchise_idx on public.franchise_contracts(franchise_id, version desc);
create trigger franchise_contracts_audit after insert or update or delete on public.franchise_contracts for each row execute function authz.audit_row();

alter table public.franchise_contracts enable row level security;
create policy franchise_contracts_select on public.franchise_contracts for select to authenticated using ((select authz.has_permission('network.manage')));
grant select on public.franchise_contracts to authenticated;
grant all on public.franchise_contracts to service_role;

-- Registra uma nova versão do contrato (o arquivo já foi enviado ao Storage pelo próprio usuário).
create or replace function public.add_franchise_contract(p_franchise uuid, p_path text, p_file_name text, p_mime text, p_size bigint) returns int
language plpgsql security definer set search_path = '' as $$
declare v_next int;
begin
  if not authz.has_permission('network.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if not exists (select 1 from public.franchises where id = p_franchise) then raise exception 'Franquia inexistente' using errcode = 'P0002'; end if;
  if p_path is null or p_path not like p_franchise::text || '/%' or p_path like '%..%' then raise exception 'Caminho de arquivo inválido' using errcode = '22023'; end if;
  if p_mime not in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg') then
    raise exception 'Tipo de arquivo não permitido: use PDF, Word (.docx) ou imagem (PNG/JPG)' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'franchise-contracts' and o.name = p_path) then raise exception 'Arquivo não encontrado' using errcode = 'P0002'; end if;
  select coalesce(max(version), 0) + 1 into v_next from public.franchise_contracts where franchise_id = p_franchise;
  insert into public.franchise_contracts(franchise_id, version, storage_path, file_name, mime, size_bytes) values (p_franchise, v_next, p_path, left(p_file_name, 200), p_mime, p_size);
  return v_next;
end $$;
revoke all on function public.add_franchise_contract(uuid, text, text, text, bigint) from public, anon;
grant execute on function public.add_franchise_contract(uuid, text, text, text, bigint) to authenticated;

-- Storage privado: {franchise_id}/{uuid}/{arquivo}. Sem exclusão pelo cliente (o histórico de versões é preservado).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('franchise-contracts', 'franchise-contracts', false, 52428800, array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;
create policy franchise_contracts_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'franchise-contracts' and authz.has_permission('network.manage'));
create policy franchise_contracts_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'franchise-contracts' and authz.has_permission('network.manage')
  and exists (select 1 from public.franchise_contracts c where c.storage_path = storage.objects.name)
);
