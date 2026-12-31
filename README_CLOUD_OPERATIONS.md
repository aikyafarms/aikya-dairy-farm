# Cloud operations integration

The approved `20261231041329_aikya_cloud_operations_integration.sql` migration was applied to the project's existing database. It adds nullable request/reservation/void fields, two indexes and five security-invoker RPCs (authenticated administrators only). It does not copy, delete or rewrite pre-existing business records. Existing RLS remains enabled.

## Workflow
- **Products:** existing cloud catalogue and stock. Edits compare the reviewed snapshot with the current row; refresh and reopen if another operation changed stock. Products are disabled rather than deleted, retaining old order references.
- **Milk Orders:** cloud orders and item snapshots. Confirming reserves stock and creates the order in one transaction, with stable request IDs and stock/price checks. Cancellation restores a known reservation once; delivery transitions the order without deducting stock a second time. A full order payment can be recorded by Cash, UPI or Bank transfer. Historical partial order payments and unknown legacy stock reservations require manual reconciliation; no historical stock movement is inferred.
- **Reports:** cloud order and product records plus subscription bills and actual farm expenses. Voiding mistaken expenses retains the original amount and excludes it from totals. Subscription and one-off order billing are separate; no automatic bank collection. Historical order payment dates may be incomplete.
- **Calendar:** cloud manual activity records, linked to existing order and subscription displays. Complete/reopen/cancel activity; cancelling retains its database record. No automatic external notifications.
- **WhatsApp:** cloud product menus, order summaries and farm tasks, with manual consent and Send. No API or provider subscription.
- **Backup:** version 3 JSON contains available core data and raw operations tables, alongside retained legacy browser data. Keep files private. Export is not an automatic database restore facility.

The original browser storage is not overwritten. If another device has local-only or differing operations, the app blocks those pages and directs the administrator to backup and comparison before reconciliation. The first exact legacy snapshot is fingerprinted per project and admin; cloud-only records do not block use.

## Verification
```sh
npm run build
node --test tests/business.test.js tests/bill-message.test.js tests/operations-audit.test.js tests/operations.test.js
```

SQL tests use a disposable PGlite database with the fixtures, never a production database. See `tests/operations-sql.test.mjs`. Browser smoke tests use the disposable mock Supabase fixture. No artificial business records are inserted into the live database for testing.

## Release
Use the existing feature branch and existing private Supabase configuration; do not commit any secrets or backups. Review the real UI and existing data before a public hosting pilot. See README_FREE_RELEASE.md for hosting instructions; its previous browser-only-module limitation is superseded by this integration for a reconciled device. Any remaining test records must be treated explicitly before real billing. No external hosting or paid service has been enabled.
