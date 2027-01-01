# RLS read-policy consolidation — 2027-01-01

Applied to Supabase project on 2027-01-01 as migration `20270101013120_aikya_consolidate_portal_select_policies`.

The former admin ALL policy and portal SELECT policy overlapped for seven tables. The new single SELECT predicate is the exact OR of the old predicates; INSERT, UPDATE and DELETE retain their original admin-only predicates. All existing authenticated accounts and one unrelated UUID were impersonated inside a rollback-only test, then checked again during the atomic migration. A fingerprint of the actual visible rows was compared for each account/table; the migration raises an exception if any read result changes. No customer/business data was included in the repository. The advisor reported zero performance warnings afterward.

## Applied SQL (already applied to production; do not blindly rerun)

```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='20s';
SET LOCAL search_path=public,auth,pg_temp;

DO $verify$
DECLARE
  actors uuid[];
  actor uuid;
  tab text;
  fingerprint text;
  baseline jsonb := '{}'::jsonb;
  current_snapshot jsonb := '{}'::jsonb;
  actor_tables text[] := ARRAY['customers','deliveries','order_items','orders','payments','products','subscriptions'];
  stmt text;
BEGIN
  SELECT array_agg(id) INTO actors FROM auth.users;
  actors := coalesce(actors,ARRAY[]::uuid[]) || ARRAY['00000000-0000-4000-8000-000000000001'::uuid];
  FOREACH actor IN ARRAY actors LOOP
    PERFORM set_config('request.jwt.claim.sub',actor::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    FOREACH tab IN ARRAY actor_tables LOOP
      EXECUTE format('SELECT md5(coalesce(string_agg(to_jsonb(t)::text, chr(10) ORDER BY to_jsonb(t)::text),'''')) FROM public.%I t',tab) INTO fingerprint;
      baseline := baseline || jsonb_build_object(actor::text||':'||tab,fingerprint);
    END LOOP;
    EXECUTE 'RESET ROLE';
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  DROP POLICY "admin_full_access" ON public.customers;
DROP POLICY "portal_own_customer" ON public.customers;
CREATE POLICY admin_insert ON public.customers FOR INSERT TO authenticated WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_update ON public.customers FOR UPDATE TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_delete ON public.customers FOR DELETE TO authenticated USING (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_or_customer_select ON public.customers FOR SELECT TO authenticated USING ((( SELECT is_admin() AS is_admin)) OR ((user_id = ( SELECT auth.uid() AS uid))));
DROP POLICY "admin_full_access" ON public.deliveries;
DROP POLICY "portal_own_deliveries" ON public.deliveries;
CREATE POLICY admin_insert ON public.deliveries FOR INSERT TO authenticated WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_update ON public.deliveries FOR UPDATE TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_delete ON public.deliveries FOR DELETE TO authenticated USING (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_or_customer_select ON public.deliveries FOR SELECT TO authenticated USING ((( SELECT is_admin() AS is_admin)) OR ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = deliveries.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))));
DROP POLICY "admin_full_access" ON public.order_items;
DROP POLICY "portal_own_items" ON public.order_items;
CREATE POLICY admin_insert ON public.order_items FOR INSERT TO authenticated WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_update ON public.order_items FOR UPDATE TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_delete ON public.order_items FOR DELETE TO authenticated USING (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_or_customer_select ON public.order_items FOR SELECT TO authenticated USING ((( SELECT is_admin() AS is_admin)) OR ((EXISTS ( SELECT 1
   FROM (orders o
     JOIN customers c ON ((c.id = o.customer_id)))
  WHERE ((o.id = order_items.order_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))));
DROP POLICY "admin_full_access" ON public.orders;
DROP POLICY "portal_own_orders" ON public.orders;
CREATE POLICY admin_insert ON public.orders FOR INSERT TO authenticated WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_update ON public.orders FOR UPDATE TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_delete ON public.orders FOR DELETE TO authenticated USING (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_or_customer_select ON public.orders FOR SELECT TO authenticated USING ((( SELECT is_admin() AS is_admin)) OR ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = orders.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))));
DROP POLICY "admin_full_access" ON public.payments;
DROP POLICY "portal_own_payments" ON public.payments;
CREATE POLICY admin_insert ON public.payments FOR INSERT TO authenticated WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_update ON public.payments FOR UPDATE TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_delete ON public.payments FOR DELETE TO authenticated USING (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_or_customer_select ON public.payments FOR SELECT TO authenticated USING ((( SELECT is_admin() AS is_admin)) OR ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = payments.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))));
DROP POLICY "admin_full_access" ON public.products;
DROP POLICY "portal_milk_catalog" ON public.products;
CREATE POLICY admin_insert ON public.products FOR INSERT TO authenticated WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_update ON public.products FOR UPDATE TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_delete ON public.products FOR DELETE TO authenticated USING (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_or_customer_select ON public.products FOR SELECT TO authenticated USING ((( SELECT is_admin() AS is_admin)) OR (((enabled IS TRUE) AND (name = 'Buffalo Milk'::text) AND (pack = ANY (ARRAY['1 litre'::text, '500 ml'::text])) AND (price_paise > 0))));
DROP POLICY "admin_full_access" ON public.subscriptions;
DROP POLICY "portal_own_plans" ON public.subscriptions;
CREATE POLICY admin_insert ON public.subscriptions FOR INSERT TO authenticated WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_update ON public.subscriptions FOR UPDATE TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_delete ON public.subscriptions FOR DELETE TO authenticated USING (( SELECT is_admin() AS is_admin));
CREATE POLICY admin_or_customer_select ON public.subscriptions FOR SELECT TO authenticated USING ((( SELECT is_admin() AS is_admin)) OR ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = subscriptions.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))));
  FOREACH actor IN ARRAY actors LOOP
    PERFORM set_config('request.jwt.claim.sub',actor::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    FOREACH tab IN ARRAY actor_tables LOOP
      EXECUTE format('SELECT md5(coalesce(string_agg(to_jsonb(t)::text, chr(10) ORDER BY to_jsonb(t)::text),'''')) FROM public.%I t',tab) INTO fingerprint;
      current_snapshot := current_snapshot || jsonb_build_object(actor::text||':'||tab,fingerprint);
    END LOOP;
    EXECUTE 'RESET ROLE';
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  IF baseline IS DISTINCT FROM current_snapshot THEN
    RAISE EXCEPTION 'RLS access comparison failed; entire migration rolled back';
  END IF;
END
$verify$;
COMMIT;
```

## Rollback SQL (only if required after review)

```sql
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL search_path=public,auth,pg_temp;
DROP POLICY admin_insert ON public.customers;
DROP POLICY admin_update ON public.customers;
DROP POLICY admin_delete ON public.customers;
DROP POLICY admin_or_customer_select ON public.customers;
CREATE POLICY "admin_full_access" ON public.customers FOR ALL TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY "portal_own_customer" ON public.customers FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));
DROP POLICY admin_insert ON public.deliveries;
DROP POLICY admin_update ON public.deliveries;
DROP POLICY admin_delete ON public.deliveries;
DROP POLICY admin_or_customer_select ON public.deliveries;
CREATE POLICY "admin_full_access" ON public.deliveries FOR ALL TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY "portal_own_deliveries" ON public.deliveries FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = deliveries.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))));
DROP POLICY admin_insert ON public.order_items;
DROP POLICY admin_update ON public.order_items;
DROP POLICY admin_delete ON public.order_items;
DROP POLICY admin_or_customer_select ON public.order_items;
CREATE POLICY "admin_full_access" ON public.order_items FOR ALL TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY "portal_own_items" ON public.order_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM (orders o
     JOIN customers c ON ((c.id = o.customer_id)))
  WHERE ((o.id = order_items.order_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))));
DROP POLICY admin_insert ON public.orders;
DROP POLICY admin_update ON public.orders;
DROP POLICY admin_delete ON public.orders;
DROP POLICY admin_or_customer_select ON public.orders;
CREATE POLICY "admin_full_access" ON public.orders FOR ALL TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY "portal_own_orders" ON public.orders FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = orders.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))));
DROP POLICY admin_insert ON public.payments;
DROP POLICY admin_update ON public.payments;
DROP POLICY admin_delete ON public.payments;
DROP POLICY admin_or_customer_select ON public.payments;
CREATE POLICY "admin_full_access" ON public.payments FOR ALL TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY "portal_own_payments" ON public.payments FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = payments.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))));
DROP POLICY admin_insert ON public.products;
DROP POLICY admin_update ON public.products;
DROP POLICY admin_delete ON public.products;
DROP POLICY admin_or_customer_select ON public.products;
CREATE POLICY "admin_full_access" ON public.products FOR ALL TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY "portal_milk_catalog" ON public.products FOR SELECT TO authenticated USING (((enabled IS TRUE) AND (name = 'Buffalo Milk'::text) AND (pack = ANY (ARRAY['1 litre'::text, '500 ml'::text])) AND (price_paise > 0)));
DROP POLICY admin_insert ON public.subscriptions;
DROP POLICY admin_update ON public.subscriptions;
DROP POLICY admin_delete ON public.subscriptions;
DROP POLICY admin_or_customer_select ON public.subscriptions;
CREATE POLICY "admin_full_access" ON public.subscriptions FOR ALL TO authenticated USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));
CREATE POLICY "portal_own_plans" ON public.subscriptions FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM customers c
  WHERE ((c.id = subscriptions.customer_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))));
COMMIT;
```

## Release and backup

Premium UI source `01cae7e` deployed to Cloudflare production `b4c47864`; previous deployment `5fe9650c` retained. PR #2 and PR #1 merged after CI and live checks. Business-data backup is private, with a daily scheduled snapshot; a full PostgreSQL/auth restoration requires a separate CLI backup. Do not store customer records or credentials in GitHub.
