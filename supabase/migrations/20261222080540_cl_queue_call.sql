-- Queue ticket SMS and "call next" for today's queue (star feature CL1, build steps 1-3).
-- cl_visits already numbers each day's queue per clinic (cl_open_visit), so this adds only:
--   * cl_queue_state: the number being served now, one row per clinic per day (read-only for clients);
--   * on cl_visits: the phone the ticket went to, when it was sent, and whether the "almost your turn" SMS went;
--   * cl_send_ticket(visit, phone): reception texts the queue number and how many are ahead (at most once per visit);
--   * cl_call_next(): the next waiting number goes to the doctor (cancelled and finished numbers are skipped),
--     and the ticketed patient two places behind gets one "almost your turn" SMS;
--   * cl_requeue(visit): a patient who missed the turn goes to the back with a new number (one re-ticket SMS
--     if a ticket was sent; no second "almost" message).
-- SMS bodies carry the clinic name and numbers only: no patient name, no complaint, no doctor.
-- Roles: owner, manager, or the clinical roles reception and doctor. Lab staff are refused.

create table public.cl_queue_state (
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  queue_date date not null,
  now_serving int not null default 0 check (now_serving >= 0),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, queue_date)
);
alter table public.cl_queue_state enable row level security;
create policy cl_queue_state_sel on public.cl_queue_state for select to authenticated
  using (tenant_id = (select private.current_tenant()));
revoke all on public.cl_queue_state from anon;
revoke insert, update, delete, truncate on public.cl_queue_state from authenticated;

alter table public.cl_visits
  add column ticket_phone text,
  add column ticket_sent_at timestamptz,
  add column almost_sent boolean not null default false;

create function private.cl_require_queue_role(p_tenant uuid) returns void
language plpgsql stable set search_path = public, private as $$
begin
  if private.current_app_role() in ('owner','manager') then return; end if;
  if exists (select 1 from cl_staff_roles where tenant_id = p_tenant and user_id = auth.uid() and clinical_role in ('reception','doctor')) then
    return;
  end if;
  raise exception 'not_allowed' using errcode = '42501';
end $$;
revoke all on function private.cl_require_queue_role(uuid) from public, anon, authenticated;

-- SMS text in the clinic's language. 'ticket' = number + people ahead; 'almost' = two to go.
create function private.cl_queue_sms(p_tenant uuid, p_kind text, p_no int, p_ahead int) returns text
language plpgsql stable set search_path = public, private as $$
declare v_clinic text; v_lang text;
begin
  select t.name, coalesce(t.default_lang, 'am') into v_clinic, v_lang from tenants t where t.id = p_tenant;
  if v_lang not in ('am','om','en') then v_lang := 'am'; end if;
  if p_kind = 'ticket' then
    return case v_lang
      when 'om' then format('%s: Lakkoofsi tarree keessanii %s. Isin dura nama %s jira.', v_clinic, p_no, p_ahead)
      when 'en' then format('%s: Your queue number is %s. %s ahead of you.', v_clinic, p_no, p_ahead)
      else format('%s፡ ተራ ቁጥርዎ %s። ከፊትዎ %s ሰው አለ።', v_clinic, p_no, p_ahead)
    end;
  end if;
  return case v_lang
    when 'om' then format('%s: Lakk. %s, namni 2 qofatu isin dura jira. Gara kilinikaa dhufaa.', v_clinic, p_no)
    when 'en' then format('%s: No. %s, 2 more before you. Please come to the clinic.', v_clinic, p_no)
    else format('%s፡ ቁ. %s፣ በ2 ሰው ውስጥ ተራዎ ይደርሳል። ወደ ክሊኒኩ ይምጡ።', v_clinic, p_no)
  end;
end $$;
revoke all on function private.cl_queue_sms(uuid, text, int, int) from public, anon, authenticated;

create function private.cl_send_ticket(p_visit uuid, p_phone text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.cl_require_tenant();
  v_day date := (now() at time zone 'Africa/Addis_Ababa')::date;
  v cl_visits%rowtype;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[\s-]', '', 'g');
  v_ahead int;
begin
  perform private.cl_require_queue_role(v_tenant);
  v := private.cl_lock_visit(p_visit, v_tenant);
  if v.visit_date <> v_day or v.status <> 'waiting' then raise exception 'not_waiting'; end if;
  if v.ticket_sent_at is not null then raise exception 'ticket_sent'; end if;
  if v_phone !~ '^\+?[0-9]{9,15}$' then raise exception 'bad_phone'; end if;
  select count(*) into v_ahead from cl_visits
  where tenant_id = v_tenant and visit_date = v_day and status = 'waiting' and queue_no < v.queue_no;
  perform private.bot_queue_notification(v_tenant, 'sms', v_phone, private.cl_queue_sms(v_tenant, 'ticket', v.queue_no, v_ahead));
  update cl_visits set ticket_phone = v_phone, ticket_sent_at = now() where id = v.id;
  return jsonb_build_object('queue_no', v.queue_no, 'ahead', v_ahead);
end $$;
revoke all on function private.cl_send_ticket(uuid, text) from public, anon;
grant execute on function private.cl_send_ticket(uuid, text) to authenticated;

create function private.cl_call_next()
returns int language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.cl_require_tenant();
  v_day date := (now() at time zone 'Africa/Addis_Ababa')::date;
  v_serving int;
  v_next cl_visits%rowtype;
  v_soon cl_visits%rowtype;
begin
  perform private.cl_require_queue_role(v_tenant);
  insert into cl_queue_state (tenant_id, queue_date) values (v_tenant, v_day) on conflict do nothing;
  select now_serving into v_serving from cl_queue_state where tenant_id = v_tenant and queue_date = v_day for update;

  select * into v_next from cl_visits
  where tenant_id = v_tenant and visit_date = v_day and status = 'waiting' and queue_no > v_serving
  order by queue_no limit 1 for update;
  if not found then raise exception 'queue_empty'; end if;

  update cl_visits set status = 'with_doctor' where id = v_next.id;
  update cl_queue_state set now_serving = v_next.queue_no, updated_at = now() where tenant_id = v_tenant and queue_date = v_day;

  -- Two places behind the one just called: one "almost" SMS, only for a ticketed patient.
  select * into v_soon from cl_visits
  where tenant_id = v_tenant and visit_date = v_day and status = 'waiting' and queue_no > v_next.queue_no
  order by queue_no offset 1 limit 1 for update;
  if found and not v_soon.almost_sent and v_soon.ticket_phone is not null then
    perform private.bot_queue_notification(v_tenant, 'sms', v_soon.ticket_phone, private.cl_queue_sms(v_tenant, 'almost', v_soon.queue_no, 2));
    update cl_visits set almost_sent = true where id = v_soon.id;
  end if;
  return v_next.queue_no;
end $$;
revoke all on function private.cl_call_next() from public, anon;
grant execute on function private.cl_call_next() to authenticated;

create function private.cl_requeue(p_visit uuid)
returns int language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.cl_require_tenant();
  v_day date := (now() at time zone 'Africa/Addis_Ababa')::date;
  v cl_visits%rowtype;
  v_no int;
  v_ahead int;
begin
  perform private.cl_require_queue_role(v_tenant);
  v := private.cl_lock_visit(p_visit, v_tenant);
  if v.visit_date <> v_day or v.status not in ('waiting','with_doctor') then raise exception 'not_waiting'; end if;
  -- Same lock as cl_open_visit, so a new arrival and a requeue never take the same number.
  perform pg_advisory_xact_lock(hashtextextended('cl_queue:' || v_tenant::text || v_day::text, 0));
  select coalesce(max(queue_no), 0) + 1 into v_no from cl_visits where tenant_id = v_tenant and visit_date = v_day;
  update cl_visits set queue_no = v_no, status = 'waiting', almost_sent = (ticket_sent_at is not null) where id = v.id;
  if v.ticket_sent_at is not null and v.ticket_phone is not null then
    select count(*) into v_ahead from cl_visits
    where tenant_id = v_tenant and visit_date = v_day and status = 'waiting' and queue_no < v_no;
    perform private.bot_queue_notification(v_tenant, 'sms', v.ticket_phone, private.cl_queue_sms(v_tenant, 'ticket', v_no, v_ahead));
  end if;
  return v_no;
end $$;
revoke all on function private.cl_requeue(uuid) from public, anon;
grant execute on function private.cl_requeue(uuid) to authenticated;

create function public.cl_send_ticket(p_visit uuid, p_phone text)
returns jsonb language sql security invoker set search_path = public, private as $$ select private.cl_send_ticket(p_visit, p_phone) $$;
create function public.cl_call_next()
returns int language sql security invoker set search_path = public, private as $$ select private.cl_call_next() $$;
create function public.cl_requeue(p_visit uuid)
returns int language sql security invoker set search_path = public, private as $$ select private.cl_requeue(p_visit) $$;
revoke all on function public.cl_send_ticket(uuid, text), public.cl_call_next(), public.cl_requeue(uuid) from public, anon;
grant execute on function public.cl_send_ticket(uuid, text), public.cl_call_next(), public.cl_requeue(uuid) to authenticated;
