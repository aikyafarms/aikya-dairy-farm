-- Run inside BEGIN after portal schema SQL, then ROLLBACK. Synthetic fixtures; sequence IDs may advance.

-- Fixed UUIDs valid only inside the rolled-back transaction.
INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) VALUES
('e1111111-1111-4111-8111-111111111111','portal-test-a@example.invalid',now(),'{}','{}',now(),now()),
('e2222222-2222-4222-8222-222222222222','portal-test-b@example.invalid',now(),'{}','{}',now(),now()),
('e3333333-3333-4333-8333-333333333333','portal-test-admin@example.invalid',now(),'{}','{}',now(),now()),
('e4444444-4444-4444-8444-444444444444','portal-test-unverified@example.invalid',NULL,'{}','{}',now(),now());
INSERT INTO public.profiles(id,full_name,role) VALUES ('e3333333-3333-4333-8333-333333333333','Rollback test admin','admin');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"e1111111-1111-4111-8111-111111111111","role":"authenticated","email":"portal-test-a@example.invalid"}',true);
SELECT set_config('request.jwt.claim.sub','e1111111-1111-4111-8111-111111111111',true);
INSERT INTO public.customer_portal_requests(id,kind,name,phone,city,address,daily_quantity) VALUES ('a1111111-1111-4111-8111-111111111111','registration','Rollback test A','6999999911','Avanigadda','Test address',1);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.customer_portal_requests)<>1 THEN RAISE EXCEPTION 'Own request not visible'; END IF;
  IF (SELECT count(*) FROM public.customers)<>0 THEN RAISE EXCEPTION 'Unlinked customer sees records'; END IF;
  BEGIN
    UPDATE public.customer_portal_requests SET status='Approved' WHERE id='a1111111-1111-4111-8111-111111111111';
    IF FOUND THEN RAISE EXCEPTION 'Customer changed approval status'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.aikya_resolve_portal_request('a1111111-1111-4111-8111-111111111111','approve',NULL);
    RAISE EXCEPTION 'Customer approved own registration';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Administrator access required' THEN RAISE; END IF; END;
  BEGIN
    INSERT INTO public.customer_portal_requests(kind,name,phone,city,address,daily_quantity) VALUES ('registration','Duplicate','6999999911','Avanigadda','Test address',1);
    RAISE EXCEPTION 'Duplicate request accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"e2222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e2222222-2222-4222-8222-222222222222',true);
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.customer_portal_requests) THEN RAISE EXCEPTION 'Customer B sees A request'; END IF;
 BEGIN
  INSERT INTO public.customer_portal_requests(kind,name,phone,city,address,daily_quantity) VALUES ('registration','Invalid','6999999912','Unsupported City','Test address',1);
  RAISE EXCEPTION 'Invalid city accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"e4444444-4444-4444-8444-444444444444","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e4444444-4444-4444-8444-444444444444',true);
DO $$ BEGIN
 BEGIN
  INSERT INTO public.customer_portal_requests(kind,name,phone,city,address,daily_quantity) VALUES ('registration','Unverified','6999999914','Avanigadda','Test address',1);
  RAISE EXCEPTION 'Unverified registration accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"e3333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e3333333-3333-4333-8333-333333333333',true);
DO $$ BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access regression'; END IF;
 PERFORM public.aikya_resolve_portal_request('a1111111-1111-4111-8111-111111111111','approve',NULL);
 IF NOT EXISTS(SELECT FROM public.customers WHERE user_id='e1111111-1111-4111-8111-111111111111' AND rate_paise=10000) THEN RAISE EXCEPTION 'Approval did not create correct customer'; END IF;
 IF NOT EXISTS(SELECT FROM public.subscriptions s JOIN public.customers c ON c.id=s.customer_id WHERE c.user_id='e1111111-1111-4111-8111-111111111111' AND s.quantity=1 AND s.rate_paise=10000) THEN RAISE EXCEPTION 'Approval did not create subscription'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"e1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e1111111-1111-4111-8111-111111111111',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.customers)<>1 OR (SELECT count(*) FROM public.subscriptions)<>1 THEN RAISE EXCEPTION 'Customer records not isolated'; END IF;
 UPDATE public.customers SET rate_paise=1;
 IF FOUND THEN RAISE EXCEPTION 'Customer changed rate'; END IF;
 INSERT INTO public.customer_portal_requests(id,kind,daily_quantity) VALUES ('a2222222-2222-4222-8222-222222222222','subscription',1.5);
 INSERT INTO public.customer_portal_requests(id,kind,one_litre,half_litre,delivery_date) VALUES ('a3333333-3333-4333-8333-333333333333','order',1,1,(now() AT TIME ZONE 'Asia/Kolkata')::date+1);
END $$;

SELECT set_config('request.jwt.claims','{"sub":"e2222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e2222222-2222-4222-8222-222222222222',true);
INSERT INTO public.customer_portal_requests(id,kind,name,phone,city,address,daily_quantity) VALUES ('a4444444-4444-4444-8444-444444444444','registration','Rollback test B','6999999912','Vijayawada','Test address',0.5);
SELECT set_config('request.jwt.claims','{"sub":"e3333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e3333333-3333-4333-8333-333333333333',true);
DO $ BEGIN
 PERFORM public.aikya_resolve_portal_request('a4444444-4444-4444-8444-444444444444','approve',NULL);
 IF NOT EXISTS(SELECT FROM public.customers WHERE user_id='e2222222-2222-4222-8222-222222222222' AND rate_paise=12000 AND portal_city='Vijayawada') THEN RAISE EXCEPTION 'Vijayawada rate incorrect'; END IF;
 PERFORM public.aikya_resolve_portal_request('a2222222-2222-4222-8222-222222222222','approve',NULL);
 PERFORM public.aikya_resolve_portal_request('a3333333-3333-4333-8333-333333333333','approve',NULL);
 IF NOT EXISTS(SELECT FROM public.orders WHERE id='a3333333-3333-4333-8333-333333333333' AND total_paise=15000 AND status='Confirmed' AND stock_reserved=true) THEN RAISE EXCEPTION 'Avanigadda order total incorrect'; END IF;
 PERFORM public.aikya_change_order('a3333333-3333-4333-8333-333333333333','cancel',NULL);
END $;
SELECT set_config('request.jwt.claims','{"sub":"e2222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e2222222-2222-4222-8222-222222222222',true);
DO $ BEGIN
 IF EXISTS(SELECT FROM public.orders WHERE id='a3333333-3333-4333-8333-333333333333') THEN RAISE EXCEPTION 'Customer B sees customer A order'; END IF;
 INSERT INTO public.customer_portal_requests(id,kind,one_litre,half_litre,delivery_date) VALUES ('a5555555-5555-4555-8555-555555555555','order',1,1,(now() AT TIME ZONE 'Asia/Kolkata')::date+1);
END $;
SELECT set_config('request.jwt.claims','{"sub":"e3333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','e3333333-3333-4333-8333-333333333333',true);
DO $ BEGIN
 PERFORM public.aikya_resolve_portal_request('a5555555-5555-4555-8555-555555555555','approve',NULL);
 IF NOT EXISTS(SELECT FROM public.orders WHERE id='a5555555-5555-4555-8555-555555555555' AND total_paise=18000 AND status='Confirmed') THEN RAISE EXCEPTION 'Vijayawada order total incorrect'; END IF;
 PERFORM public.aikya_change_order('a5555555-5555-4555-8555-555555555555','cancel',NULL);
END $;
RESET ROLE;
SET LOCAL ROLE anon;
DO $ BEGIN
 BEGIN
  PERFORM count(*) FROM public.customer_portal_requests;
  RAISE EXCEPTION 'Anonymous data access granted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $;
RESET ROLE;
