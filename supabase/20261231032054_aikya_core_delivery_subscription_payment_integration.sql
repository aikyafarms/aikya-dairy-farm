-- Aikya Farms migration adapted to inspected live schema (31 December 2026).
-- Additive only: keep existing schema, records, policies and grants.
-- A mismatch aborts the entire transaction. Historical slots remain NULL (not known).
BEGIN;

DO $$
DECLARE missing text; t text;
BEGIN
  SELECT string_agg(v.tbl||'.'||v.col||' ('||v.typ||')', ', ')
    INTO missing
    FROM (VALUES
      ('customers','id','bigint'),('customers','name','text'),('customers','start_date','date'),
      ('customers','status','text'),('customers','quantity','numeric'),('customers','rate_paise','bigint'),
      ('subscriptions','id','uuid'),('subscriptions','customer_id','bigint'),('subscriptions','effective_date','date'),
      ('subscriptions','end_date','date'),('subscriptions','quantity','numeric'),('subscriptions','rate_paise','bigint'),
      ('subscriptions','status','text'),('subscriptions','frequency','text'),('subscriptions','slot','text'),
      ('deliveries','customer_id','bigint'),('deliveries','delivery_date','date'),('deliveries','quantity','numeric'),
      ('deliveries','rate_paise','bigint'),('deliveries','status','text'),('deliveries','customer_name','text'),
      ('payments','customer_id','bigint'),('payments','customer_name','text'),('payments','billing_month','text'),('payments','payment_date','date'),
      ('payments','amount_paise','bigint'),('payments','payment_method','text')
    ) v(tbl,col,typ)
    WHERE NOT EXISTS(SELECT FROM information_schema.columns c WHERE c.table_schema='public' AND c.table_name=v.tbl AND c.column_name=v.col AND c.data_type=v.typ);
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Schema mismatch; no changes applied: %',missing; END IF;
  FOREACH t IN ARRAY ARRAY['customers','subscriptions','deliveries','payments'] LOOP
    IF NOT EXISTS(SELECT FROM information_schema.columns WHERE table_schema='public' AND table_name=t AND column_name='id') THEN RAISE EXCEPTION 'Missing id on %',t; END IF;
    IF NOT EXISTS(SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity)
      THEN RAISE EXCEPTION 'RLS must be enabled on % before applying',t; END IF;
    IF NOT EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename=t AND cmd='ALL' AND 'authenticated'=ANY(roles) AND qual LIKE '%is_admin%' AND with_check LIKE '%is_admin%')
      THEN RAISE EXCEPTION 'Review administrator RLS for % before applying',t; END IF;
    IF NOT (has_table_privilege('authenticated','public.'||t,'SELECT') AND has_table_privilege('authenticated','public.'||t,'INSERT') AND has_table_privilege('authenticated','public.'||t,'UPDATE'))
      THEN RAISE EXCEPTION 'Review authenticated grants for % before applying',t; END IF;
  END LOOP;
  IF EXISTS(SELECT FROM public.subscriptions GROUP BY customer_id,effective_date HAVING count(*)>1)
    THEN RAISE EXCEPTION 'Duplicate subscription dates: reconcile manually'; END IF;
  IF EXISTS(SELECT FROM public.deliveries GROUP BY customer_id,delivery_date HAVING count(*)>1)
    THEN RAISE EXCEPTION 'Duplicate daily deliveries: reconcile manually'; END IF;
  IF EXISTS(SELECT FROM public.deliveries WHERE customer_id IS NULL OR delivery_date IS NULL OR quantity IS NULL OR quantity<=0 OR rate_paise IS NULL OR rate_paise<=0 OR status IS NULL OR status NOT IN ('Pending','Delivered','Skipped'))
    THEN RAISE EXCEPTION 'Existing delivery values do not match expected contract'; END IF;
  IF EXISTS(SELECT FROM public.payments WHERE customer_id IS NULL OR billing_month IS NULL OR billing_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' OR payment_date IS NULL OR amount_paise IS NULL OR amount_paise<=0 OR payment_method IS NULL)
    THEN RAISE EXCEPTION 'Existing payment values do not match expected contract'; END IF;
  IF EXISTS(SELECT FROM public.subscriptions WHERE status IS NULL OR status NOT IN ('Active','Paused','Cancelled','Inactive') OR frequency IS NULL OR frequency NOT IN ('Daily','Weekly') OR slot IS NULL OR slot NOT IN ('Morning','Evening') OR quantity<=0 OR rate_paise<=0 OR (end_date IS NOT NULL AND end_date<effective_date))
    THEN RAISE EXCEPTION 'Existing subscription values do not match expected contract'; END IF;
END $$;

-- Add only unique guards and an optional request ID, never delete or rewrite history.
CREATE UNIQUE INDEX IF NOT EXISTS aikya_subscription_effective_uidx ON public.subscriptions(customer_id,effective_date);
-- Existing live unique index deliveries_customer_id_delivery_date_key already enforces the rule.
CREATE UNIQUE INDEX IF NOT EXISTS deliveries_customer_id_delivery_date_key ON public.deliveries(customer_id,delivery_date);
ALTER TABLE public.deliveries ADD COLUMN IF NOT EXISTS slot text CHECK (slot IN ('Morning','Evening'));
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS client_request_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS aikya_payment_request_uidx ON public.payments(client_request_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer_month ON public.payments(customer_id,billing_month);

CREATE OR REPLACE FUNCTION public.aikya_core_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp
AS $$ SELECT coalesce(public.is_admin(),false) $$;

-- Per-customer transaction locks serialize plan/delivery/payment RPC writes.
-- Existing RLS continues to apply. No SECURITY DEFINER or service role key.
CREATE OR REPLACE FUNCTION public.aikya_save_subscription(
  p_customer_id bigint,p_effective_date date,p_end_date date,p_quantity numeric,
  p_rate_paise bigint,p_frequency text,p_slot text,p_status text
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE c public.customers%ROWTYPE; result uuid; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF p_customer_id IS NULL OR p_effective_date IS NULL OR p_effective_date<today OR
     p_quantity IS NULL OR p_quantity<0.25 OR p_quantity>10000 OR mod(p_quantity,0.25)<>0 OR
     p_rate_paise IS NULL OR p_rate_paise<100 OR
     p_frequency IS NULL OR p_frequency NOT IN ('Daily','Weekly') OR p_slot IS NULL OR p_slot NOT IN ('Morning','Evening') OR
     p_status IS NULL OR p_status NOT IN ('Active','Paused','Cancelled') OR (p_end_date IS NOT NULL AND p_end_date<p_effective_date)
  THEN RAISE EXCEPTION 'Invalid subscription'; END IF;
  PERFORM pg_advisory_xact_lock(p_customer_id);
  SELECT * INTO c FROM public.customers WHERE id=p_customer_id;
  IF NOT FOUND OR p_effective_date<c.start_date THEN RAISE EXCEPTION 'Invalid customer or start date'; END IF;
  INSERT INTO public.subscriptions(customer_id,effective_date,end_date,quantity,rate_paise,frequency,slot,status)
  VALUES(p_customer_id,p_effective_date,p_end_date,p_quantity,p_rate_paise,p_frequency,p_slot,p_status)
  ON CONFLICT(customer_id,effective_date) DO UPDATE SET end_date=excluded.end_date,quantity=excluded.quantity,
    rate_paise=excluded.rate_paise,frequency=excluded.frequency,slot=excluded.slot,status=excluded.status
  RETURNING id INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.aikya_save_delivery(
  p_customer_id bigint,p_delivery_date date,p_quantity numeric,p_status text
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE c public.customers%ROWTYPE; s public.subscriptions%ROWTYPE; d public.deliveries%ROWTYPE;
  effective_status text; effective_rate bigint; effective_slot text; effective_frequency text; effective_end date;
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; has_delivery boolean;
BEGIN
  IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF p_customer_id IS NULL OR p_delivery_date IS NULL OR p_delivery_date>today OR
     p_quantity IS NULL OR p_quantity<0.25 OR p_quantity>10000 OR mod(p_quantity,0.25)<>0 OR
     p_status IS NULL OR p_status NOT IN ('Pending','Delivered','Skipped')
  THEN RAISE EXCEPTION 'Invalid delivery'; END IF;
  PERFORM pg_advisory_xact_lock(p_customer_id);
  SELECT * INTO c FROM public.customers WHERE id=p_customer_id;
  IF NOT FOUND OR p_delivery_date<c.start_date THEN RAISE EXCEPTION 'Invalid customer or date'; END IF;
  SELECT * INTO d FROM public.deliveries WHERE customer_id=p_customer_id AND delivery_date=p_delivery_date;
  has_delivery:=FOUND;
  IF has_delivery AND d.status=p_status AND d.quantity=p_quantity THEN RETURN true; END IF;
  SELECT * INTO s FROM public.subscriptions WHERE customer_id=p_customer_id AND effective_date<=p_delivery_date ORDER BY effective_date DESC LIMIT 1;
  IF FOUND THEN
    effective_status:=s.status; effective_rate:=s.rate_paise; effective_slot:=s.slot; effective_frequency:=s.frequency; effective_end:=s.end_date;
  ELSE
    effective_status:=coalesce(c.status,'Active'); effective_rate:=c.rate_paise; effective_slot:='Morning'; effective_frequency:='Daily';
  END IF;
  IF effective_status IS DISTINCT FROM 'Active' OR (effective_end IS NOT NULL AND p_delivery_date>effective_end) OR
     effective_frequency NOT IN ('Daily','Weekly') OR effective_frequency IS NULL OR effective_slot IS NULL OR effective_slot NOT IN ('Morning','Evening') OR
     (effective_frequency='Weekly' AND extract(dow FROM p_delivery_date)<>extract(dow FROM c.start_date))
  THEN RAISE EXCEPTION 'Customer not scheduled for date'; END IF;
  IF has_delivery AND d.status='Delivered' AND EXISTS(SELECT FROM public.payments WHERE customer_id=p_customer_id AND billing_month=to_char(p_delivery_date,'YYYY-MM'))
    THEN RAISE EXCEPTION 'Cannot change a delivered item after a payment for its month; review correction separately'; END IF;
  IF has_delivery THEN
    -- Preserve the original rate and delivery slot for all recorded deliveries.
    UPDATE public.deliveries SET quantity=p_quantity,status=p_status WHERE customer_id=p_customer_id AND delivery_date=p_delivery_date;
  ELSE
    INSERT INTO public.deliveries(customer_id,customer_name,delivery_date,quantity,rate_paise,slot,status)
    VALUES(p_customer_id,c.name,p_delivery_date,p_quantity,effective_rate,effective_slot,p_status);
  END IF;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.aikya_record_payment(
 p_customer_id bigint,p_month date,p_amount_paise bigint,p_method text,p_request_id uuid
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE billed numeric; paid numeric; existing public.payments%ROWTYPE; customer_name_snapshot text; month_key text; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF p_customer_id IS NULL OR p_month IS NULL OR p_month<>date_trunc('month',p_month)::date OR p_month>today OR
     p_amount_paise IS NULL OR p_amount_paise<=0 OR p_method IS NULL OR p_method NOT IN ('Cash','UPI','Bank transfer') OR p_request_id IS NULL
  THEN RAISE EXCEPTION 'Invalid payment'; END IF;
  PERFORM pg_advisory_xact_lock(p_customer_id);
  month_key:=to_char(p_month,'YYYY-MM');
  SELECT * INTO existing FROM public.payments WHERE client_request_id=p_request_id;
  IF FOUND THEN
    IF existing.customer_id=p_customer_id AND existing.billing_month=month_key AND existing.amount_paise=p_amount_paise AND existing.payment_method=p_method
      THEN RETURN true; END IF;
    RAISE EXCEPTION 'Request ID already used with different payment details';
  END IF;
  SELECT name INTO customer_name_snapshot FROM public.customers WHERE id=p_customer_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown customer'; END IF;
  SELECT coalesce(sum(round(quantity*rate_paise)),0) INTO billed FROM public.deliveries
    WHERE customer_id=p_customer_id AND delivery_date>=p_month AND delivery_date<(p_month+interval '1 month')::date AND status='Delivered';
  SELECT coalesce(sum(amount_paise),0) INTO paid FROM public.payments WHERE customer_id=p_customer_id AND billing_month=month_key;
  IF p_amount_paise>billed-paid THEN RAISE EXCEPTION 'Payment exceeds current outstanding balance'; END IF;
  INSERT INTO public.payments(customer_id,customer_name,billing_month,payment_date,amount_paise,payment_method,client_request_id)
    VALUES(p_customer_id,customer_name_snapshot,month_key,today,p_amount_paise,p_method,p_request_id);
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.aikya_core_ready() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aikya_save_subscription(bigint,date,date,numeric,bigint,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aikya_save_delivery(bigint,date,numeric,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aikya_record_payment(bigint,date,bigint,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aikya_core_ready() TO authenticated;
GRANT EXECUTE ON FUNCTION public.aikya_save_subscription(bigint,date,date,numeric,bigint,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aikya_save_delivery(bigint,date,numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aikya_record_payment(bigint,date,bigint,text,uuid) TO authenticated;
COMMIT;
