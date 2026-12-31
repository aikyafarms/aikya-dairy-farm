# Customer portal release checklist (31 December 2026)

## Validated

- Preview customer portal: https://customer-portal.aikya-dairy-farm.pages.dev/customer
- Preview admin: https://customer-portal.aikya-dairy-farm.pages.dev/
- Existing production admin remains https://aikya-dairy-farm.pages.dev/.
- Milk prices are fixed by delivery city: Avanigadda ₹100/L (₹50/500 ml), Vijayawada ₹120/L (₹60/500 ml).
- Subscription billing uses completed milk deliveries at their saved rates. One-time orders have separate amounts, payments and status.
- Ran `docs/portal-transaction-verification.sql` against the linked Supabase project on 31 December 2026. Order approval, city-specific pricing, reservation, idempotent retries, cancellation/restocking, delivery/payment, monthly billing, and customer isolation passed. The enclosing transaction rolled back. Independent follow-up confirmed no test customers, orders, requests, payments or stock changes remained.
- Existing unit checks cover city pricing, billing and authentication feedback.
- Browser smoke test: `tests/customer-ui-smoke.mjs` uses a placeholder-configured build and intercepted API calls; customer email delivery and database writes are NOT part of that test. CI runs it using disposable synthetic data.

## Release gates

1. Keep email confirmation enabled. Built-in Supabase SMTP is limited to team members, so public customer signup is NOT production-ready yet. Configure a verified transactional email sender using a free provider (e.g. Brevo Free, 300 sends/day as of this date). Use the provider SMTP credentials only in Supabase Authentication settings, never in Vite/GitHub/browser bundles. Verify a signup and a resend to an inbox outside the Supabase team. Review Auth rate limits and confirm exact redirect URLs.
2. Resolve all build/browser smoke failures and review both the preview customer and admin screens. Test customer access with a verified disposable account and never approve a real order as a test.
3. Back up business data privately. In admin: refresh cloud data, confirm both core and operations loaded, then Backup & Restore → Download Available Data Backup. The version 3 JSON is an application export, not a full database/auth backup; it may be partial and has no automatic restore function. Do not upload customer records to the public repository.
4. Free Supabase projects do not include automatic daily backups. Arrange a periodic encrypted off-site logical backup with the owner's authenticated Supabase CLI, recording verified project reference and time. Use the current official CLI backup/restore guide for roles, schema, data (including auth migration), privileges, and storage objects separately. Test restoration into an isolated non-production project before relying on it. Keep credentials and backup contents in private storage. Never run a restore against production for testing.
5. When email and smoke gates pass and backup readiness is confirmed, authorize production promotion of the tested preview build. Keep the previous Pages deployment for rollback. Verify existing admin login, Customer Requests, deliveries, and both prices post-promotion.
6. Custom domain aikyafarms.com is optional and deferred until owner approves a paid registration, if necessary. No paid upgrade or domain purchase is needed for preview development.

References:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan
