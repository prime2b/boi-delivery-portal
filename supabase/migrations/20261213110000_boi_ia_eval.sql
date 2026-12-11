-- P4 · Busca para os testes de qualidade do painel (modo eval do ai-chat).
-- O administrador testa a base PUBLICADA inteira, inclusive conteúdo com audiência restrita a franquias,
-- sem receber essa visibilidade no próprio chat do portal (que continua filtrado por match_knowledge/RLS).
-- Executável somente pelo service_role; a Edge Function exige ai.configure (via RLS de ai_settings) antes de usar.
-- Carrega a extensão na sessão para que o parâmetro hnsw.iterative_scan seja reconhecido.
select '[1]'::extensions.vector;

create or replace function public.match_knowledge_eval(p_embedding extensions.vector(1536), p_k int default 6, p_min real default 0.3)
returns table (chunk_id uuid, source_type text, source_id uuid, document_version_id uuid, title text, version int, page int, content text, similarity real)
language sql stable security definer set search_path = '' set hnsw.iterative_scan = 'relaxed_order' as $$
  with hits as (
    select k.*, (1 - (k.embedding operator(extensions.<=>) p_embedding))::real as sim
    from public.knowledge_chunks k
    where case k.source_type
      when 'document' then exists (select 1 from public.documents d where d.id = k.source_id and d.status = 'published' and d.current_version_id = k.document_version_id)
      when 'article' then exists (select 1 from public.knowledge_articles a where a.id = k.source_id and a.status = 'published')
      when 'lesson' then exists (select 1 from public.lessons l join public.courses c on c.id = l.course_id where l.id = k.source_id and c.status = 'published')
      else false end
    order by k.embedding operator(extensions.<=>) p_embedding
    limit least(greatest(p_k, 1), 12) * 4
  )
  select h.id, h.source_type, h.source_id, h.document_version_id,
    case h.source_type
      when 'document' then (select d.title from public.documents d where d.id = h.source_id)
      when 'article' then (select a.title from public.knowledge_articles a where a.id = h.source_id)
      when 'lesson' then (select c.title || ' · ' || l.title from public.lessons l join public.courses c on c.id = l.course_id where l.id = h.source_id)
    end,
    (select v.version from public.document_versions v where v.id = h.document_version_id),
    h.page, h.content, h.sim
  from hits h
  where h.sim >= p_min
  order by h.sim desc
  limit least(greatest(p_k, 1), 12)
$$;
revoke all on function public.match_knowledge_eval(extensions.vector, int, real) from public, anon, authenticated;
grant execute on function public.match_knowledge_eval(extensions.vector, int, real) to service_role;
