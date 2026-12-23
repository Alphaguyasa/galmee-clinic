-- cl_alerts_vitals: allergies and long-term illness on the patient card, and vital signs per visit.
-- Until now a doctor could write a penicillin allergy only inside one visit's notes, where the next visit does not show it.
--
-- cl_patient_alerts
-- * kind 'allergy', 'condition' (long-term illness) or 'none_known' ("asked: no known allergies").
-- * Doctors add and end them; doctors and the lab read them. Reception does not (it is clinical).
-- * Nothing is erased: an alert is ended with who and when. Adding an allergy ends "none known"; "none known" is refused
--   while an allergy stands. The same alert twice answers with the first.
-- cl_vitals
-- * Anyone with a clinical role takes them (in a small clinic the front desk weighs the patient). Doctors read all;
--   the others only what they took themselves.
-- * Impossible numbers are refused (a slipped comma), not judged. A wrong entry is struck out by whoever took it, or a
--   doctor, and stays stored.

create table public.cl_patient_alerts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  patient_id uuid not null,
  kind text not null check (kind in ('allergy', 'condition', 'none_known')),
  label text not null check (char_length(label) <= 120 and (kind = 'none_known') = (label = '')),
  detail text check (char_length(detail) <= 200),
  added_by uuid not null default auth.uid(),
  added_at timestamptz not null default now(),
  ended_by uuid,
  ended_at timestamptz,
  foreign key (tenant_id, patient_id) references public.cl_patients(tenant_id, id) on delete cascade,
  check ((ended_at is null) = (ended_by is null))
);
create unique index cl_patient_alerts_live_idx on public.cl_patient_alerts (tenant_id, patient_id, kind, lower(label)) where ended_at is null;

create table public.cl_vitals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  visit_id uuid not null,
  patient_id uuid not null,
  temperature numeric(3,1) check (temperature between 30 and 45),
  systolic smallint check (systolic between 40 and 300),
  diastolic smallint check (diastolic between 20 and 200),
  pulse smallint check (pulse between 20 and 300),
  respiration smallint check (respiration between 4 and 120),
  oxygen smallint check (oxygen between 30 and 100),
  weight_kg numeric(5,2) check (weight_kg between 0.3 and 400),
  height_cm numeric(4,1) check (height_cm between 20 and 250),
  client_ref uuid not null,
  taken_by uuid not null default auth.uid(),
  taken_at timestamptz not null default now(),
  struck_by uuid,
  struck_at timestamptz,
  foreign key (tenant_id, visit_id) references public.cl_visits(tenant_id, id) on delete cascade,
  foreign key (tenant_id, patient_id) references public.cl_patients(tenant_id, id) on delete cascade,
  unique (tenant_id, client_ref),
  check (coalesce(temperature, systolic, pulse, respiration, oxygen, weight_kg, height_cm) is not null),
  check ((systolic is null) = (diastolic is null) and (systolic is null or systolic > diastolic)),
  check ((struck_at is null) = (struck_by is null))
);
create index cl_vitals_patient_idx on public.cl_vitals (tenant_id, patient_id, taken_at desc);
create index cl_vitals_visit_idx on public.cl_vitals (tenant_id, visit_id);

alter table public.cl_patient_alerts enable row level security;
alter table public.cl_vitals enable row level security;
revoke all on public.cl_patient_alerts, public.cl_vitals from anon;
revoke insert, update, delete, truncate on public.cl_patient_alerts, public.cl_vitals from authenticated;
grant select on public.cl_patient_alerts, public.cl_vitals to authenticated;
create policy cl_patient_alerts_read on public.cl_patient_alerts for select to authenticated
  using (tenant_id = (select private.current_tenant()) and ((select private.cl_has_role('doctor')) or (select private.cl_has_role('lab'))));
create policy cl_vitals_read on public.cl_vitals for select to authenticated
  using (tenant_id = (select private.current_tenant()) and ((select private.cl_has_role('doctor')) or taken_by = (select auth.uid())));

create function private.cl_add_alert(p_patient uuid, p_kind text, p_label text, p_detail text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.cl_require_tenant();
  v_label text := coalesce(btrim(p_label), '');
  v_id uuid;
begin
  if not private.cl_has_role('doctor') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('allergy', 'condition', 'none_known') then raise exception 'bad_alert' using errcode = '22023'; end if;
  if p_kind = 'none_known' then v_label := ''; end if;
  if (p_kind <> 'none_known' and char_length(v_label) not between 2 and 120) or char_length(btrim(p_detail)) > 200 then raise exception 'bad_alert' using errcode = '22023'; end if;
  perform 1 from cl_patients where id = p_patient and tenant_id = v_tenant for update;
  if not found then raise exception 'patient_not_found' using errcode = 'P0002'; end if;
  if p_kind = 'none_known' and exists (select 1 from cl_patient_alerts where tenant_id = v_tenant and patient_id = p_patient and kind = 'allergy' and ended_at is null) then
    raise exception 'has_allergy' using errcode = '22023';
  end if;
  select id into v_id from cl_patient_alerts where tenant_id = v_tenant and patient_id = p_patient and kind = p_kind and lower(label) = lower(v_label) and ended_at is null;
  if found then return v_id; end if;
  if p_kind = 'allergy' then
    update cl_patient_alerts set ended_at = now(), ended_by = auth.uid() where tenant_id = v_tenant and patient_id = p_patient and kind = 'none_known' and ended_at is null;
  end if;
  insert into cl_patient_alerts (tenant_id, patient_id, kind, label, detail) values (v_tenant, p_patient, p_kind, v_label, nullif(btrim(p_detail), '')) returning id into v_id;
  return v_id;
end $$;

create function private.cl_end_alert(p_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare v_tenant uuid := private.cl_require_tenant();
begin
  if not private.cl_has_role('doctor') then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform 1 from cl_patient_alerts where id = p_id and tenant_id = v_tenant;
  if not found then raise exception 'alert_not_found' using errcode = 'P0002'; end if;
  update cl_patient_alerts set ended_at = now(), ended_by = auth.uid() where id = p_id and tenant_id = v_tenant and ended_at is null;
end $$;

create function private.cl_add_vitals(p_visit uuid, p_values jsonb, p_client_ref uuid)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.cl_require_tenant();
  v_visit cl_visits%rowtype;
  v_id uuid;
begin
  if not (private.cl_has_role('doctor') or private.cl_has_role('lab') or private.cl_has_role('reception')) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_client_ref is null or jsonb_typeof(p_values) is distinct from 'object' then raise exception 'bad_vitals' using errcode = '22023'; end if;
  select * into v_visit from cl_visits where id = p_visit and tenant_id = v_tenant;
  if not found then raise exception 'visit_not_found' using errcode = 'P0002'; end if;
  if v_visit.status = 'cancelled' then raise exception 'visit_cancelled' using errcode = '22023'; end if;
  select id into v_id from cl_vitals where tenant_id = v_tenant and client_ref = p_client_ref;
  if found then return v_id; end if;
  begin
    insert into cl_vitals (tenant_id, visit_id, patient_id, temperature, systolic, diastolic, pulse, respiration, oxygen, weight_kg, height_cm, client_ref)
    values (v_tenant, p_visit, v_visit.patient_id, (p_values ->> 'temperature')::numeric, (p_values ->> 'systolic')::smallint, (p_values ->> 'diastolic')::smallint,
            (p_values ->> 'pulse')::smallint, (p_values ->> 'respiration')::smallint, (p_values ->> 'oxygen')::smallint, (p_values ->> 'weight_kg')::numeric, (p_values ->> 'height_cm')::numeric, p_client_ref)
    returning id into v_id;
  exception when check_violation or numeric_value_out_of_range or invalid_text_representation then raise exception 'bad_vitals' using errcode = '22023';
  end;
  return v_id;
end $$;

create function private.cl_strike_vitals(p_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare v_tenant uuid := private.cl_require_tenant(); v_by uuid;
begin
  select taken_by into v_by from cl_vitals where id = p_id and tenant_id = v_tenant;
  if not found then raise exception 'vitals_not_found' using errcode = 'P0002'; end if;
  if v_by <> auth.uid() and not private.cl_has_role('doctor') then raise exception 'not_allowed' using errcode = '42501'; end if;
  update cl_vitals set struck_at = now(), struck_by = auth.uid() where id = p_id and tenant_id = v_tenant and struck_at is null;
end $$;

create function public.cl_add_alert(p_patient uuid, p_kind text, p_label text default null, p_detail text default null) returns uuid language sql security invoker set search_path = public, private as
$$ select private.cl_add_alert(p_patient, p_kind, p_label, p_detail) $$;
create function public.cl_end_alert(p_id uuid) returns void language sql security invoker set search_path = public, private as $$ select private.cl_end_alert(p_id) $$;
create function public.cl_add_vitals(p_visit uuid, p_values jsonb, p_client_ref uuid) returns uuid language sql security invoker set search_path = public, private as
$$ select private.cl_add_vitals(p_visit, p_values, p_client_ref) $$;
create function public.cl_strike_vitals(p_id uuid) returns void language sql security invoker set search_path = public, private as $$ select private.cl_strike_vitals(p_id) $$;

do $$
declare f text;
begin
  foreach f in array array['cl_add_alert(uuid, text, text, text)', 'cl_end_alert(uuid)', 'cl_add_vitals(uuid, jsonb, uuid)', 'cl_strike_vitals(uuid)'] loop
    execute 'revoke all on function private.' || f || ', public.' || f || ' from public, anon';
    execute 'grant execute on function private.' || f || ', public.' || f || ' to authenticated';
  end loop;
  -- An unpaid or held clinic cannot write these either (core_bill_03).
  if to_regprocedure('private.apply_write_locks()') is not null then perform private.apply_write_locks(); end if;
end $$;
