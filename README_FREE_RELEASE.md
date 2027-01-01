# Free internal-use mobile release

This update adds an installable web app manifest, a network-only service worker, mobile navigation, and manual WhatsApp bill/reminder sharing directly from Payments. The same bill calculation is used in the WhatsApp screen. No WhatsApp API is connected, and no messages are automatically sent. The app requires internet access; the service worker does not cache customer or payment data.

## Local checks

```sh
npm ci
npm run build
node --test tests/business.test.js tests/bill-message.test.js tests/operations-audit.test.js
```

Use the existing private `.env.local` file with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put administrator passwords or backend/secret API keys into a Vite environment variable.

## Free hosting (Cloudflare Pages)

After reviewing the feature branch, verifying cloud operations readiness and reconciling any test data:

1. Sign in to a personal Cloudflare account, not an employer account.
2. Create a Pages application connected only to this repository. Choose the reviewed branch for the pilot; main is not changed by this update.
3. Framework: Vite. Build command: `npm run build`. Output directory: `dist`.
4. In the Pages build environment set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Use the project's publishable key only. These values are included in public JavaScript; RLS and administrator checks protect records.
5. Deploy. Use the free pages.dev HTTPS hostname. Confirm unauthorized visitors see only login and that the intended administrator can sign in. Verify the current Supabase URL configuration for the deployed origin, especially if adding password-reset or redirect-based authentication later.
6. On Android use your supported browser's Install app / Add to Home screen option. On iPhone use Safari → Share → Add to Home Screen. No store listing is needed. Browser install options vary; internet and valid login remain required.

No external hosting has been provisioned by this change. Free service limits and provider terms apply. Test data and legitimate business records must be distinguished before a live rollout. The cloud operations update described in README_CLOUD_OPERATIONS.md synchronizes Products, Milk Orders, Expenses and manually created Calendar records for reconciled devices. Open Supabase Preview → Compare browser and cloud records to identify unmatched or different IDs and business fields. This check is read-only; matching fields do not guarantee every database column is identical. Export a secure backup from the original device; never put a backup into a public repository. Do not start managing the same local-only inventory from multiple devices before reconciliation and cloud migration.

## Sharing bills

From Payments, select the billing month and View bill, then Share bill on WhatsApp. Review the customer, recipient number and exact message, confirm permission to contact, then open WhatsApp and manually press Send. The preview is bound to the exact message and recipient; changes invalidate the confirmation. No delivery receipts or send automation are tracked.

## Before launch

Review the live payment workflow with an actual authorized payment (never invent one), handle test customer/transactions explicitly, reconcile local-only records, and verify data access and mobile login on the hosted origin. Free Supabase is not a guaranteed uptime service; download secure business backups regularly.
