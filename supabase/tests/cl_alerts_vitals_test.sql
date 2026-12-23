-- cl_alerts_vitals test. Run AFTER the migration (or in one rolled-back block with it); it RAISES so everything rolls back.
do $t$
declare ta uuid; tb uuid; ud uuid := gen_random_uuid(); ul uuid := gen_random_uuid(); ur uuid := gen_random_uuid(); uo uuid := gen_random_uuid(); ub uuid := gen_random_uuid();
  ca uuid; pa uuid; va uuid; vx uuid; a1 uuid; a2 uuid; a3 uuid; v1 uuid; v2 uuid; ref uuid := gen_random_uuid(); r text := ''; msg text; n int;
begin
  insert into auth.users(id, aud, role, email) select u, 'authenticated', 'authenticated', u || '@test.invalid' from unnest(array[ud, ul, ur, uo, ub]) u;
  insert into public.tenants(name, vertical) values ('AV A', 'clinic') returning id into ta;
  insert into public.tenants(name, vertical) values ('AV B', 'clinic') returning id into tb;
  insert into public.profiles(user_id, tenant_id, full_name, role) values (uo, ta, 'Owner', 'owner'), (ud, ta, 'Doctor', 'staff'), (ul, ta, 'Lab', 'staff'), (ur, ta, 'Desk', 'staff'), (ub, tb, 'B doctor', 'owner');
  insert into public.cl_staff_roles(tenant_id, user_id, clinical_role) values (ta, ud, 'doctor'), (ta, ul, 'lab'), (ta, ur, 'reception'), (tb, ub, 'doctor');
  insert into public.customers(tenant_id, name) values (ta, 'P') returning id into ca;
  insert into public.cl_patients(tenant_id, card_no, customer_id, full_name) values (ta, 1, ca, 'Patient A') returning id into pa;
  insert into public.cl_visits(tenant_id, patient_id, queue_no, visit_date, status) values (ta, pa, 1, current_date, 'waiting') returning id into va;
  insert into public.cl_visits(tenant_id, patient_id, queue_no, visit_date, status) values (ta, pa, 2, current_date, 'cancelled') returning id into vx;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ur, 'role', 'authenticated')::text, true);
  begin perform public.cl_add_alert(pa, 'allergy', 'Penicillin'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || 'desk_alert=' || msg;
  v1 := public.cl_add_vitals(va, '{"temperature": 38.2, "weight_kg": 61.5}', ref);
  r := r || ' desk_vitals=' || (public.cl_add_vitals(va, '{"temperature": 38.2}', ref) = v1);
  begin perform public.cl_add_vitals(va, '{"temperature": 382}', gen_random_uuid()); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' slipped_comma=' || msg;
  begin perform public.cl_add_vitals(va, '{}', gen_random_uuid()); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' empty=' || msg;
  begin perform public.cl_add_vitals(va, '{"systolic": 120}', gen_random_uuid()); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' half_pressure=' || msg;
  begin perform public.cl_add_vitals(va, '{"systolic": 80, "diastolic": 120}', gen_random_uuid()); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' upside_down=' || msg;
  begin perform public.cl_add_vitals(va, '{"pulse": "x"}', gen_random_uuid()); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' word=' || msg;
  begin perform public.cl_add_vitals(vx, '{"pulse": 80}', gen_random_uuid()); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' cancelled_visit=' || msg;

  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  a1 := public.cl_add_alert(pa, 'none_known'); r := r || ' none_known=' || (a1 is not null);
  a2 := public.cl_add_alert(pa, 'allergy', ' Penicillin ', 'rash'); r := r || ' same_twice=' || (public.cl_add_alert(pa, 'allergy', 'penicillin') = a2);
  select count(*) into n from public.cl_patient_alerts where kind = 'none_known' and ended_at is null; r := r || ' none_left=' || n;
  begin perform public.cl_add_alert(pa, 'none_known'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' none_with_allergy=' || msg;
  begin perform public.cl_add_alert(pa, 'allergy', 'x'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' short=' || msg;
  a3 := public.cl_add_alert(pa, 'condition', 'Diabetes');
  perform public.cl_end_alert(a2); perform public.cl_end_alert(a2);
  select count(*) filter (where ended_at is null) || '/' || count(*) into msg from public.cl_patient_alerts; r := r || ' live/kept=' || msg;
  v2 := public.cl_add_vitals(va, '{"systolic": 130, "diastolic": 85, "pulse": 88, "oxygen": 97, "height_cm": 171.5, "respiration": 16}', gen_random_uuid());
  select count(*) into n from public.cl_vitals; r := r || ' doctor_sees=' || n;
  begin insert into public.cl_patient_alerts(patient_id, kind, label) values (pa, 'allergy', 'direct'); msg := 'ran'; exception when insufficient_privilege then msg := 'denied'; end; r := r || ' direct=' || msg;
  begin delete from public.cl_vitals; msg := 'ran'; exception when insufficient_privilege then msg := 'denied'; end; r := r || ' delete=' || msg;

  perform set_config('request.jwt.claims', json_build_object('sub', ur, 'role', 'authenticated')::text, true);
  select count(*) into n from public.cl_vitals; r := r || ' desk_sees_own=' || n; select count(*) into n from public.cl_patient_alerts; r := r || ' desk_alerts=' || n;
  begin perform public.cl_strike_vitals(v2); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' desk_strikes_doctor=' || msg;
  perform public.cl_strike_vitals(v1); select count(*) into n from public.cl_vitals where struck_at is not null; r := r || ' struck=' || n;
  perform set_config('request.jwt.claims', json_build_object('sub', ul, 'role', 'authenticated')::text, true);
  select count(*) into n from public.cl_patient_alerts; r := r || ' lab_alerts=' || n; select count(*) into n from public.cl_vitals; r := r || ' lab_vitals=' || n;
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);
  select count(*) into n from public.cl_patient_alerts; r := r || ' owner_no_role=' || n;
  begin perform public.cl_add_vitals(va, '{"pulse": 80}', gen_random_uuid()); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || '/' || msg;
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  begin perform public.cl_add_alert(pa, 'allergy', 'Penicillin'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' other_clinic=' || msg;
  begin perform public.cl_end_alert(a3); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || '/' || msg;
  begin perform public.cl_strike_vitals(v2); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || '/' || msg;
  select count(*) into n from public.cl_vitals; r := r || '/' || n;
  perform set_config('role', 'anon', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform public.cl_add_vitals(va, '{"pulse": 80}', gen_random_uuid()); msg := 'ran'; exception when insufficient_privilege then msg := 'denied'; end; r := r || ' anon=' || msg;
  raise exception 'RESULTS: %', r;
end $t$;
