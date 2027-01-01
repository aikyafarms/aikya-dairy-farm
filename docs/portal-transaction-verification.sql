-- Disposable database integration test. Run all statements together.
-- Never commit this transaction. Uses synthetic accounts/IDs and read-only
-- verification after rollback. No real customer is changed. No email is sent.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='25s';

INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) VALUES
('be202612-0000-4000-8000-000000000001','aikya-transaction-qa-a@example.invalid',now(),'{}','{}',now(),now()),
('be202612-0000-4000-8000-000000000002','aikya-transaction-qa-b@example.invalid',now(),'{}','{}',now(),now()),
('be202612-0000-4000-8000-000000000003','aikya-transaction-qa-admin@example.invalid',now(),'{}','{}',now(),now());
INSERT INTO public.profiles(id,full_name,role) VALUES ('be202612-0000-4000-8000-000000000003','Disposable QA admin','admin');

INSERT INTO public.customers(id,user_id,name,phone,address,quantity,rate_paise,start_date,status,portal_city)
OVERRIDING SYSTEM VALUE
VALUES
(-902612310001,'be202612-0000-4000-8000-000000000001','QA ONLY — Avanigadda','6999999821','QA ONLY',2,10000,(date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)-interval '1 month')::date,'Active','Avanigadda'),
(-902612310002,'be202612-0000-4000-8000-000000000002','QA ONLY — Vijayawada','6999999822','QA ONLY',1,12000,(date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)-interval '1 month')::date,'Active','Vijayawada');

INSERT INTO public.subscriptions(customer_id,effective_date,quantity,rate_paise,frequency,slot,status)
SELECT id,start_date,quantity,rate_paise,'Daily','Morning','Active'
FROM public.customers WHERE id IN (-902612310001,-902612310002);

-- Snapshot the catalogue within the same transaction. Only the temporary order
-- tests lock the matching products; the enclosing rollback restores all stock.
CREATE TEMP TABLE aikya_qa_stock ON COMMIT DROP AS
SELECT id,pack,stock FROM public.products WHERE enabled IS TRUE AND name='Buffalo Milk' AND pack IN ('1 litre','500 ml');
GRANT SELECT ON aikya_qa_stock TO authenticated;
DO $qa$
BEGIN
 IF (SELECT count(*) FROM aikya_qa_stock)<>2 OR EXISTS(SELECT FROM aikya_qa_stock WHERE stock<2) THEN RAISE EXCEPTION 'QA needs one enabled product per pack and at least two packs available'; END IF;
END $qa$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"be202612-0000-4000-8000-000000000001","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','be202612-0000-4000-8000-000000000001',true);

INSERT INTO public.customer_portal_requests(id,kind,one_litre,half_litre,delivery_date)
VALUES ('be202612-0000-4000-8000-000000000011','order',1,1,(now() AT TIME ZONE 'Asia/Kolkata')::date);
DO $qa$
BEGIN
 IF NOT EXISTS(SELECT FROM public.customer_portal_requests WHERE id='be202612-0000-4000-8000-000000000011' AND status='Pending') THEN RAISE EXCEPTION 'Request missing from customer portal'; END IF;
 IF EXISTS(SELECT FROM public.orders WHERE id='be202612-0000-4000-8000-000000000011') THEN RAISE EXCEPTION 'Order confirmed before admin approval'; END IF;
 BEGIN
  PERFORM public.aikya_resolve_portal_request('be202612-0000-4000-8000-000000000011','approve',NULL);
  RAISE EXCEPTION 'Unexpected self approval';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Administrator access required' THEN RAISE; END IF; END;
END $qa$;

SELECT set_config('request.jwt.claims','{"sub":"be202612-0000-4000-8000-000000000002","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','be202612-0000-4000-8000-000000000002',true);
DO $qa$
BEGIN
 IF EXISTS(SELECT FROM public.customer_portal_requests WHERE id='be202612-0000-4000-8000-000000000011') THEN RAISE EXCEPTION 'Customer B sees customer A request'; END IF;
END $qa$;
INSERT INTO public.customer_portal_requests(id,kind,one_litre,half_litre,delivery_date)
VALUES ('be202612-0000-4000-8000-000000000012','order',1,1,(now() AT TIME ZONE 'Asia/Kolkata')::date+1);

SELECT set_config('request.jwt.claims','{"sub":"be202612-0000-4000-8000-000000000003","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','be202612-0000-4000-8000-000000000003',true);
DO $qa$
DECLARE billmonth date:=(date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)-interval '1 month')::date;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'QA admin role not available'; END IF;
 IF EXISTS(SELECT FROM public.products p JOIN aikya_qa_stock s USING(id) WHERE p.stock<>s.stock) THEN RAISE EXCEPTION 'Pending order changed stock'; END IF;
 PERFORM public.aikya_resolve_portal_request('be202612-0000-4000-8000-000000000011','approve',NULL);
 IF NOT EXISTS(SELECT FROM public.orders WHERE id='be202612-0000-4000-8000-000000000011' AND total_paise=15000 AND status='Confirmed' AND stock_reserved) THEN RAISE EXCEPTION 'Avanigadda total or confirmation incorrect'; END IF;
 IF (SELECT count(*) FROM public.order_items WHERE order_id='be202612-0000-4000-8000-000000000011')<>2 THEN RAISE EXCEPTION 'Missing approved order items'; END IF;
 IF EXISTS(SELECT FROM public.products p JOIN aikya_qa_stock s USING(id) WHERE p.stock<>s.stock-1) THEN RAISE EXCEPTION 'Stock reservation incorrect'; END IF;
 BEGIN
  PERFORM public.aikya_resolve_portal_request('be202612-0000-4000-8000-000000000011','approve',NULL);
  RAISE EXCEPTION 'Duplicate approval unexpectedly succeeded';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Request is not pending' THEN RAISE; END IF; END;
 PERFORM public.aikya_change_order('be202612-0000-4000-8000-000000000011','deliver',NULL);
 PERFORM public.aikya_change_order('be202612-0000-4000-8000-000000000011','pay','UPI');
 PERFORM public.aikya_change_order('be202612-0000-4000-8000-000000000011','pay','UPI');
 IF NOT EXISTS(SELECT FROM public.orders WHERE id='be202612-0000-4000-8000-000000000011' AND status='Delivered' AND paid_paise=15000 AND payment_method='UPI' AND stock_reserved=false) THEN RAISE EXCEPTION 'Delivery or order payment incorrect'; END IF;
 PERFORM public.aikya_resolve_portal_request('be202612-0000-4000-8000-000000000012','approve',NULL);
 IF NOT EXISTS(SELECT FROM public.orders WHERE id='be202612-0000-4000-8000-000000000012' AND total_paise=18000 AND status='Confirmed') THEN RAISE EXCEPTION 'Vijayawada total incorrect'; END IF;
 BEGIN
  PERFORM public.aikya_change_order('be202612-0000-4000-8000-000000000012','deliver',NULL);
  RAISE EXCEPTION 'Future order incorrectly delivered';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Only due confirmed orders with known stock can be delivered' THEN RAISE; END IF; END;
 PERFORM public.aikya_change_order('be202612-0000-4000-8000-000000000012','cancel',NULL);
 PERFORM public.aikya_change_order('be202612-0000-4000-8000-000000000012','cancel',NULL);
 IF EXISTS(SELECT FROM public.products p JOIN aikya_qa_stock s USING(id) WHERE p.stock<>s.stock-1) THEN RAISE EXCEPTION 'Stock cancellation did not restore or restored twice'; END IF;

 -- Actual historical delivery rates determine the monthly bill. A skipped day is
 -- not chargeable. Payments to one-time orders remain in the orders ledger.
 PERFORM public.aikya_save_delivery(-902612310001,billmonth,2,'Delivered');
 PERFORM public.aikya_save_delivery(-902612310001,billmonth+1,2,'Skipped');
 PERFORM public.aikya_save_delivery(-902612310001,billmonth+2,1.5,'Delivered');
 PERFORM public.aikya_save_delivery(-902612310002,billmonth,1,'Delivered');
 IF (SELECT sum(round(quantity*rate_paise)) FROM public.deliveries WHERE customer_id=-902612310001 AND status='Delivered')<>35000 THEN RAISE EXCEPTION 'Avanigadda monthly bill incorrect'; END IF;
 IF (SELECT sum(round(quantity*rate_paise)) FROM public.deliveries WHERE customer_id=-902612310002 AND status='Delivered')<>12000 THEN RAISE EXCEPTION 'Vijayawada monthly bill incorrect'; END IF;
 PERFORM public.aikya_record_payment(-902612310001,billmonth,10000,'Cash','be202612-0000-4000-8000-000000000021');
 PERFORM public.aikya_record_payment(-902612310001,billmonth,10000,'Cash','be202612-0000-4000-8000-000000000021');
 IF (SELECT count(*) FROM public.payments WHERE customer_id=-902612310001)<>1 OR (SELECT sum(amount_paise) FROM public.payments WHERE customer_id=-902612310001)<>10000 THEN RAISE EXCEPTION 'Duplicate or incorrect monthly payment'; END IF;
 BEGIN
  PERFORM public.aikya_record_payment(-902612310001,billmonth,30000,'Cash','be202612-0000-4000-8000-000000000022');
  RAISE EXCEPTION 'Overpayment accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Payment exceeds current outstanding balance' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.aikya_save_delivery(-902612310001,billmonth,1,'Delivered');
  RAISE EXCEPTION 'Paid delivery incorrectly altered';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Cannot change a delivered item after a payment for its month; review correction separately' THEN RAISE; END IF; END;
END $qa$;

SELECT set_config('request.jwt.claims','{"sub":"be202612-0000-4000-8000-000000000001","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','be202612-0000-4000-8000-000000000001',true);
DO $qa$
BEGIN
 IF (SELECT count(*) FROM public.deliveries)<>3 OR (SELECT count(*) FROM public.payments)<>1 OR (SELECT count(*) FROM public.orders)<>1 THEN RAISE EXCEPTION 'Customer A cannot see own data or sees other data'; END IF;
 IF EXISTS(SELECT FROM public.orders WHERE customer_id=-902612310002) OR EXISTS(SELECT FROM public.deliveries WHERE customer_id=-902612310002) THEN RAISE EXCEPTION 'Customer A sees customer B records'; END IF;
 IF (SELECT sum(round(quantity*rate_paise)) FROM public.deliveries WHERE status='Delivered')-(SELECT sum(amount_paise) FROM public.payments)<>25000 THEN RAISE EXCEPTION 'Outstanding balance incorrect'; END IF;
 BEGIN
  PERFORM public.aikya_record_payment(-902612310001,date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)::date,100,'Cash','be202612-0000-4000-8000-000000000023');
  RAISE EXCEPTION 'Customer was allowed to record own payment';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Administrator access required' THEN RAISE; END IF; END;
END $qa$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS: order approval, both prices, stock reservation, delivery, payment, cancellation, monthly bill and customer isolation; all fixtures rolled back' AS result
WHERE NOT EXISTS(SELECT FROM public.customers WHERE id IN (-902612310001,-902612310002))
AND NOT EXISTS(SELECT FROM auth.users WHERE id IN ('be202612-0000-4000-8000-000000000001','be202612-0000-4000-8000-000000000002','be202612-0000-4000-8000-000000000003'))
AND NOT EXISTS(SELECT FROM public.orders WHERE id IN ('be202612-0000-4000-8000-000000000011','be202612-0000-4000-8000-000000000012'));
