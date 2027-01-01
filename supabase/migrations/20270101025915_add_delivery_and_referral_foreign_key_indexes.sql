SET LOCAL lock_timeout = '3s';
CREATE INDEX IF NOT EXISTS idx_deliveries_delivery_person_id ON public.deliveries (delivery_person_id);
CREATE INDEX IF NOT EXISTS idx_referral_rewards_referrer_id ON public.referral_rewards (referrer_id);
