-- cl_reopen_bill: correct a bill after the visit was closed (a service forgotten or billed twice, the wrong amount or method,
-- the wrong patient). Until now a closed visit could never change, so the patient's debt, the income and the drawer stayed wrong.
--
-- * cl_reopen_bill(visit, reason), owner and managers: the visit is open again with its services; add or take off what was
--   wrong and close it again with the right money, or cancel it.
-- * Nothing is deleted. cl_bill_voids keeps the first bill (total, paid, on credit), the reason, who and when. Its payments
--   stay with ref_table = 'cl_bill_voids', so no report counts them; a debt gets the line that takes it back right after it.
-- * The corrected bill belongs to the day and the person of the first one: the money was in that drawer. When the patient pays
--   more today, close the bill with what was paid then and record the rest as a payment today.
-- * What the patient paid back meanwhile stays his: the new bill is worked out on top of it.
-- cl_close_visit_and_bill is the live text (md5 abb86331...) with that date and person.

create table public.cl_bill_voids (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  visit_id uuid not null,
  services_total numeric(14,2) not null,
  paid_total numeric(14,2) not null,
  debt_posted numeric(14,2) not null,
  closed_at timestamptz not null,
  paid_by uuid,
  reason text not null check (char_length(reason) between 3 and 200),
  created_by uuid not null,
  created_by_name text,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (tenant_id, visit_id) references public.cl_visits(tenant_id, id) on delete cascade
);
create index cl_bill_voids_visit_idx on public.cl_bill_voids (tenant_id, visit_id, created_at);

alter table public.cl_bill_voids enable row level security;
revoke all on public.cl_bill_voids from anon, authenticated;
grant select on public.cl_bill_voids to authenticated;
create policy cl_bill_voids_sel on public.cl_bill_voids for select to authenticated using (tenant_id = (select private.current_tenant()));

create or replace function private.cl_close_visit_and_bill(p_visit uuid, p_paid numeric, p_method pay_method, p_reference text, p_due date, p_close_ref uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.cl_require_tenant();
  v_visit cl_visits%rowtype;
  v_customer uuid;
  v_paid numeric := coalesce(p_paid, 0);
  v_left numeric;
  v_first cl_bill_voids%rowtype;
begin
  if p_close_ref is not null and exists (select 1 from cl_visits where tenant_id = v_tenant and close_ref = p_close_ref) then return; end if;
  v_visit := private.cl_lock_visit(p_visit, v_tenant);
  if v_visit.status in ('done','cancelled') then raise exception 'visit_closed'; end if;
  if exists (select 1 from cl_lab_orders where tenant_id = v_tenant and visit_id = p_visit and status = 'requested') then raise exception 'lab_pending'; end if;
  if v_paid < 0 then raise exception 'bad_amount'; end if;
  if v_paid > v_visit.services_total then raise exception 'overpayment'; end if;
  v_left := v_visit.services_total - v_paid;
  if v_left > 0 and private.current_app_role() not in ('owner','manager') then raise exception 'balance_due'; end if;
  select customer_id into v_customer from cl_patients where id = v_visit.patient_id and tenant_id = v_tenant;
  -- A corrected bill belongs to the day and the person of the first one, so that day's cash is right and today's too.
  select * into v_first from cl_bill_voids where tenant_id = v_tenant and visit_id = p_visit order by created_at limit 1;
  if v_paid > 0 then
    insert into payments(tenant_id, customer_id, amount, method, reference, ref_table, ref_id, user_id, created_at)
    values (v_tenant, v_customer, v_paid, p_method, nullif(btrim(p_reference), ''), 'cl_visits', p_visit, coalesce(v_first.paid_by, auth.uid()), coalesce(v_first.closed_at, now()));
  end if;
  if v_left > 0 then
    insert into credit_ledger(tenant_id, customer_id, type, amount, due_date, ref_table, ref_id, user_id, created_at)
    values (v_tenant, v_customer, 'debt', v_left, p_due, 'cl_visits', p_visit, auth.uid(), coalesce(v_first.closed_at, now()));
  end if;
  update cl_visits set status = 'done', paid_total = v_paid, debt_posted = v_left, close_ref = p_close_ref, closed_at = coalesce(v_first.closed_at, now()) where id = p_visit;
end $$;

create function private.cl_reopen_bill(p_visit uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.cl_require_tenant();
  v_reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  v_visit cl_visits%rowtype;
  v_id uuid;
begin
  if private.current_app_role() is null or private.current_app_role() not in ('owner', 'manager') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(v_reason) not between 3 and 200 then raise exception 'reason_required' using errcode = '22023'; end if;
  v_visit := private.cl_lock_visit(p_visit, v_tenant);
  if v_visit.status <> 'done' then raise exception 'not_closed'; end if;

  insert into cl_bill_voids (tenant_id, visit_id, services_total, paid_total, debt_posted, closed_at, paid_by, reason, created_by, created_by_name)
  values (v_tenant, p_visit, v_visit.services_total, v_visit.paid_total, v_visit.debt_posted, coalesce(v_visit.closed_at, v_visit.opened_at),
          (select p.user_id from payments p where p.tenant_id = v_tenant and p.ref_table = 'cl_visits' and p.ref_id = p_visit order by p.created_at limit 1),
          v_reason, auth.uid(), (select x.full_name from profiles x where x.user_id = auth.uid()))
  returning id into v_id;
  if v_visit.debt_posted > 0 then
    insert into credit_ledger (tenant_id, customer_id, type, amount, note, ref_table, ref_id, user_id, created_at)
    select v_tenant, c.customer_id, 'repayment', v_visit.debt_posted, v_reason, 'cl_bill_voids', v_id, auth.uid(), coalesce(v_visit.closed_at, v_visit.opened_at) + interval '1 millisecond'
      from cl_patients c where c.id = v_visit.patient_id and c.tenant_id = v_tenant;
  end if;
  update payments set ref_table = 'cl_bill_voids', ref_id = v_id where tenant_id = v_tenant and ref_table = 'cl_visits' and ref_id = p_visit;
  -- close_ref stays: a phone that sends the first closing once more must not close the visit again.
  update cl_visits set status = 'with_doctor', paid_total = 0, debt_posted = 0, closed_at = null where id = p_visit and tenant_id = v_tenant;
  return v_id;
end $$;
create function public.cl_reopen_bill(p_visit uuid, p_reason text) returns uuid language sql security invoker set search_path = public, private as
$$ select private.cl_reopen_bill(p_visit, p_reason) $$;
revoke all on function private.cl_reopen_bill(uuid, text) from public, anon;
revoke all on function public.cl_reopen_bill(uuid, text) from public, anon;
grant execute on function private.cl_reopen_bill(uuid, text) to authenticated;
grant execute on function public.cl_reopen_bill(uuid, text) to authenticated;

do $$
begin
  if to_regprocedure('private.apply_write_locks()') is not null then perform private.apply_write_locks(); end if;
  if to_regprocedure('private.apply_hold_policies()') is not null then perform private.apply_hold_policies(); end if;
end $$;
