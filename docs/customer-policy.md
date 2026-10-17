# Customer policy

Both the web frontend and Flutter app use the shared root `api/` backend. Point their API base URLs at that deployed service. The companion source snapshot in `weddingapp/apps/` is not the backend for these changes.

## Trial and events

New trials last exactly 48 hours from creation. Previously granted subscription expiries stay unchanged. Events have no count limit; storage is shared by the events within one wedding workspace.

## Storage configuration

Storage amounts have not been decided. All new package and trial allowances default to null (unset), so quota enforcement starts only after an administrator configures them. No numeric allowance has been invented.

Web: Super admin > Packages & rates. Mobile: Super admin dashboard > Package storage. Enter GB for each package; the Complete package also controls the free trial allowance. One GB is 1,000,000,000 bytes. Blank means unset; zero blocks additional nonempty uploads. Changes apply to existing customers as well. Existing data is never deleted when an allowance is reduced.

Usage counts original uploaded assets. Automatically generated delivery variants do not consume an additional customer allowance. Existing referenced files are counted on first access. In-progress chunked uploads reserve capacity for 24 hours; concurrent uploads cannot overspend the allowance. Removing a content record does not reclaim storage while its underlying file remains retained.

## Date changes and alerts

Wedding date changes update the same wedding and configuration records transactionally. Existing events, photos, videos, guest records and subscription expiry remain unchanged. Event dates are not automatically moved. Changing an already-set date creates a persisted platform administrator alert with its old and new values. Initial date assignment and saving the same date do not create alerts.

Alerts appear in the web and mobile super admin dashboards, refresh every 30 seconds and can be marked read. These are in-app alerts; no email provider is required.

## Customer downloads

Customers with full access can download a ZIP from their wedding dashboard on web or mobile. Organisers can open the same controls for their weddings. The archive includes wedding records, AI notes and available media, with original media retained for new uploads. Legacy originals that were already removed cannot be recovered; unavailable referenced files are listed in the archive manifest. Authentication secrets and server tracking fields are excluded.

Downloads remain available after trial/subscription expiry. The download link expires after five minutes and checks current account status and wedding access. Mobile opens the download through the device browser. Downloading never removes online records.

## Rollout and verification

Deploy the root API before the updated web/mobile clients. API startup adds the storage fields, ledger and date-alert tables idempotently. Back up the database and retain the existing persistent uploads volume as usual. Publishing the mobile source requires a new app build/release.

From `api/`, run `npm ci` and `npm run test:customer-policy`. The integration tests require a local PostgreSQL database configured by `TEST_DATABASE_URL` (or the local `.env` DATABASE_URL); remote database hosts are rejected. Tests create and remove only a uniquely named test schema and temporary upload directory.

Web validation: `npm run build -- --webpack` from `web/`. Mobile validation: `flutter test --no-pub test/studio_packages_test.dart test/studio_home_widgets_test.dart test/studio_auth_screen_test.dart` from `weddingapp/`.
