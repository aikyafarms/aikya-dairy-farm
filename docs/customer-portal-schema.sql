
-- Additive customer portal migration. Existing admin policies and historical prices remain intact.
CREATE SCHEMA IF NOT EXISTS aikya_portal_private;
REVOKE ALL ON SCHEMA aikya_portal_private FROM PUBLIC;
GRANT USAGE ON SCHEMA aikya_portal_private TO authenticated;
CREATE FUNCTION aikya_portal_private.verified_email()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = (SELECT auth.uid()) AND email IS NOT NULL AND email_confirmed_at IS NOT NULL) AND NOT coalesce((auth.jwt()->>'is_anonymous')::boolean,false) $$;
REVOKE ALL ON FUNCTION aikya_portal_private.verified_email() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION aikya_portal_private.verified_email() TO authenticated;

ALTER TABLE public.customers ADD COLUMN portal_city text CHECK (portal_city IN ('Avanigadda','Vijayawada'));
CREATE TABLE public.customer_portal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('registration','subscription','order')),
  name text, phone text, city text, address text,
  daily_quantity numeric(5,2),
  one_litre integer, half_litre integer, delivery_date date,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT portal_payload CHECK (
    (kind='registration' AND name IS NOT NULL AND char_length(btrim(name)) BETWEEN 1 AND 100
       AND phone IS NOT NULL AND phone ~ '^[6-9][0-9]{9}$'
       AND city IS NOT NULL AND city IN ('Avanigadda','Vijayawada')
       AND address IS NOT NULL AND char_length(btrim(address)) BETWEEN 1 AND 500
       AND daily_quantity IS NOT NULL AND daily_quantity BETWEEN 0.5 AND 5 AND mod(daily_quantity,0.5)=0
       AND one_litre IS NULL AND half_litre IS NULL AND delivery_date IS NULL)
    OR (kind='subscription' AND name IS NULL AND phone IS NULL AND city IS NULL AND address IS NULL
       AND daily_quantity IS NOT NULL AND daily_quantity BETWEEN 0.5 AND 5 AND mod(daily_quantity,0.5)=0
       AND one_litre IS NULL AND half_litre IS NULL AND delivery_date IS NULL)
    OR (kind='order' AND name IS NULL AND phone IS NULL AND city IS NULL AND address IS NULL AND daily_quantity IS NULL
       AND one_litre IS NOT NULL AND half_litre IS NOT NULL AND one_litre BETWEEN 0 AND 20 AND half_litre BETWEEN 0 AND 20
       AND one_litre+half_litre BETWEEN 1 AND 20 AND delivery_date IS NOT NULL)
  )
);
CREATE UNIQUE INDEX portal_one_pending_change ON public.customer_portal_requests(user_id,kind)
  WHERE status='Pending' AND kind IN ('registration','subscription');
CREATE INDEX portal_requests_owner ON public.customer_portal_requests(user_id,created_at DESC);
ALTER TABLE public.customer_portal_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_portal_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.customer_portal_requests TO authenticated;
GRANT INSERT (id,kind,name,phone,city,address,daily_quantity,one_litre,half_litre,delivery_date) ON public.customer_portal_requests TO authenticated;
GRANT UPDATE (status,resolved_at) ON public.customer_portal_requests TO authenticated;
CREATE POLICY portal_read ON public.customer_portal_requests FOR SELECT TO authenticated
 USING (user_id=(SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE POLICY portal_submit ON public.customer_portal_requests FOR INSERT TO authenticated
 WITH CHECK (user_id=(SELECT auth.uid()) AND (SELECT aikya_portal_private.verified_email())
 AND status='Pending' AND resolved_at IS NULL AND NOT (SELECT public.is_admin())
 AND ( (kind='registration' AND NOT EXISTS(SELECT 1 FROM public.customers c WHERE c.user_id=(SELECT auth.uid()) AND c.portal_city IS NOT NULL))
 OR (kind IN ('subscription','order') AND EXISTS(SELECT 1 FROM public.customers c WHERE c.user_id=(SELECT auth.uid()) AND c.status='Active' AND c.portal_city IS NOT NULL)
 AND (kind<>'order' OR delivery_date BETWEEN (now() AT TIME ZONE 'Asia/Kolkata')::date AND (now() AT TIME ZONE 'Asia/Kolkata')::date+7)) ));
CREATE POLICY portal_admin_resolve ON public.customer_portal_requests FOR UPDATE TO authenticated
 USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY portal_own_customer ON public.customers FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
CREATE POLICY portal_own_orders ON public.orders FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.customers c WHERE c.id=orders.customer_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY portal_own_items ON public.order_items FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.orders o JOIN public.customers c ON c.id=o.customer_id WHERE o.id=order_items.order_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY portal_own_plans ON public.subscriptions FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.customers c WHERE c.id=subscriptions.customer_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY portal_own_deliveries ON public.deliveries FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.customers c WHERE c.id=deliveries.customer_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY portal_own_payments ON public.payments FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.customers c WHERE c.id=payments.customer_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY portal_milk_catalog ON public.products FOR SELECT TO authenticated
 USING (enabled IS TRUE AND name='Buffalo Milk' AND pack IN ('1 litre','500 ml') AND price_paise>0);
GRANT SELECT ON public.customers,public.orders,public.order_items,public.subscriptions,public.deliveries,public.payments,public.products TO authenticated;

CREATE FUNCTION public.aikya_resolve_portal_request(p_id uuid,p_action text,p_existing_customer_id bigint DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE r public.customer_portal_requests%ROWTYPE; c public.customers%ROWTYPE;
  p public.products%ROWTYPE; items jsonb := '[]'::jsonb; customer_id_value bigint;
  start_on date := (now() AT TIME ZONE 'Asia/Kolkata')::date+1;
  city_rate bigint; existing_slot text; v_item record; v_total bigint:=0;
BEGIN
  IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF p_action IS NULL OR p_action NOT IN ('approve','reject') THEN RAISE EXCEPTION 'Invalid action'; END IF;
  SELECT * INTO r FROM public.customer_portal_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR r.status<>'Pending' THEN RAISE EXCEPTION 'Request is not pending'; END IF;
  IF p_action='reject' THEN
    UPDATE public.customer_portal_requests SET status='Rejected',resolved_at=now() WHERE id=r.id;
    RETURN r.id;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('portal-user:'||r.user_id::text,0));
  IF r.kind='registration' THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('portal-phone:'||r.phone,0));
    city_rate:=CASE r.city WHEN 'Avanigadda' THEN 10000 WHEN 'Vijayawada' THEN 12000 ELSE NULL END;
    SELECT * INTO c FROM public.customers WHERE user_id=r.user_id FOR UPDATE;
    IF FOUND THEN
      IF c.portal_city IS NOT NULL OR c.phone IS DISTINCT FROM r.phone OR (p_existing_customer_id IS NOT NULL AND p_existing_customer_id<>c.id) THEN RAISE EXCEPTION 'Account already linked or customer details need verification'; END IF;
      UPDATE public.customers SET portal_city=r.city WHERE id=c.id;
    ELSIF p_existing_customer_id IS NOT NULL THEN
      -- Administrator must independently verify identity; matching phone alone is not sufficient.
      UPDATE public.customers SET user_id=r.user_id,portal_city=r.city WHERE id=p_existing_customer_id AND user_id IS NULL AND phone=r.phone;
      IF NOT FOUND THEN RAISE EXCEPTION 'Existing customer is unavailable or phone does not match'; END IF;
    ELSE
      IF EXISTS(SELECT 1 FROM public.customers WHERE phone=r.phone) THEN RAISE EXCEPTION 'Phone already exists; verify and link the existing customer instead'; END IF;
      INSERT INTO public.customers(user_id,name,phone,address,quantity,rate_paise,start_date,status,portal_city)
      VALUES(r.user_id,btrim(r.name),r.phone,btrim(r.address)||', '||r.city,r.daily_quantity,city_rate,start_on,'Active',r.city)
      RETURNING id INTO customer_id_value;
      PERFORM public.aikya_save_subscription(customer_id_value,start_on,NULL,r.daily_quantity,city_rate,'Daily','Morning','Active');
    END IF;
  ELSE
    IF p_existing_customer_id IS NOT NULL THEN RAISE EXCEPTION 'Linking is only for registration'; END IF;
    SELECT * INTO c FROM public.customers WHERE user_id=r.user_id AND status='Active' FOR UPDATE;
    IF NOT FOUND OR c.portal_city IS NULL THEN RAISE EXCEPTION 'Active customer with approved city not found'; END IF;
    city_rate:=CASE c.portal_city WHEN 'Avanigadda' THEN 10000 WHEN 'Vijayawada' THEN 12000 ELSE NULL END;
    IF r.kind='subscription' THEN
      -- Preserve historical agreements; a newly requested plan uses the approved city rate.
      start_on:=greatest(start_on,c.start_date);
      SELECT slot INTO existing_slot FROM public.subscriptions WHERE customer_id=c.id AND effective_date<=start_on ORDER BY effective_date DESC LIMIT 1;
      PERFORM public.aikya_save_subscription(c.id,start_on,NULL,r.daily_quantity,city_rate,'Daily',coalesce(existing_slot,'Morning'),'Active');
    ELSE
      IF r.delivery_date<(now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'Requested delivery date has passed'; END IF;
      IF r.one_litre>0 THEN
        SELECT * INTO STRICT p FROM public.products WHERE name='Buffalo Milk' AND pack='1 litre' AND enabled IS TRUE AND price_paise>0;
        items:=items||jsonb_build_array(jsonb_build_object('product_id',p.id,'quantity',r.one_litre,'price_paise',city_rate));
      END IF;
      IF r.half_litre>0 THEN
        SELECT * INTO STRICT p FROM public.products WHERE name='Buffalo Milk' AND pack='500 ml' AND enabled IS TRUE AND price_paise>0;
        items:=items||jsonb_build_array(jsonb_build_object('product_id',p.id,'quantity',r.half_litre,'price_paise',city_rate/2));
      END IF;
      -- Reserve stock under ordered row locks; copy server-controlled city prices into the existing order ledger.
      FOR v_item IN SELECT * FROM jsonb_to_recordset(items) AS i(product_id bigint,quantity integer,price_paise bigint) ORDER BY product_id LOOP
        SELECT * INTO p FROM public.products WHERE id=v_item.product_id FOR UPDATE;
        IF NOT FOUND OR p.enabled IS DISTINCT FROM true OR p.price_paise IS NULL OR p.price_paise<=0 OR p.name<>'Buffalo Milk' OR p.pack NOT IN ('1 litre','500 ml') OR p.stock IS NULL OR p.stock<v_item.quantity OR v_item.price_paise<>(CASE p.pack WHEN '1 litre' THEN city_rate ELSE city_rate/2 END) THEN
          RAISE EXCEPTION 'Stock or catalogue changed; review before approving';
        END IF;
        v_total:=v_total+v_item.quantity*v_item.price_paise;
      END LOOP;
      INSERT INTO public.orders(id,customer_id,customer_name,order_date,total_paise,paid_paise,status,stock_reserved)
      VALUES(r.id,c.id,c.name,r.delivery_date,v_total,0,'Confirmed',true);
      FOR v_item IN SELECT * FROM jsonb_to_recordset(items) AS i(product_id bigint,quantity integer,price_paise bigint) ORDER BY product_id LOOP
        SELECT * INTO p FROM public.products WHERE id=v_item.product_id;
        INSERT INTO public.order_items(order_id,product_id,product_name,pack,price_paise,quantity)
        VALUES(r.id,p.id,p.name,p.pack,v_item.price_paise,v_item.quantity);
        UPDATE public.products SET stock=stock-v_item.quantity WHERE id=p.id;
      END LOOP;
    END IF;
  END IF;
  UPDATE public.customer_portal_requests SET status='Approved',resolved_at=now() WHERE id=r.id;
  RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.aikya_resolve_portal_request(uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aikya_resolve_portal_request(uuid,text,bigint) TO authenticated;
