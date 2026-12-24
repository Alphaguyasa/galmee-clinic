-- Which doctor a visit belongs to. Until now only a checked-in appointment carried one, so walk-in visits had none and
-- income by doctor had a large "no doctor" row.
--
-- * The doctor who writes the first notes of a visit becomes its doctor, when it has none.
-- * cl_set_visit_doctor: reception, a doctor, the owner or a manager set or correct it; once the visit is billed only the
--   owner or a manager, because clinics pay doctors by it.
-- * Visits from before: those without a doctor get the author of their notes. Nothing that has a doctor changes.

create function private.cl_notes_set_doctor() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.cl_visits v set doctor_id = new.author_id
    where v.id = new.visit_id and v.tenant_id = new.tenant_id and v.doctor_id is null
      and exists (select 1 from public.cl_staff_roles r where r.tenant_id = new.tenant_id and r.user_id = new.author_id and r.clinical_role = 'doctor');
  return null;
end $$;
revoke all on function private.cl_notes_set_doctor() from public, anon, authenticated;
create trigger cl_notes_set_doctor after insert on public.cl_visit_notes for each row execute function private.cl_notes_set_doctor();

create function private.cl_set_visit_doctor(p_visit uuid, p_doctor uuid)
returns void language plpgsql security definer set search_path = 'public', 'private' as $$
declare v_tenant uuid := private.cl_require_tenant(); v_visit public.cl_visits%rowtype; v_office boolean := private.current_app_role()::text in ('owner', 'manager');
begin
  if not (v_office or private.cl_has_role('reception') or private.cl_has_role('doctor')) then raise exception 'not_allowed' using errcode = '42501'; end if;
  v_visit := private.cl_lock_visit(p_visit, v_tenant);
  if v_visit.status = 'cancelled' then raise exception 'visit_closed'; end if;
  if v_visit.status = 'done' and not v_office then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_doctor is not null and not exists (select 1 from public.cl_staff_roles r where r.tenant_id = v_tenant and r.user_id = p_doctor and r.clinical_role = 'doctor') then
    raise exception 'doctor_not_found' using errcode = 'P0002';
  end if;
  update public.cl_visits set doctor_id = p_doctor where id = p_visit and tenant_id = v_tenant;
end $$;
create function public.cl_set_visit_doctor(p_visit uuid, p_doctor uuid)
returns void language sql security invoker set search_path = '' as $$ select private.cl_set_visit_doctor(p_visit, p_doctor) $$;
-- The app asks this to know whether the choice can be shown.
create function public.cl_visit_doctor_ready() returns boolean language sql stable security invoker set search_path = '' as $$ select true $$;
revoke all on function private.cl_set_visit_doctor(uuid, uuid), public.cl_set_visit_doctor(uuid, uuid), public.cl_visit_doctor_ready() from public, anon;
grant execute on function private.cl_set_visit_doctor(uuid, uuid), public.cl_set_visit_doctor(uuid, uuid), public.cl_visit_doctor_ready() to authenticated;

update public.cl_visits v set doctor_id = n.author_id
  from public.cl_visit_notes n
  where n.visit_id = v.id and n.tenant_id = v.tenant_id and v.doctor_id is null
    and exists (select 1 from public.cl_staff_roles r where r.tenant_id = v.tenant_id and r.user_id = n.author_id and r.clinical_role = 'doctor');
