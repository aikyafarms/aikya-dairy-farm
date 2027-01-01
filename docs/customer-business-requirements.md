# Aikya Farms customer portal requirements
Confirmed 2026-12-31; updated city pricing.
- Avanigadda: INR 100/litre, INR 50/500 ml.
- Vijayawada: INR 120/litre, INR 60/500 ml.
- Monthly billing for actual subscription deliveries; separate one-time order ledger.
- Existing customer rates and historical transactions are preserved. New and explicitly requested, approved plans use city pricing.
- Admin verifies registration and capacity before activating deliveries; new subscriptions start the next day.
- Free-only launch: existing Supabase, Cloudflare Pages and email/password authentication. SMS OTP and aikyafarms.com deferred.
- Both admin and customer builds are tested before production deployment; no paid services.
