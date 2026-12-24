-- cl_reopen_bill test. Run AFTER the migration (or in one rolled-back block with it); it RAISES so everything rolls back.
do $t$
declare ta uuid; tb uuid; uo uuid := gen_random_uuid(); ur uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); ca uuid; pa uuid; v uuid; s1 uuid; s2 uuid; l2 uuid; vd uuid;
  r text := ''; msg text; n numeric; x record; ref1 uuid := gen_random_uuid(); ref2 uuid := gen_random_uuid(); y timestamptz := now() - interval '1 day';
begin
  insert into auth.users(id, aud, role, email) select u, 'authenticated', 'authenticated', u || '@test.invalid' from unnest(array[uo, ur, ub]) u;
  insert into public.tenants(name, vertical) values ('RB A', 'clinic') returning id into ta;
  insert into public.tenants(name, vertical) values ('RB B', 'clinic') returning id into tb;
  insert into public.profiles(user_id, tenant_id, full_name, role) values (uo, ta, 'Owner', 'owner'), (ur, ta, 'Desk', 'staff'), (ub, tb, 'B owner', 'owner');
  insert into public.cl_staff_roles(tenant_id, user_id, clinical_role) values (ta, ur, 'reception');
  insert into public.customers(tenant_id, name) values (ta, 'P') returning id into ca;
  insert into public.cl_patients(tenant_id, card_no, customer_id, full_name) values (ta, 1, ca, 'Patient A') returning id into pa;
  insert into public.cl_services(tenant_id, name, kind, price) values (ta, 'Consultation', 'consultation', 200) returning id into s1;
  insert into public.cl_services(tenant_id, name, kind, price) values (ta, 'Injection', 'procedure', 150) returning id into s2;
  insert into public.cl_visits(tenant_id, patient_id, queue_no, visit_date, status) values (ta, pa, 1, current_date - 1, 'with_doctor') returning id into v;

  -- Yesterday the desk billed the injection twice: 500, paid 500.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ur, 'role', 'authenticated')::text, true);
  perform public.cl_add_service(v, s1, 1, null, gen_random_uuid()); perform public.cl_add_service(v, s2, 1, null, gen_random_uuid());
  l2 := public.cl_add_service(v, s2, 1, null, gen_random_uuid());
  perform public.cl_close_visit_and_bill(v, 500, 'cash', null, null, ref1);
  begin perform public.cl_reopen_bill(v, 'Billed twice'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'desk=' || msg || ' (expect not_allowed); ';
  perform set_config('role', 'postgres', true);
  update public.payments set created_at = y where ref_id = v; update public.cl_visits set closed_at = y where id = v;
  perform set_config('role', 'authenticated', true);

  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  begin perform public.cl_reopen_bill(v, 'Not mine'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'other clinic=' || msg || ' (expect visit_not_found); ';
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);
  begin perform public.cl_reopen_bill(v, ' x '); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'no reason=' || msg || ' (expect reason_required); ';
  vd := public.cl_reopen_bill(v, ' Injection   billed twice ');
  select status || '/' || trim_scale(paid_total) || '/' || trim_scale(debt_posted) || '/' || (closed_at is null) into msg from public.cl_visits where id = v; r := r || 'open again=' || msg || ' (expect with_doctor/0/0/true); ';
  begin perform public.cl_reopen_bill(v, 'Again'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'twice=' || msg || ' (expect not_closed); ';
  select * into x from public.cl_bill_voids where id = vd;
  r := r || 'kept=' || trim_scale(x.services_total) || '/' || trim_scale(x.paid_total) || '/' || x.reason || '/' || x.created_by_name || '/' || (x.paid_by = ur) || ' (expect 500/500/Injection billed twice/Owner/true); ';
  -- The desk's phone sends the first closing once more: nothing happens.
  perform public.cl_close_visit_and_bill(v, 500, 'cash', null, null, ref1);
  select status into msg from public.cl_visits where id = v; r := r || 'old closing sent again=' || msg || ' (expect with_doctor); ';
  perform public.cl_reverse_service(l2);
  perform public.cl_close_visit_and_bill(v, 300, 'cash', null, null, ref2);
  select status || '/' || trim_scale(services_total) || '/' || trim_scale(paid_total) || '/' || trim_scale(debt_posted) || '/' || (closed_at = y) into msg from public.cl_visits where id = v;
  r := r || 'right bill=' || msg || ' (expect done/350/300/50/true); ';
  select trim_scale(sum(p.amount)) || '/' || count(*) || '/' || bool_and(p.user_id = ur) into msg from public.payments p where p.tenant_id = ta and p.ref_table = 'cl_visits' and p.created_at = y;
  r := r || 'yesterday''s drawer=' || msg || ' (expect 300/1/true); ';
  select coalesce(cash_total, 0), owed_total, credit_total into x from public.cl_owner_summary where tenant_id = ta;
  r := r || 'today cash/owed/credit=' || trim_scale(x.coalesce) || '/' || trim_scale(x.owed_total) || '/' || trim_scale(x.credit_total) || ' (expect 0/50/0); ';

  -- He pays 20 of the 50; then it turns out he owed nothing.
  perform set_config('role', 'postgres', true); -- the two rows core record_repayment writes
  insert into public.payments(tenant_id, customer_id, amount, method, user_id) values (ta, ca, 20, 'cash', uo);
  insert into public.credit_ledger(tenant_id, customer_id, type, amount, ref_table) values (ta, ca, 'repayment', 20, 'payments');
  perform set_config('role', 'authenticated', true);
  perform public.cl_reopen_bill(v, 'Wrong again');
  select sum(case when type = 'debt' then amount else -amount end) into n from public.credit_ledger where customer_id = ca; r := r || 'his 20 stays his=' || trim_scale(n) || ' (expect -20); ';
  perform public.cl_close_visit_and_bill(v, 300, 'telebirr', null, null, gen_random_uuid());
  select sum(case when type = 'debt' then amount else -amount end) into n from public.credit_ledger where customer_id = ca; r := r || 'closed with 50 on credit again=' || trim_scale(n) || ' (expect 30); ';
  perform public.cl_reopen_bill(v, 'Method wrong');
  perform public.cl_close_visit_and_bill(v, 100, 'telebirr', null, null, gen_random_uuid());
  select sum(case when type = 'debt' then amount else -amount end) into n from public.credit_ledger where customer_id = ca; r := r || 'closed with 250 on credit=' || trim_scale(n) || ' (expect 230); ';
  perform public.cl_reopen_bill(v, 'Wrong patient');
  perform public.cl_set_visit_status(v, 'cancelled');
  select sum(case when type = 'debt' then amount else -amount end) into n from public.credit_ledger where customer_id = ca; r := r || 'cancelled=' || trim_scale(n) || ' (expect -20); ';
  select count(*) into n from public.payments p where p.tenant_id = ta and p.ref_table = 'cl_visits'; r := r || 'no bill money left=' || n || ' (expect 0); ';
  select count(*) into n from public.payments p where p.tenant_id = ta; r := r || 'every payment kept=' || n || ' (expect 5); ';

  begin update public.cl_bill_voids set reason = 'other'; msg := 'ok'; exception when insufficient_privilege then msg := 'denied'; end; r := r || 'edit=' || msg || ' (expect denied); ';
  begin insert into public.cl_bill_voids(tenant_id, visit_id, services_total, paid_total, debt_posted, closed_at, reason, created_by) values (ta, v, 1, 1, 0, now(), 'abc', uo); msg := 'ok'; exception when insufficient_privilege then msg := 'denied'; end; r := r || 'insert=' || msg || ' (expect denied); ';
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  select count(*) into n from public.cl_bill_voids; r := r || 'other clinic sees=' || n || ' (expect 0); ';
  perform set_config('role', 'anon', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform public.cl_reopen_bill(v, 'Nobody'); msg := 'ok'; exception when insufficient_privilege then msg := 'denied'; end; r := r || 'signed out=' || msg || ' (expect denied); ';
  perform set_config('role', 'postgres', true);
  raise exception 'RESULTS: %', r;
end $t$;
