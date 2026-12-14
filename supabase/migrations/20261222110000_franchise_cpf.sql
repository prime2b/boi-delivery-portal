-- Franquia aberta no CPF do franqueado (pessoa física). O CPF é dado pessoal: fica numa tabela à parte, legível e gravável
-- só por quem gerencia a rede (network.manage). Os membros da franquia leem a linha de `franchises`, mas NÃO este dado.

create or replace function authz.is_valid_cpf(p_cpf text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare s int; r int; i int;
begin
  if p_cpf is null or p_cpf !~ '^[0-9]{11}$' or p_cpf ~ '^([0-9])\1{10}$' then return false; end if;
  s := 0; for i in 1..9 loop s := s + substr(p_cpf, i, 1)::int * (11 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  if r <> substr(p_cpf, 10, 1)::int then return false; end if;
  s := 0; for i in 1..10 loop s := s + substr(p_cpf, i, 1)::int * (12 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  return r = substr(p_cpf, 11, 1)::int;
end $$;

create table public.franchise_private (
  franchise_id uuid primary key references public.franchises(id) on delete cascade,
  cpf text check (cpf is null or authz.is_valid_cpf(cpf)),
  updated_at timestamptz not null default now()
);
create unique index franchise_private_cpf_key on public.franchise_private(cpf) where cpf is not null;
create trigger franchise_private_updated before update on public.franchise_private for each row execute function authz.set_updated_at();

alter table public.franchise_private enable row level security;
create policy franchise_private_select on public.franchise_private for select to authenticated using ((select authz.has_permission('network.manage')));
create policy franchise_private_insert on public.franchise_private for insert to authenticated with check ((select authz.has_permission('network.manage')));
create policy franchise_private_update on public.franchise_private for update to authenticated
  using ((select authz.has_permission('network.manage'))) with check ((select authz.has_permission('network.manage')));
grant select, insert, update on public.franchise_private to authenticated;
grant all on public.franchise_private to service_role;

create or replace function public.create_franchise(p_data jsonb, p_territories jsonb default '[]'::jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid; t jsonb; v_tid uuid; v_shared boolean; v_name text := trim(coalesce(p_data ->> 'name', ''));
begin
  if not authz.has_permission('network.manage') then raise exception 'Você não tem permissão para cadastrar franquias.' using errcode = '42501'; end if;
  if length(v_name) < 2 then raise exception 'Informe o nome da franquia.' using errcode = '22023'; end if;
  if exists (select 1 from public.franchises f where lower(trim(f.name)) = lower(v_name)) then
    raise exception 'Já existe uma franquia com o nome "%".', v_name using errcode = '23505';
  end if;
  if nullif(p_data ->> 'cnpj', '') is not null and exists (select 1 from public.franchises f where f.cnpj = p_data ->> 'cnpj') then
    raise exception 'Já existe uma franquia cadastrada com este CNPJ.' using errcode = '23505';
  end if;

  if nullif(p_data ->> 'cpf', '') is not null then
    if not authz.is_valid_cpf(p_data ->> 'cpf') then raise exception 'CPF inválido. Confira os 11 dígitos.' using errcode = '22023'; end if;
    if exists (select 1 from public.franchise_private p where p.cpf = p_data ->> 'cpf') then raise exception 'Já existe uma franquia cadastrada com este CPF.' using errcode = '23505'; end if;
  end if;

  insert into public.franchises(name, legal_name, cnpj, contact_email, contact_phone, postal_code, address, contract_signed_on, city, state, region_id, status, activated_on)
  values (v_name, nullif(trim(p_data ->> 'legal_name'), ''), nullif(p_data ->> 'cnpj', ''), nullif(lower(trim(p_data ->> 'contact_email')), ''),
          nullif(p_data ->> 'contact_phone', ''), nullif(p_data ->> 'postal_code', ''), nullif(trim(p_data ->> 'address'), ''),
          nullif(p_data ->> 'contract_signed_on', '')::date, nullif(trim(p_data ->> 'city'), ''), nullif(upper(trim(p_data ->> 'state')), ''),
          nullif(p_data ->> 'region_id', '')::uuid, coalesce(nullif(p_data ->> 'status', ''), 'active'), nullif(p_data ->> 'activated_on', '')::date)
  returning id into v_id;
  if nullif(p_data ->> 'cpf', '') is not null then insert into public.franchise_private(franchise_id, cpf) values (v_id, p_data ->> 'cpf'); end if;

  for t in select * from jsonb_array_elements(coalesce(p_territories, '[]'::jsonb)) loop
    v_shared := coalesce((t ->> 'shared')::boolean, false);
    v_tid := nullif(t ->> 'id', '')::uuid;
    if v_tid is null then
      if exists (select 1 from public.territories x where lower(x.name) = lower(trim(t ->> 'name')) and lower(x.city) = lower(trim(t ->> 'city')) and x.state = upper(trim(t ->> 'state'))) then
        raise exception 'Já existe um território "%" em %/%.', trim(t ->> 'name'), trim(t ->> 'city'), upper(trim(t ->> 'state')) using errcode = '23505';
      end if;
      insert into public.territories(name, city, state, notes)
      values (trim(t ->> 'name'), trim(t ->> 'city'), upper(trim(t ->> 'state')), nullif(trim(t ->> 'notes'), '')) returning id into v_tid;
    elsif not exists (select 1 from public.territories x where x.id = v_tid) then
      raise exception 'Território inexistente.' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.franchise_territories ft where ft.territory_id = v_tid and ft.exclusive) then
      if not v_shared then raise exception 'O território já pertence a outra franquia. Escolha outro ou marque como compartilhado.' using errcode = '23505'; end if;
      update public.franchise_territories set exclusive = false where territory_id = v_tid and exclusive;
    end if;
    insert into public.franchise_territories(franchise_id, territory_id, exclusive) values (v_id, v_tid, not v_shared);
  end loop;
  return v_id;
end $$;

revoke all on function public.create_franchise(jsonb, jsonb) from public, anon;
grant execute on function public.create_franchise(jsonb, jsonb) to authenticated;
