-- Franquias completas: dados cadastrais validados no banco e criação atômica (franquia + territórios).
-- Aditiva: colunas novas opcionais; nada do que existe muda. Quem enxerga a linha (equipe da franqueadora e os
-- membros da própria franquia) passa a ver também estes campos; ver docs/p9/lgpd.md.

-- CNPJ válido (14 dígitos, sem todos iguais, dois dígitos verificadores).
create or replace function authz.is_valid_cnpj(p_cnpj text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  d int[] := '{}'; s int; i int; r int;
  w1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2];
  w2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
begin
  if p_cnpj is null or p_cnpj !~ '^[0-9]{14}$' or p_cnpj ~ '^([0-9])\1{13}$' then return false; end if;
  for i in 1..14 loop d[i] := substr(p_cnpj, i, 1)::int; end loop;
  s := 0; for i in 1..12 loop s := s + d[i] * w1[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  if d[13] <> r then return false; end if;
  s := 0; for i in 1..13 loop s := s + d[i] * w2[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  return d[14] = r;
end $$;

alter table public.franchises
  add column legal_name text check (legal_name is null or length(trim(legal_name)) between 2 and 160),
  add column cnpj text check (cnpj is null or authz.is_valid_cnpj(cnpj)),
  add column contact_email text check (contact_email is null or (length(contact_email) <= 160 and contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  add column contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9]{10,11}$'),
  add column postal_code text check (postal_code is null or postal_code ~ '^[0-9]{8}$'),
  add column address text check (address is null or length(address) <= 200),
  add column contract_signed_on date;

create unique index franchises_cnpj_key on public.franchises(cnpj) where cnpj is not null;

alter table public.franchises add constraint franchises_state_check check (state is null or state in
  ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'));

-- Cria a franquia e vincula os territórios na MESMA transação: se qualquer parte falhar, nada fica gravado.
-- Roda com os direitos de quem chama (RLS valendo): precisa de network.manage e, para territórios, territories.manage.
-- p_territories: [{ "id": uuid }]  → território existente
--                [{ "name","city","state","notes" }] → cria o território
--   "shared": true → atribui como compartilhado; quem já era dono exclusivo passa a dividir o território
--   (é a regra que o Mapa usa para avisar sobreposição). Sem "shared", o território não pode ter dono exclusivo.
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

  insert into public.franchises(name, legal_name, cnpj, contact_email, contact_phone, postal_code, address, contract_signed_on, city, state, region_id, status, activated_on)
  values (v_name, nullif(trim(p_data ->> 'legal_name'), ''), nullif(p_data ->> 'cnpj', ''), nullif(lower(trim(p_data ->> 'contact_email')), ''),
          nullif(p_data ->> 'contact_phone', ''), nullif(p_data ->> 'postal_code', ''), nullif(trim(p_data ->> 'address'), ''),
          nullif(p_data ->> 'contract_signed_on', '')::date, nullif(trim(p_data ->> 'city'), ''), nullif(upper(trim(p_data ->> 'state')), ''),
          nullif(p_data ->> 'region_id', '')::uuid, coalesce(nullif(p_data ->> 'status', ''), 'active'), nullif(p_data ->> 'activated_on', '')::date)
  returning id into v_id;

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
