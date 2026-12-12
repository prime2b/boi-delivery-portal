-- P9 · Busca global do cabeçalho (PRD §4: "acessa apenas conteúdo autorizado"). SECURITY INVOKER: a RLS de cada tabela
-- decide o que aparece; a função só une e ordena. No portal, só conteúdo publicado; no painel, o que a equipe enxerga.
create extension if not exists unaccent with schema extensions;

create or replace function public.search_norm(t text) returns text language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;

create or replace function public.global_search(p_q text, p_area text default 'portal')
returns table (kind text, id uuid, title text, snippet text, link text)
language plpgsql stable security invoker set search_path = '' as $$
declare
  q text := public.search_norm(trim(coalesce(p_q, '')));
  pat text;
  adm boolean := p_area = 'admin';
begin
  if length(q) < 2 then return; end if;
  if length(q) > 80 then q := left(q, 80); end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
  (select 'document'::text, d.id, d.title, left(coalesce(d.description, ''), 140),
          case when adm then '/admin/documentos/' else '/portal/documentos/' end || d.id
   from public.documents d
   where (adm or d.status = 'published') and (public.search_norm(d.title) like pat or public.search_norm(d.description) like pat)
   order by d.updated_at desc limit 8)
  union all
  (select 'campaign', c.id, c.title, left(coalesce(c.description, ''), 140),
          case when adm then '/admin/marketing/' else '/portal/marketing/' end || c.id
   from public.campaigns c
   where (adm or c.status = 'published') and (public.search_norm(c.title) like pat or public.search_norm(c.description) like pat)
   order by c.updated_at desc limit 8)
  union all
  (select 'course', co.id, co.title, left(coalesce(co.description, ''), 140),
          case when adm then '/admin/ensina/' else '/portal/ensina/' end || co.id
   from public.courses co
   where (adm or co.status = 'published') and (public.search_norm(co.title) like pat or public.search_norm(co.description) like pat)
   order by co.updated_at desc limit 8)
  union all
  (select 'feed_post', p.id, v.title, left(regexp_replace(v.body, '\s+', ' ', 'g'), 140),
          case when adm then '/admin/conecta/' else '/portal/conecta/' end || p.id
   from public.feed_posts p
   join public.feed_post_versions v on v.id = case when adm then p.current_version_id else p.published_version_id end
   where (adm or p.status = 'published') and (public.search_norm(v.title) like pat or public.search_norm(v.body) like pat)
   order by p.updated_at desc limit 8);
end $$;
revoke all on function public.global_search(text, text), public.search_norm(text) from public, anon;
grant execute on function public.global_search(text, text), public.search_norm(text) to authenticated;
