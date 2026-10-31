# Organiser management implementation checklist

Scope: complete the researched organiser management workflows in the existing app. Preserve the locally implemented partner-credit programme and existing wedding websites/memories.

- [x] Restrict staff to assigned weddings; enforce role and tenant boundaries.
- [x] Daily overview: upcoming work, overdue tasks, urgent weddings and next actions.
- [x] Central task list plus wedding checklists, assignees, priorities and deadlines.
- [x] Reusable wedding checklist template with dates relative to the wedding date.
- [x] Shared calendar for wedding dates, appointments, tasks and vendor payments.
- [x] Wedding budgets: estimate, actual, paid, outstanding, category and currency totals.
- [x] Vendors: contacts, quotes, status, deposits, balances and arrival times.
- [x] Guests: household, RSVP, plus-one, meals, dietary needs and table assignments.
- [x] Internal wedding-day timeline with responsibilities and vendor references.
- [x] Lead pipeline with contact details, follow-ups and booking stages.
- [x] Proposals, contracts and planning-fee invoices, separate from platform subscriptions.
- [x] Private wedding files with authenticated upload/download.
- [x] Couple planning portal: shared tasks, decisions, documents and recorded acceptance.
- [x] CSV exports and printable event plan.
- [x] Integrate planning navigation and separate planning progress from website setup.
- [x] Production schema/storage configuration and implementation notes.
- [x] Integration tests for permissions, validation, workflows and concurrency; API/web builds.

Commercial dependency: organiser credit-purchase pricing and recurring subscription prices/limits have not been supplied. These remain separate from the operational planning modules; no prices or automatic charges will be invented.

Validation: API and production web builds pass. The planning suite has 19 passing tests, partner credits 15, and team roles 4. Browser interaction has not been tested because this session has no browser-control tool.

Implementation details and integration limits: [organiser-management.md](organiser-management.md). Local implementation complete; VPS deployment has not been performed.
