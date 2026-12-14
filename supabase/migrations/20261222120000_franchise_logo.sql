-- Imagem da franquia (logotipo ou foto): arquivo no Storage privado, caminho em franchises.logo_path.
-- Quem gerencia a rede envia e troca; quem enxerga a franquia (RLS de franchises) vê a imagem por URL assinada.

alter table public.franchises
  add column logo_path text,
  add constraint franchises_logo_path_check check (logo_path is null or (logo_path like id::text || '/%' and logo_path not like '%..%'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('franchise-logos', 'franchise-logos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy franchise_logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'franchise-logos' and authz.has_permission('network.manage'));
create policy franchise_logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'franchise-logos' and authz.has_permission('network.manage'));
-- Leitura: só de franquias que o usuário já enxerga (a subconsulta respeita a RLS de franchises).
create policy franchise_logos_read on storage.objects for select to authenticated using (
  bucket_id = 'franchise-logos'
  and exists (select 1 from public.franchises f where f.id::text = (storage.foldername(storage.objects.name))[1])
);
