# Organiser management workspace

Implemented in the existing application. This work is local and has not been deployed to the VPS.

## Entry points

- `/organizer`: daily overview across accessible weddings, including overdue planning items, upcoming deadlines, existing team-chat tasks and the wedding list.
- `/organizer/tasks`: central task list; owners can select the target wedding when adding work. Staff can manage planning work from their assigned wedding when granted full access.
- `/organizer/calendar`: shared monthly agenda of wedding dates, appointments, tasks, vendor balances, invoice deadlines and enquiry follow-ups.
- `/organizer/pipeline`: owner-only enquiry board, from new/contacted through consultation, proposal, booked or lost.
- `/organizer/weddings/<id>/planning`: one wedding's operational planning workspace.
- `/dashboard/planning`: the couple's shared planning workspace, tasks, decisions, files and document acceptance.

Wedding details include a separate planning-progress summary. Website setup is explicitly labelled as website setup and does not imply that the actual wedding has been planned.

## Wedding modules

- Tasks: responsible person, priority, category, timezone-aware deadline and completion status. The reusable twelve-step checklist derives dates from the wedding date and is safe to apply repeatedly. Existing tasks are preserved. Applying the template does not reschedule existing items after a wedding-date change; review their dates explicitly.
- Budget: estimate, agreed/actual cost, amount paid, outstanding amounts and category totals. Amounts are stored as integer minor units; the interface accepts normal decimal amounts. EUR, USD, GBP and PKR totals are kept separate. Budget rows can reference a vendor belonging to the same wedding.
- Vendors: service category, contact, booking status, quote, deposit, balance, due date and arrival time. Vendor amounts and budget amounts are separately recorded; linking a vendor does not silently overwrite either record. Referenced vendors cannot be deleted until their links are removed.
- Guests: names, households, contact details, RSVP, named plus-one, meal, dietary needs, invited events and table assignment. The seating view groups non-declined guests by table and counts named plus-ones. CSV import accepts up to 500 guests, quoted fields and embedded newlines; validation happens before any row is inserted. CSV export escapes spreadsheet formula prefixes.
- Timeline: internal start/end times, responsibilities, vendor and location. Separate from the public website itinerary.
- Appointments: meetings, calls, venue visits and their responsible person and location.
- Documents: planning-service proposals, contracts and invoices. Text can be reviewed and printed/saved as PDF. Couple acceptance records the document version, account, typed name, timestamp, comment and content hash. Audit events retain full content snapshots. Revising a document creates a new version requiring new acceptance. These are recorded acknowledgements; no external signature provider is connected.
- Invoices: planning fees are independent from website-package charges and partner credits. Recording payment requires a date, method and transaction reference. This records money received elsewhere; it does not charge a card, issue a provider refund or create a recurring debit.
- Decisions: the couple can approve or request changes to a shared, assigned item, with a recorded comment.
- Files: private PDFs, JPEGs and PNGs, up to 10 MB. Content signatures are checked; downloads require an authenticated account with current wedding access. The storage key is never returned in the API. Deleting a file removes access while retaining its private bytes for audit/recovery.

## Permissions and integrity

Organisation owners manage their business weddings and enquiries. Staff must have an explicit wedding membership: belonging to the organisation alone grants no wedding access. Full-access assigned staff can manage operational records; restricted staff are read-only in the planning workspace. Commercial documents and the enquiry pipeline remain owner-only.

Linked couples can read explicitly shared items. An assigned item is visible only to its assignee on the couple side. Clients can complete shared tasks and respond to shared decisions and sent proposals/contracts, but cannot create, delete or rewrite organiser records. Additional client members do not gain package-purchase rights.

Every update/delete requires the current version. Concurrent stale edits fail with a conflict. Client responses cannot be replayed or applied to an older content version. Planning records use soft deletion and a separate audit log. Wedding data remains accessible independently from the organiser's credit balance and the public website's subscription expiry.

Assignments/sharing and client responses generate in-app notifications. A persistent periodic sweep adds due-within-24-hours and overdue notifications with deduplication keys. These planning reminders are in-app; no email, SMS or external calendar integration was added.

## API and storage

Authenticated routes are under `/api/platform/planning`:

- `GET /?tenantId=<uuid>`: scoped records, people, wedding names, current-version responses and existing team-chat tasks. Omitting the wedding ID lists accessible work across weddings. Responses are capped at 2,000 records and explicitly report truncation; use a wedding-specific view for large accounts.
- `POST /` and `PATCH /<record-id>`: validated record creation/update.
- `DELETE /<record-id>?version=<n>`: optimistic soft deletion.
- `POST /<record-id>/respond`: couple response to the current content version.
- `POST /weddings/<id>/checklist`: apply the dated checklist once per template task.
- `POST /guests/import`: validated, atomic CSV import.
- `POST /files/upload` and `GET /files/<id>/download`: authenticated private file lifecycle.

Production bootstrap adds the planning-record, response and audit tables. The reminder worker starts only after bootstrap schema setup. The deployment compose file mounts `studio_private:/app/private`; include that volume alongside the database and existing uploads in backups. Runtime `private/` directories are ignored by Git.

No public guest self-service RSVP endpoint, visual floor-plan designer, external CRM, certified signature service, external calendar sync or automatic collection of organiser planning fees is included. The implemented guest workflow lets organisers manage/import responses and seating. These integrations would be additional scope rather than implied by the new interface.

## Validation

- `npm --prefix api run build`
- `npm --prefix web run build`
- `TEST_DATABASE_URL=<isolated-local-postgres-url> npm --prefix api run test:planning`
- `TEST_DATABASE_URL=<isolated-local-postgres-url> npm --prefix api run test:partner-credits`
- `TEST_DATABASE_URL=<isolated-local-postgres-url> npm --prefix api run test:team-roles`

Planning tests cover tenant/staff/client isolation, stale edits, budgets and references, RSVPs, timelines, templates, enquiries, versioned acceptance, invoice payment recording, private files, reminder deduplication, existing team-chat tasks, schema reapplication and atomic CSV import. Tests use unique schemas and clean them up. No live payment-provider transactions are used.

The tests' UUID defaults are isolated per schema so parallel suites do not depend on or drop a shared extension. Team-role regression coverage includes the app's existing custom job labels and verifies that those labels never change actual privileges.
