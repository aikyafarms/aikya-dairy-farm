-- Aikya Dairy Farm operations integration. No business rows are rewritten.
-- Legacy order reservation state is intentionally NULL; never infer historic stock deductions.
BEGIN;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS client_request_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS aikya_products_request_uidx ON public.products(client_request_id) WHERE client_request_id IS NOT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stock_reserved boolean;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS voided_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_order_items_product ON public.order_items(product_id);

CREATE OR REPLACE FUNCTION public.aikya_operations_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT coalesce(public.is_admin(),false)
$$;

-- For catalogue edits compare all mutable fields with the snapshot the administrator reviewed.
CREATE OR REPLACE FUNCTION public.aikya_save_product(
 p_id bigint,p_request_id uuid,p_expected jsonb,p_name text,p_pack text,p_price_paise bigint,
 p_stock numeric,p_description text,p_image text,p_enabled boolean
) RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_product public.products%ROWTYPE; v_fields jsonb; v_desired jsonb;
BEGIN
 IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF p_name IS NULL OR btrim(p_name)='' OR length(p_name)>200 OR p_pack IS NULL OR btrim(p_pack)='' OR length(p_pack)>100
    OR (p_price_paise IS NOT NULL AND (p_price_paise<1 OR p_price_paise>1000000000))
    OR p_stock IS NULL OR p_stock<0 OR p_stock>1000000 OR p_stock<>trunc(p_stock)
    OR p_enabled IS NULL OR length(coalesce(p_description,''))>2000 OR length(coalesce(p_image,''))>2048
    OR (coalesce(p_image,'')<>'' AND p_image !~* '^https://')
 THEN RAISE EXCEPTION 'Invalid product details'; END IF;
 v_desired:=jsonb_build_object('name',btrim(p_name),'pack',btrim(p_pack),'price_paise',p_price_paise,'stock',p_stock,'description',coalesce(p_description,''),'image',coalesce(p_image,''),'enabled',p_enabled);
 IF p_id IS NULL THEN
   IF p_request_id IS NULL THEN RAISE EXCEPTION 'Product request ID required'; END IF;
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('aikya-product:'||p_request_id::text,0));
   SELECT * INTO v_product FROM public.products WHERE client_request_id=p_request_id;
   IF FOUND THEN
     v_fields:=jsonb_build_object('name',v_product.name,'pack',v_product.pack,'price_paise',v_product.price_paise,'stock',v_product.stock,'description',coalesce(v_product.description,''),'image',coalesce(v_product.image,''),'enabled',v_product.enabled);
     IF v_fields IS DISTINCT FROM v_desired THEN RAISE EXCEPTION 'Product request already used; refresh data before retrying'; END IF;
     RETURN v_product.id;
   END IF;
   INSERT INTO public.products(name,pack,price_paise,stock,description,image,enabled,client_request_id)
   VALUES(btrim(p_name),btrim(p_pack),p_price_paise,p_stock,coalesce(p_description,''),coalesce(p_image,''),p_enabled,p_request_id)
   RETURNING id INTO p_id;
   RETURN p_id;
 END IF;
 SELECT * INTO v_product FROM public.products WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product not found'; END IF;
 v_fields:=jsonb_build_object('name',v_product.name,'pack',v_product.pack,'price_paise',v_product.price_paise,'stock',v_product.stock,'description',coalesce(v_product.description,''),'image',coalesce(v_product.image,''),'enabled',v_product.enabled);
 IF v_fields=v_desired THEN RETURN p_id; END IF;
 IF p_expected IS DISTINCT FROM v_fields THEN RAISE EXCEPTION 'Product or stock changed; refresh and reopen the editor'; END IF;
 UPDATE public.products SET name=btrim(p_name),pack=btrim(p_pack),price_paise=p_price_paise,stock=p_stock,description=coalesce(p_description,''),image=coalesce(p_image,''),enabled=p_enabled WHERE id=p_id;
 RETURN p_id;
END $$;

-- Client chooses a UUID once. Lock it so ambiguous retries do not double-reserve stock.
-- Product locks are acquired in a deterministic ID order, and prices are checked against the reviewed quote.
CREATE OR REPLACE FUNCTION public.aikya_create_order(
 p_order_id uuid,p_customer_id bigint,p_order_date date,p_items jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_customer public.customers%ROWTYPE; v_order public.orders%ROWTYPE;
 v_product public.products%ROWTYPE; v_item record; v_total numeric:=0;
 v_count integer; v_requested jsonb; v_saved jsonb;
BEGIN
 IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF p_order_id IS NULL OR p_customer_id IS NULL OR p_order_date IS NULL OR p_items IS NULL OR jsonb_typeof(p_items)<>'array'
 THEN RAISE EXCEPTION 'Invalid order details'; END IF;
 IF jsonb_array_length(p_items)<1 OR jsonb_array_length(p_items)>100 THEN RAISE EXCEPTION 'Select 1–100 order items'; END IF;
 IF EXISTS(SELECT FROM jsonb_to_recordset(p_items) AS i(product_id bigint,quantity numeric,price_paise bigint)
  WHERE i.product_id IS NULL OR i.product_id<=0 OR i.quantity IS NULL OR i.quantity<1 OR i.quantity>1000000 OR i.quantity<>trunc(i.quantity) OR i.price_paise IS NULL OR i.price_paise<1 OR i.price_paise>1000000000)
 THEN RAISE EXCEPTION 'Invalid order item'; END IF;
 SELECT count(DISTINCT i.product_id) INTO v_count FROM jsonb_to_recordset(p_items) AS i(product_id bigint);
 IF v_count<>jsonb_array_length(p_items) THEN RAISE EXCEPTION 'Duplicate order product'; END IF;
 SELECT jsonb_agg(jsonb_build_array(i.product_id,i.quantity,i.price_paise) ORDER BY i.product_id)
 INTO v_requested FROM jsonb_to_recordset(p_items) AS i(product_id bigint,quantity numeric,price_paise bigint);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('aikya-order:'||p_order_id::text,0));
 SELECT * INTO v_order FROM public.orders WHERE id=p_order_id;
 IF FOUND THEN
   SELECT jsonb_agg(jsonb_build_array(i.product_id,i.quantity,i.price_paise) ORDER BY i.product_id)
   INTO v_saved FROM public.order_items i WHERE i.order_id=p_order_id;
   IF v_order.customer_id IS DISTINCT FROM p_customer_id OR v_order.order_date IS DISTINCT FROM p_order_date OR v_saved IS DISTINCT FROM v_requested
   THEN RAISE EXCEPTION 'Order request already used with different details'; END IF;
   RETURN p_order_id;
 END IF;
 IF p_order_date<(now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'Order date cannot be in the past'; END IF;
 SELECT * INTO v_customer FROM public.customers WHERE id=p_customer_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found'; END IF;
 FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS i(product_id bigint,quantity numeric,price_paise bigint) ORDER BY product_id LOOP
   SELECT * INTO v_product FROM public.products WHERE id=v_item.product_id FOR UPDATE;
   IF NOT FOUND OR v_product.enabled IS DISTINCT FROM true OR v_product.price_paise IS DISTINCT FROM v_item.price_paise OR v_product.stock IS NULL OR v_product.stock<v_item.quantity
   THEN RAISE EXCEPTION 'Stock or price changed; refresh cloud data and review the order'; END IF;
   v_total:=v_total+v_item.price_paise*v_item.quantity;
 END LOOP;
 IF v_total>9007199254740991 THEN RAISE EXCEPTION 'Order total too large'; END IF;
 INSERT INTO public.orders(id,customer_id,customer_name,order_date,total_paise,paid_paise,status,stock_reserved)
 VALUES(p_order_id,p_customer_id,v_customer.name,p_order_date,v_total::bigint,0,'Confirmed',true);
 FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS i(product_id bigint,quantity numeric,price_paise bigint) ORDER BY product_id LOOP
   SELECT * INTO v_product FROM public.products WHERE id=v_item.product_id;
   INSERT INTO public.order_items(order_id,product_id,product_name,pack,price_paise,quantity)
   VALUES(p_order_id,v_product.id,v_product.name,v_product.pack,v_product.price_paise,v_item.quantity);
   UPDATE public.products SET stock=stock-v_item.quantity WHERE id=v_product.id;
 END LOOP;
 RETURN p_order_id;
END $$;

-- Only cancel orders with a known reservation; existing orders remain historical.
-- Repeated cancel/deliver/payment calls are safe; never restore stock twice.
CREATE OR REPLACE FUNCTION public.aikya_change_order(p_order_id uuid,p_action text,p_method text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_order public.orders%ROWTYPE; v_item record; v_stock numeric;
BEGIN
 IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 SELECT * INTO v_order FROM public.orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
 IF p_action='cancel' THEN
   IF v_order.status='Cancelled' THEN RETURN p_order_id; END IF;
   IF v_order.status IS DISTINCT FROM 'Confirmed' OR coalesce(v_order.paid_paise,0)<>0 OR v_order.stock_reserved IS DISTINCT FROM true
   THEN RAISE EXCEPTION 'Only unpaid confirmed orders with recorded reservations can be cancelled'; END IF;
   IF NOT EXISTS(SELECT FROM public.order_items WHERE order_id=p_order_id) OR EXISTS(SELECT FROM public.order_items WHERE order_id=p_order_id AND product_id IS NULL)
   THEN RAISE EXCEPTION 'Order items require review'; END IF;
   FOR v_item IN SELECT product_id,sum(quantity) quantity FROM public.order_items WHERE order_id=p_order_id GROUP BY product_id ORDER BY product_id LOOP
     SELECT stock INTO v_stock FROM public.products WHERE id=v_item.product_id FOR UPDATE;
     IF NOT FOUND OR v_stock IS NULL THEN RAISE EXCEPTION 'Product stock requires review'; END IF;
     UPDATE public.products SET stock=stock+v_item.quantity WHERE id=v_item.product_id;
   END LOOP;
   UPDATE public.orders SET status='Cancelled',stock_reserved=false WHERE id=p_order_id;
 ELSIF p_action='deliver' THEN
   IF v_order.status='Delivered' THEN RETURN p_order_id; END IF;
   IF v_order.status IS DISTINCT FROM 'Confirmed' OR v_order.stock_reserved IS DISTINCT FROM true OR v_order.order_date>(now() AT TIME ZONE 'Asia/Kolkata')::date
   THEN RAISE EXCEPTION 'Only due confirmed orders with known stock can be delivered'; END IF;
   UPDATE public.orders SET status='Delivered',stock_reserved=false WHERE id=p_order_id;
 ELSIF p_action='pay' THEN
   IF p_method IS NULL OR p_method NOT IN ('Cash','UPI','Bank transfer') THEN RAISE EXCEPTION 'Invalid payment method'; END IF;
   IF v_order.status NOT IN ('Confirmed','Delivered') OR v_order.status IS NULL OR v_order.total_paise<=0 THEN RAISE EXCEPTION 'Order cannot be paid'; END IF;
   IF coalesce(v_order.paid_paise,0)=v_order.total_paise THEN
     IF v_order.payment_method IS DISTINCT FROM p_method THEN RAISE EXCEPTION 'Order already paid; refresh data'; END IF;
     RETURN p_order_id;
   END IF;
   IF coalesce(v_order.paid_paise,0)<>0 THEN RAISE EXCEPTION 'Historical partial order payment requires manual reconciliation'; END IF;
   UPDATE public.orders SET paid_paise=total_paise,payment_method=p_method,paid_at=now() WHERE id=p_order_id;
 ELSE RAISE EXCEPTION 'Invalid order action';
 END IF;
 RETURN p_order_id;
END $$;

-- Corrections keep an expense record rather than deleting its amount or description.
CREATE OR REPLACE FUNCTION public.aikya_void_expense(p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 UPDATE public.expenses SET voided_at=coalesce(voided_at,now()) WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expense not found'; END IF;
 RETURN p_id;
END $$;

REVOKE ALL ON FUNCTION public.aikya_operations_ready() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aikya_save_product(bigint,uuid,jsonb,text,text,bigint,numeric,text,text,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aikya_create_order(uuid,bigint,date,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aikya_change_order(uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aikya_void_expense(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aikya_operations_ready(),public.aikya_save_product(bigint,uuid,jsonb,text,text,bigint,numeric,text,text,boolean),public.aikya_create_order(uuid,bigint,date,jsonb),public.aikya_change_order(uuid,text,text),public.aikya_void_expense(uuid) TO authenticated;
COMMIT;
