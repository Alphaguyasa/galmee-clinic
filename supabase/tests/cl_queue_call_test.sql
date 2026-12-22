-- Queue ticket and call-next for Galmee Clinic (pending/cl_queue_call.sql). Run after the migration in the
-- same block; everything rolls back and the final RAISE carries the result line. Compare each value with its "expect".
do $$
declare ua uuid := gen_random_uuid(); ur uuid := gen_random_uuid(); ul uuid := gen_random_uuid(); ub uuid := gen_random_uuid();
  ta uuid; tb uuid; p1 uuid; p2 uuid; p3 uuid; p4 uuid; p5 uuid; v1 uuid; v2 uuid; v3 uuid; v4 uuid; v5 uuid;
  n int; r text := ''; j jsonb; e text; txt text;
begin
  insert into auth.users(id, aud, role, email) values
    (ua,'authenticated','authenticated','cl-q-a@test.invalid'),(ur,'authenticated','authenticated','cl-q-r@test.invalid'),
    (ul,'authenticated','authenticated','cl-q-l@test.invalid'),(ub,'authenticated','authenticated','cl-q-b@test.invalid');
  insert into public.tenants(name, vertical) values ('CLQ A','clinic') returning id into ta;
  insert into public.tenants(name, vertical) values ('CLQ B','clinic') returning id into tb;
  update public.tenants set default_lang = 'en' where id = ta;
  insert into public.profiles(user_id, tenant_id, full_name, role) values (ua,ta,'A owner','owner'),(ur,ta,'A reception','staff'),(ul,ta,'A lab','staff'),(ub,tb,'B owner','owner');
  insert into public.cl_staff_roles(tenant_id,user_id,clinical_role) values (ta,ur,'reception'),(ta,ul,'lab');

  perform set_config('role','authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ur, 'role','authenticated')::text, true);
  p1 := public.cl_register_patient('Patient Q1', '0911000101'); p2 := public.cl_register_patient('Patient Q2');
  p3 := public.cl_register_patient('Patient Q3'); p4 := public.cl_register_patient('Patient Q4'); p5 := public.cl_register_patient('Patient Q5');
  v1 := public.cl_open_visit(p1); v2 := public.cl_open_visit(p2); v3 := public.cl_open_visit(p3); v4 := public.cl_open_visit(p4); v5 := public.cl_open_visit(p5);

  -- Tickets: v1 (nobody ahead), v4 (3 ahead, escort's phone), v5.
  j := public.cl_send_ticket(v1, '0911 000 101'); r := r || 'ticket1=' || j::text || ' (expect queue_no 1, ahead 0); ';
  j := public.cl_send_ticket(v4, '0922000104'); r := r || 'ticket4=' || j::text || ' (expect queue_no 4, ahead 3); ';
  perform public.cl_send_ticket(v5, '0922000105');
  begin perform public.cl_send_ticket(v1, '0911000101'); e := 'none'; exception when others then e := sqlerrm; end;
  r := r || 'second ticket=' || e || ' (expect ticket_sent); ';
  begin perform public.cl_send_ticket(v2, '12ab'); e := 'none'; exception when others then e := sqlerrm; end;
  r := r || 'bad phone=' || e || ' (expect bad_phone); ';

  -- No. 3 cancelled: calls go 1, 2, then 4 (gap skipped).
  perform public.cl_set_visit_status(v3, 'cancelled');
  n := public.cl_call_next(); r := r || 'call1=' || n || ' (expect 1); ';
  n := public.cl_call_next(); r := r || 'call2=' || n || ' (expect 2); ';
  select status into e from public.cl_visits where id = v2; r := r || 'v2 status=' || e || ' (expect with_doctor); ';
  n := public.cl_call_next(); r := r || 'call3=' || n || ' (expect 4, 3 skipped); ';
  select now_serving into n from public.cl_queue_state where tenant_id = ta; r := r || 'state=' || n || ' (expect 4); ';
  n := public.cl_call_next(); r := r || 'call4=' || n || ' (expect 5); ';
  begin perform public.cl_call_next(); e := 'none'; exception when others then e := sqlerrm; end;
  r := r || 'empty=' || e || ' (expect queue_empty); ';

  -- Requeue no. 5 (missed the turn): back of the line, one re-ticket, no second "almost".
  n := public.cl_requeue(v5); r := r || 'requeue=' || n || ' (expect 6); ';
  select almost_sent::text into e from public.cl_visits where id = v5; r := r || 'v5 almost_sent=' || e || ' (expect true); ';

  perform set_config('role','postgres', true);
  -- After call1 (no. 1), the ticketed patient two behind is no. 4 -> one "almost" SMS.
  select count(*) into n from public.notifications where tenant_id = ta and channel = 'sms' and to_addr = '0922000104';
  r := r || 'sms to no.4=' || n || ' (expect 2: ticket + almost); ';
  select count(*) into n from public.notifications where tenant_id = ta and channel = 'sms' and to_addr = '0922000105';
  r := r || 'sms to no.5=' || n || ' (expect 3: ticket, almost after call2, re-ticket; no second almost); ';
  select count(*) into n from public.notifications where tenant_id = ta and channel = 'sms' and body like '%2 more before you%';
  r := r || 'almost rows=' || n || ' (expect 2: no.4 after call1, no.5 after call2); ';
  select string_agg(body, ' | ') into txt from public.notifications where tenant_id = ta and channel = 'sms';
  r := r || 'no names in sms=' || (txt not like '%Patient%') || ' (expect true); ';
  select body into txt from public.notifications where tenant_id = ta and to_addr = '0911000101';
  r := r || 'ticket1 body=' || txt || '; ';

  perform set_config('role','authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ul, 'role','authenticated')::text, true);
  begin perform public.cl_call_next(); e := 'none'; exception when others then e := sqlerrm; end;
  r := r || 'lab call next=' || e || ' (expect not_allowed); ';
  begin perform public.cl_requeue(v2); e := 'none'; exception when others then e := sqlerrm; end;
  r := r || 'lab requeue=' || e || ' (expect not_allowed); ';
  begin update public.cl_queue_state set now_serving = 99 where tenant_id = ta; get diagnostics n = row_count; e := 'rows ' || n; exception when others then e := 'denied'; end;
  r := r || 'direct write=' || e || ' (expect denied); ';
  select count(*) into n from public.cl_queue_state; r := r || 'A staff reads state=' || n || ' (expect 1); ';

  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role','authenticated')::text, true);
  select count(*) into n from public.cl_queue_state where tenant_id = ta; r := r || 'B reads A state=' || n || ' (expect 0); ';
  begin perform public.cl_requeue(v2); e := 'none'; exception when others then e := sqlerrm; end;
  r := r || 'B requeues A visit=' || e || ' (expect visit_not_found); ';
  begin perform public.cl_call_next(); e := 'none'; exception when others then e := sqlerrm; end;
  r := r || 'B call next (own empty queue)=' || e || ' (expect queue_empty); ';

  perform set_config('role','anon', true);
  perform set_config('request.jwt.claims', '{}', true);
  begin perform public.cl_call_next(); e := 'none'; exception when others then e := 'denied'; end;
  r := r || 'anon=' || e || ' (expect denied); ';
  raise exception 'RESULT: %', r;
end $$;
