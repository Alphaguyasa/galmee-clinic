-- cl_owner_summary: the clinic's row of the owner-summary contract (E3 step 12), read by the Telegram bot's /today
-- and /owed. One row per clinic tenant the caller can see (security_invoker), for today in Africa/Addis_Ababa.
-- FIGURES ONLY: no patient names, card numbers, phones, diagnoses, notes or lab results ever cross this view.
--   tx_count / sales_total = visits today (not cancelled) and the services billed on them
--   cash_total             = clinic payments taken in cash today (visit bills and debt repayments)
--   credit_total           = left unpaid on visits closed today (posted as patient debt)
--   owed_total             = all patient debt (customer_balances), as a total only
--   attention_count        = lab orders still waiting for results
--   extra                  = telebirr_total, other_total, collected_total, waiting_now, visits_done_today
create or replace view public.cl_owner_summary with (security_invoker = true) as
with bounds as (
  select x.d as day,
         (x.d::timestamp at time zone 'Africa/Addis_Ababa') as t0,
         ((x.d + 1)::timestamp at time zone 'Africa/Addis_Ababa') as t1
    from (select (now() at time zone 'Africa/Addis_Ababa')::date as d) x
)
select t.id as tenant_id,
       b.day,
       coalesce(v.n, 0)::integer as tx_count,
       coalesce(v.billed, 0)::numeric(14,2) as sales_total,
       coalesce(p.cash, 0)::numeric(14,2) as cash_total,
       coalesce(cv.debt, 0)::numeric(14,2) as credit_total,
       coalesce(o.owed, 0)::numeric(14,2) as owed_total,
       coalesce(lo.n, 0)::integer as attention_count,
       jsonb_build_object(
         'telebirr_total', coalesce(p.telebirr, 0)::numeric(14,2),
         'other_total', coalesce(p.other, 0)::numeric(14,2),
         'collected_total', coalesce(p.total, 0)::numeric(14,2),
         'waiting_now', coalesce(v.waiting, 0),
         'visits_done_today', coalesce(v.done, 0)
       ) as extra
  from public.tenants t
 cross join bounds b
  left join lateral (
    select count(*) as n, sum(vi.services_total) as billed,
           count(*) filter (where vi.status in ('waiting', 'with_doctor', 'lab')) as waiting,
           count(*) filter (where vi.status = 'done') as done
      from public.cl_visits vi
     where vi.tenant_id = t.id and vi.visit_date = b.day and vi.status <> 'cancelled'
  ) v on true
  left join lateral (
    select sum(vi.debt_posted) as debt
      from public.cl_visits vi
     where vi.tenant_id = t.id and vi.closed_at >= b.t0 and vi.closed_at < b.t1
  ) cv on true
  left join lateral (
    select sum(pa.amount) as total,
           sum(pa.amount) filter (where pa.method = 'cash') as cash,
           sum(pa.amount) filter (where pa.method = 'telebirr') as telebirr,
           sum(pa.amount) filter (where pa.method not in ('cash', 'telebirr')) as other
      from public.payments pa
     where pa.tenant_id = t.id and pa.created_at >= b.t0 and pa.created_at < b.t1
       and (pa.ref_table = 'cl_visits' or (pa.ref_table is null and pa.customer_id is not null))
  ) p on true
  left join lateral (
    select sum(cb.balance) filter (where cb.balance > 0) as owed
      from public.customer_balances cb
     where cb.tenant_id = t.id
  ) o on true
  left join lateral (
    select count(*) as n from public.cl_lab_orders lo where lo.tenant_id = t.id and lo.status = 'requested'
  ) lo on true
 where t.vertical = 'clinic';

revoke all on public.cl_owner_summary from public, anon, authenticated;
grant select on public.cl_owner_summary to authenticated, service_role;
