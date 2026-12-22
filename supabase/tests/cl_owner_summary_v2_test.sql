-- cl_owner_summary v2 test (weekly card-opening line). Run after pending/cl_owner_summary_v2.sql in the same
-- block; it RAISES so everything rolls back. Uses the existing demo clinic and its owner.
do $$
declare
  tcl uuid := '3b7bbbee-370e-4311-9d3a-7d25d1c99d8d';  -- Galmee Clinic Demo
  us uuid := '8f5edbbe-1299-4699-8404-2c8971b85ea3';   -- its owner
  ur uuid := gen_random_uuid();                          -- a test reception user
  p1 uuid; p2 uuid; b jsonb; x jsonb; mine jsonb; theirs jsonb; r text := ''; n int;
begin
  insert into auth.users(id, aud, role, email) values (ur, 'authenticated', 'authenticated', 'cl-sum2-r@test.invalid');
  insert into public.profiles(user_id, tenant_id, full_name, role) values (ur, tcl, 'Test Reception Sum2', 'staff');

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', us, 'role', 'authenticated')::text, true);
  select extra into b from public.cl_owner_summary;
  r := r || 'key present=' || (b ? 'card_opens_7d') || ' (expect true); ';
  p1 := public.cl_register_patient('Sum2 Patient One', '0911000971');
  p2 := public.cl_register_patient('Sum2 Patient Two', '0911000972');

  perform set_config('role', 'postgres', true);
  insert into public.cl_card_views(tenant_id, patient_id, viewer_id, viewed_at) values
    (tcl, p1, ur, now() - interval '1 hour'), (tcl, p1, ur, now() - interval '2 days'), (tcl, p2, ur, now() - interval '3 days'),
    (tcl, p2, ur, now() - interval '9 days');   -- outside the window

  perform set_config('role', 'authenticated', true);
  select extra into x from public.cl_owner_summary;
  select e into theirs from jsonb_array_elements(x->'card_opens_7d') e where e->>'name' = 'Test Reception Sum2';
  r := r || 'reception line=' || coalesce(theirs::text, 'none') || ' (expect opens 3, patients 2); ';
  r := r || 'no patient names=' || (x::text not like '%Sum2 Patient%' and x::text not like '%091100097%') || ' (expect true); ';
  select count(*) into n from jsonb_array_elements(x->'card_opens_7d');
  r := r || 'lines<=10=' || (n <= 10) || ' (expect true); ';

  -- The reception user is not owner/manager: cl_card_views is closed to them, so the line list is empty.
  perform set_config('request.jwt.claims', json_build_object('sub', ur, 'role', 'authenticated')::text, true);
  select extra into x from public.cl_owner_summary;
  r := r || 'staff sees lines=' || jsonb_array_length(coalesce(x->'card_opens_7d', '[]'::jsonb)) || ' (expect 0); ';
  raise exception 'RESULT: %', r;
end $$;
