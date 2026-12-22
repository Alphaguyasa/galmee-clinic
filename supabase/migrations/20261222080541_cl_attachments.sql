-- cl_attachments: files on the patient card (lab printouts, imaging reports, referral letters, photos of old
-- paper records). ROADMAP "Attachments upload on the patient card".
--
-- Who: the same people who may see lab data today, doctors and lab staff of this clinic (cl_staff_roles),
-- whatever their core role. Reception and anyone without a clinical role see nothing.
--
-- Storage: private bucket 'cl-attachments', 5 MB per file, JPEG/PNG/WebP/PDF only. Object name is exactly
-- "<tenant uuid>/<patient uuid>/<file uuid>.<jpg|png|webp|pdf>". Upload and read only inside the caller's own
-- clinic folder; no update and no delete policy: a medical file is never replaced or erased from the app.
--
-- Table: cl_attachments holds one row per file (kind, title, size). Rows are written only by
-- cl_add_attachment (checks the role, the patient, that the path is this clinic's and this patient's,
-- and that the file was really uploaded). cl_remove_attachment hides a row (removed_at/removed_by; the
-- uploader within 24 hours, or any doctor); the file itself stays for the record.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cl-attachments', 'cl-attachments', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists cl_attachments_insert on storage.objects;
create policy cl_attachments_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cl-attachments'
    and (storage.foldername(name))[1] = (select private.current_tenant())::text
    and ((select private.cl_has_role('doctor')) or (select private.cl_has_role('lab')))
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$'
  );

drop policy if exists cl_attachments_select on storage.objects;
create policy cl_attachments_select on storage.objects for select to authenticated
  using (
    bucket_id = 'cl-attachments'
    and (storage.foldername(name))[1] = (select private.current_tenant())::text
    and ((select private.cl_has_role('doctor')) or (select private.cl_has_role('lab')))
  );

-- cl_attachments already exists (cl_schema, 0 rows live on 2026-12-20): id, tenant_id, patient_id, visit_id,
-- storage_path, title, mime_type, uploaded_by, created_at; read + direct insert for doctors and lab.
-- This adds the kind, the size and a hidden flag, and moves writes to the RPC below (direct insert closed,
-- so a row always points at a file that was really uploaded to this clinic's folder for this patient).
alter table public.cl_attachments
  add column kind text not null default 'other' check (kind in ('lab','imaging','referral','record','other')),
  add column bytes int check (bytes > 0 and bytes <= 5242880),
  add column removed_at timestamptz,
  add column removed_by uuid;
alter table public.cl_attachments
  add constraint cl_attachments_mime_check check (mime_type in ('image/jpeg','image/png','image/webp','application/pdf'));
create index cl_attachments_recent_idx on public.cl_attachments (tenant_id, patient_id, created_at desc);
drop policy if exists cl_attachments_insert on public.cl_attachments;
revoke insert, update, delete, truncate, references, trigger on public.cl_attachments from authenticated;
grant select on public.cl_attachments to authenticated;

create or replace function private.cl_add_attachment_impl(p_patient uuid, p_path text, p_kind text, p_title text, p_mime text, p_bytes int)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.core_require_tenant();
  v_id uuid;
begin
  if not (private.cl_has_role('doctor') or private.cl_has_role('lab')) then
    raise exception 'not_permitted' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cl_patients p where p.id = p_patient and p.tenant_id = v_tenant) then
    raise exception 'patient_not_found' using errcode = 'P0002';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_tenant::text or split_part(p_path, '/', 2) <> p_patient::text then
    raise exception 'bad_path' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'cl-attachments' and o.name = p_path) then
    raise exception 'file_missing' using errcode = '22023';
  end if;
  insert into public.cl_attachments (tenant_id, patient_id, storage_path, kind, title, mime_type, bytes, uploaded_by)
    values (v_tenant, p_patient, p_path, p_kind, btrim(p_title), p_mime, p_bytes, auth.uid())
    on conflict (tenant_id, storage_path) do nothing
    returning id into v_id;
  if v_id is null then
    select a.id into v_id from public.cl_attachments a where a.storage_path = p_path and a.tenant_id = v_tenant;
  end if;
  return v_id;
end $$;
revoke all on function private.cl_add_attachment_impl(uuid, text, text, text, text, int) from public, anon, authenticated;
grant execute on function private.cl_add_attachment_impl(uuid, text, text, text, text, int) to authenticated;

create or replace function public.cl_add_attachment(p_patient uuid, p_path text, p_kind text, p_title text, p_mime text, p_bytes int)
returns uuid
language sql
security invoker
set search_path = public, private
as $$ select private.cl_add_attachment_impl(p_patient, p_path, p_kind, p_title, p_mime, p_bytes) $$;
revoke all on function public.cl_add_attachment(uuid, text, text, text, text, int) from public, anon;
grant execute on function public.cl_add_attachment(uuid, text, text, text, text, int) to authenticated;

create or replace function private.cl_remove_attachment_impl(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.core_require_tenant();
  a public.cl_attachments;
begin
  select * into a from public.cl_attachments x where x.id = p_id and x.tenant_id = v_tenant for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (private.cl_has_role('doctor')
          or (a.uploaded_by = auth.uid() and a.created_at > now() - interval '24 hours'
              and (private.cl_has_role('doctor') or private.cl_has_role('lab')))) then
    raise exception 'not_permitted' using errcode = '42501';
  end if;
  update public.cl_attachments set removed_at = coalesce(removed_at, now()), removed_by = coalesce(removed_by, auth.uid())
   where id = p_id;
  return true;
end $$;
revoke all on function private.cl_remove_attachment_impl(uuid) from public, anon, authenticated;
grant execute on function private.cl_remove_attachment_impl(uuid) to authenticated;

create or replace function public.cl_remove_attachment(p_id uuid)
returns boolean
language sql
security invoker
set search_path = public, private
as $$ select private.cl_remove_attachment_impl(p_id) $$;
revoke all on function public.cl_remove_attachment(uuid) from public, anon;
grant execute on function public.cl_remove_attachment(uuid) to authenticated;
