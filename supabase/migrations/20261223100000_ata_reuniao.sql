-- Ata de reunião: categoria própria na biblioteca de Documentos + data da reunião.
-- As reuniões com os franqueados são gravadas; a ata (PDF ou Word) é enviada como documento, com audiência por franquia.
-- Nada de novo em permissões: valem as mesmas regras de Documentos (content.edit/content.publish, RLS por audiência).

insert into public.document_categories(name, position) values ('Ata de reunião', 25) on conflict (name) do nothing;

alter table public.documents
  add column meeting_date date check (meeting_date is null or meeting_date between date '2020-01-01' and date '2100-01-01');
create index documents_meeting_date_idx on public.documents(meeting_date desc) where meeting_date is not null;

grant update (title, description, category_id, meeting_date) on public.documents to authenticated;
