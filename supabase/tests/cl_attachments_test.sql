-- Test for cl_attachments.sql (run after it). One block that always ends with an exception, so nothing is
-- kept. Prints RESULTS: name=value (expect x); ...
do $test$
declare
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid();
  uo uuid := gen_random_uuid(); ud uuid := gen_random_uuid(); ul uuid := gen_random_uuid(); ur uuid := gen_random_uuid(); ub uuid := gen_random_uuid();
  ca uuid; pa uuid; cb uuid; pb uuid; p1 text; p2 text; id1 uuid; id2 uuid; n int; v text; res text := '';
begin
  insert into public.tenants(id, name, vertical) values (ta, 'Clinic A', 'clinic'), (tb, 'Clinic B', 'clinic');
  insert into auth.users(id) select unnest(array[uo, ud, ul, ur, ub]);  -- local stub; on live, use existing demo users
  insert into public.profiles(user_id, tenant_id, full_name, role) values
    (uo, ta, 'Owner', 'owner'), (ud, ta, 'Doctor', 'staff'), (ul, ta, 'Lab', 'staff'), (ur, ta, 'Reception', 'staff'), (ub, tb, 'B doctor', 'owner');
  insert into public.cl_staff_roles(tenant_id, user_id, clinical_role) values (ta, ud, 'doctor'), (ta, ul, 'lab'), (ta, ur, 'reception'), (tb, ub, 'doctor');
  insert into public.customers(tenant_id, name) values (ta, 'P A') returning id into ca;
  insert into public.cl_patients(tenant_id, card_no, customer_id, full_name) values (ta, 1, ca, 'Patient A') returning id into pa;
  insert into public.customers(tenant_id, name) values (tb, 'P B') returning id into cb;
  insert into public.cl_patients(tenant_id, card_no, customer_id, full_name) values (tb, 1, cb, 'Patient B') returning id into pb;
  p1 := ta || '/' || pa || '/' || gen_random_uuid() || '.pdf';
  p2 := ta || '/' || pa || '/' || gen_random_uuid() || '.jpg';

  perform set_config('role', 'authenticated', true);

  -- reception cannot upload or record
  perform set_config('request.jwt.claims', json_build_object('sub', ur, 'role', 'authenticated')::text, true);
  begin insert into storage.objects(bucket_id, name) values ('cl-attachments', p1); v := 'uploaded';
  exception when others then v := 'denied'; end;
  res := res || format('reception upload=%s (expect denied); ', v);

  -- doctor uploads and records
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  begin perform public.cl_add_attachment(pa, p1, 'lab', 'CBC', 'application/pdf', 1000); v := 'added';
  exception when others then v := sqlerrm; end;
  res := res || format('record before upload=%s (expect file_missing); ', v);
  insert into storage.objects(bucket_id, name) values ('cl-attachments', p1);
  id1 := public.cl_add_attachment(pa, p1, 'lab', 'CBC', 'application/pdf', 1000);
  res := res || format('same path twice=%s (expect t); ', public.cl_add_attachment(pa, p1, 'lab', 'CBC', 'application/pdf', 1000) = id1);
  begin insert into storage.objects(bucket_id, name) values ('cl-attachments', ta || '/' || pa || '/evil.exe'); v := 'uploaded';
  exception when others then v := 'denied'; end;
  res := res || format('bad name=%s (expect denied); ', v);
  begin insert into storage.objects(bucket_id, name) values ('cl-attachments', tb || '/' || pb || '/' || gen_random_uuid() || '.jpg'); v := 'uploaded';
  exception when others then v := 'denied'; end;
  res := res || format('other clinic folder=%s (expect denied); ', v);
  begin perform public.cl_add_attachment(pb, tb || '/' || pb || '/x.jpg', 'lab', 'x', 'image/jpeg', 10); v := 'added';
  exception when others then v := sqlerrm; end;
  res := res || format('other clinic patient=%s (expect patient_not_found); ', v);
  begin insert into public.cl_attachments(patient_id, storage_path, title, mime_type) values (pa, 'x', 'x', 'application/pdf'); v := 'inserted';
  exception when others then v := 'denied'; end;
  res := res || format('direct insert=%s (expect denied); ', v);
  begin update storage.objects set name = name where bucket_id = 'cl-attachments'; get diagnostics n = row_count; v := n::text;
  exception when others then v := 'denied'; end;
  res := res || format('update file rows=%s (expect 0); ', v);
  begin delete from storage.objects where bucket_id = 'cl-attachments'; get diagnostics n = row_count; v := n::text;
  exception when others then v := 'denied'; end;
  res := res || format('delete file rows=%s (expect 0); ', v);

  -- lab uploads one; sees both
  perform set_config('request.jwt.claims', json_build_object('sub', ul, 'role', 'authenticated')::text, true);
  insert into storage.objects(bucket_id, name) values ('cl-attachments', p2);
  id2 := public.cl_add_attachment(pa, p2, 'imaging', 'X-ray', 'image/jpeg', 2000);
  select count(*) into n from public.cl_attachments;
  res := res || format('lab sees=%s (expect 2); ', n);
  select count(*) into n from storage.objects where bucket_id = 'cl-attachments';
  res := res || format('lab sees files=%s (expect 2); ', n);
  begin perform public.cl_remove_attachment(id1); v := 'removed';
  exception when others then v := sqlerrm; end;
  res := res || format('lab removes doctor file=%s (expect not_permitted); ', v);
  perform public.cl_remove_attachment(id2);
  res := res || format('lab removes own=ok (expect ok); ');

  -- reception and owner without a clinical role see nothing
  perform set_config('request.jwt.claims', json_build_object('sub', ur, 'role', 'authenticated')::text, true);
  select (select count(*) from public.cl_attachments) + (select count(*) from storage.objects where bucket_id = 'cl-attachments') into n;
  res := res || format('reception sees=%s (expect 0); ', n);
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);
  select count(*) into n from public.cl_attachments;
  res := res || format('owner without clinical role sees=%s (expect 0); ', n);

  -- other clinic's doctor sees nothing
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  select (select count(*) from public.cl_attachments) + (select count(*) from storage.objects where bucket_id = 'cl-attachments') into n;
  res := res || format('other clinic sees=%s (expect 0); ', n);

  reset role;
  select count(*) filter (where removed_at is not null) || '/' || count(*) into v from public.cl_attachments;
  res := res || format('removed/total=%s (expect 1/2)', v);

  raise exception 'RESULTS: %', res;
end $test$;
