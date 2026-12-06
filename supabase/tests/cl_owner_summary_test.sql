-- cl_owner_summary test. Run with Supabase `execute_sql` after the migration (or wrapped with it in one block);
-- it RAISES so everything rolls back. Uses the existing demo owners (no auth.users writes), adds two test
-- services, and compares before/after. Also checks that no patient name, phone or note text appears in the row.
do $$
declare
  tcl uuid := '3b7bbbee-370e-4311-9d3a-7d25d1c99d8d';  -- Galmee Clinic Demo
  us uuid := '8f5edbbe-1299-4699-8404-2c8971b85ea3';   -- its owner
  up uuid := 'b2a3e6ed-0def-44d1-89da-37d08f451de2';   -- Galmee Pharmacy Demo owner
  sc uuid; sl uuid; p1 uuid; p2 uuid; v1 uuid; v2 uuid; billed numeric; b record; x record; r text := '';
  today date := (now() at time zone 'Africa/Addis_Ababa')::date;
begin
  insert into public.cl_services(tenant_id, name, kind, price) values (tcl, 'Test consult', 'consultation', 600) returning id into sc;
  insert into public.cl_services(tenant_id, name, kind, price) values (tcl, 'Test lab', 'lab', 300) returning id into sl;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', us, 'role', 'authenticated')::text, true);
  select * into b from public.cl_owner_summary;
  r := r || 'rows=' || (select count(*) from public.cl_owner_summary) || ' (expect 1); ';
  r := r || 'day=' || (b.day = today) || ' (expect true); ';

  p1 := public.cl_register_patient('Summary Patient One', '0911000961', null, null, null, null);
  p2 := public.cl_register_patient('Summary Patient Two', '0911000962', null, null, null, null);
  v1 := public.cl_open_visit(p1, null, null);
  perform public.cl_add_service(v1, sc, 1, null, null);
  perform public.cl_close_visit_and_bill(v1, 400, 'cash', null, today + 30, null);
  v2 := public.cl_open_visit(p2, null, null);
  perform public.cl_request_lab(v2, sl, 'Summary note', null);
  select coalesce(sum(services_total), 0) into billed from public.cl_visits where id in (v1, v2);

  select * into x from public.cl_owner_summary;
  r := r || 'tx+' || (x.tx_count - b.tx_count) || ' billed+ = visits billed: ' || ((x.sales_total - b.sales_total) = billed)
       || ' cash+' || (x.cash_total - b.cash_total) || ' credit+' || (x.credit_total - b.credit_total)
       || ' (expect tx+2 true cash+400.00 credit+200.00); ';
  r := r || 'owed+' || (x.owed_total - b.owed_total) || ' attention+' || (x.attention_count - b.attention_count)
       || ' waiting+' || ((x.extra->>'waiting_now')::int - (b.extra->>'waiting_now')::int)
       || ' done+' || ((x.extra->>'visits_done_today')::int - (b.extra->>'visits_done_today')::int)
       || ' (expect owed+200.00 attention+1 waiting+1 done+1); ';
  r := r || 'no names or notes=' || (row_to_json(x)::text not like '%Summary%' and row_to_json(x)::text not like '%091100096%') || ' (expect true); ';

  perform set_config('request.jwt.claims', json_build_object('sub', up, 'role', 'authenticated')::text, true);
  r := r || 'pharmacy owner sees clinic=' || (select count(*) from public.cl_owner_summary) || ' (expect 0); ';

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    perform 1 from public.cl_owner_summary;
    r := r || 'anon=allowed (expect permission denied); ';
  exception when insufficient_privilege then r := r || 'anon=permission denied (expect permission denied); ';
  end;
  perform set_config('role', 'postgres', true);
  r := r || 'authenticated may write=' || (has_table_privilege('authenticated', 'public.cl_owner_summary', 'UPDATE')
       or has_table_privilege('authenticated', 'public.cl_owner_summary', 'INSERT')) || ' (expect false); ';
  raise exception 'CL_SUMMARY_TEST_RESULTS: %', r;
end $$;
