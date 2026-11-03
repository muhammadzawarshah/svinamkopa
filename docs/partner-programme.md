# Wedding Planner Partner Programme — Model A

Implemented locally; this change has not been deployed to the VPS.

## Rules implemented

- Each new active organiser business receives five credits, recorded in an organisation-level ledger during signup. Existing active businesses receive a one-time five-credit allocation on first use. Existing weddings are grandfathered and are not charged retrospectively.
- Creating a wedding deducts one credit. Organisation locking and a single transaction cover the balance check, wedding, configuration, trial, site logins, and deduction. Any failure rolls everything back.
- Zero or negative balances prevent new weddings. Listing, editing and opening existing wedding records are not gated by this balance.
- A settled, positive-value couple purchase earns one credit. The authenticated checkout buyer must match an active client account linked to that wedding. Organiser purchases, pending payments and complimentary grants do not earn credits.
- Reward once per wedding and once per client account across the programme. Renewals, upgrades and repeated provider callbacks do not earn additional rewards. Referral attribution follows the wedding's owning organisation, without an additional time limit.
- Full refunds reverse the original reward once. If that credit was already used, the balance can become negative; existing weddings and their data remain.
- The first couple handover starts a fresh two-day trial. Repeat invitations/handover do not extend it, and an existing paid or complimentary package is not replaced. Creating the trial creates no payment or automatic charge.
- Invited client owners can choose and purchase their wedding package. They do not acquire organiser invitation, staff or member-management permissions. Additional client members cannot buy packages.

The current app treats an active organiser account as eligible for the programme. There is no separate manual partner-approval workflow in this change.

## Interfaces

`GET /api/platform/org/partner` returns the authenticated organiser's balance, initial allocation, referral count, used credits, creation eligibility and latest 100 ledger movements. The organiser dashboard displays this information and disables creation at zero credits. The server enforces the same rule independently.

Existing authenticated package quote, checkout, capture and confirmation endpoints accept a wedding ID from a linked client owner. Client owners can read their own receipts without seeing organiser commissions or other payers’ receipts. Management of members and cancellation of organiser-managed packages remain with the organiser.

The authenticated checkout email is saved separately from the provider billing email so using a different billing email does not lose a referral. Stripe checkout confirmation stores its payment-intent reference. Verified `charge.refunded` events for a fully refunded charge record the refund and reverse its reward. Subscribe the existing Stripe webhook to that event before relying on automatic refund handling. Historical payments without this reference require manual recording.

For PayPal or historical provider payments, a superadmin can record a **full refund already completed in the provider dashboard** using:

`POST /api/billing/payments/<payment-id>/record-refund`

This endpoint does not send money or issue a refund. It marks the payment refunded, expires that payment's package, and reverses the associated referral credit. Partial refunds do not reverse a referral reward. PayPal refund webhooks are not implemented.

## Credit purchases and Super Admin controls

Organisers can buy additional credits at `/organizer/credits`. The existing Stripe checkout adds the purchased credit quantity only after verified payment. Default prices are EUR 5 (Early Birds), EUR 15 (Studio), and EUR 30 (Agency). Super Admin can edit them under Sales > Packages & rates > Organiser packages; reseeding preserves those edits. Stripe keys must be configured before purchases become available. Pending payments and cancelled checkouts add no credits. Duplicate confirmations add credits once; full credit-package refunds reverse that purchase allocation once.

Super Admin: Customers > Organisers > row actions > Manage credits. Add or remove a whole number of credits with a required reason. The balance preview and recent history are shown in the dialog. Removals cannot take the balance below zero. Adjustments work for suspended organisers without restoring wedding access.

`GET /api/platform/admin/organizations/<id>/credits` reads the balance and history. `POST /api/platform/admin/organizations/<id>/credits/adjust` accepts a signed `amount`, `expectedBalance`, UUID `requestId`, and `note`. The controller rechecks the current Super Admin role. Each adjustment stores the actor ID and reason as a new ledger entry; existing purchases and wedding deductions are preserved. A stale balance returns a conflict; retrying the same request does not apply it twice.

## Validation

API build: `npm --prefix api run build`

Production web build: `npm --prefix web run build`

Integration tests (isolated local PostgreSQL database only):

`TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55439/postgres npm --prefix api run test:partner-credits`

Tests create a unique schema and remove it afterwards. They cover concurrent grants and spending, failed provisioning rollback, repeated and qualifying payments, cross-organisation referral deduplication, refunds, handover trials, access control and real wedding provisioning.
