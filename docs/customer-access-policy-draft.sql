-- Draft only: do not apply until tested with separate customer accounts.
-- Existing admin policies remain unchanged.
BEGIN;
CREATE POLICY customer_read_own ON public.customers
FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY customer_read_own_orders ON public.orders
FOR SELECT TO authenticated USING (EXISTS (
 SELECT 1 FROM public.customers c WHERE c.id = orders.customer_id AND c.user_id = (SELECT auth.uid())
));
CREATE POLICY customer_read_own_items ON public.order_items
FOR SELECT TO authenticated USING (EXISTS (
 SELECT 1 FROM public.orders o JOIN public.customers c ON c.id = o.customer_id
 WHERE o.id = order_items.order_id AND c.user_id = (SELECT auth.uid())
));
CREATE POLICY customer_read_own_subscriptions ON public.subscriptions
FOR SELECT TO authenticated USING (EXISTS (
 SELECT 1 FROM public.customers c WHERE c.id = subscriptions.customer_id AND c.user_id = (SELECT auth.uid())
));
-- No customer write permissions. Order creation requires validated server-side pricing.
-- Roll back by default; change only in an approved migration after validation.
ROLLBACK;
