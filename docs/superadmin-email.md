# Superadmin email workspace

Route: `/superadmin/email`. Only authenticated platform superadmins can access its API. Existing application invitation/security sending is unchanged.

## Server setup

1. Install API dependencies with `npm ci` and build the API and web app.
2. Set a dedicated `MAILBOX_ENCRYPTION_KEY` on the API server to a random 32-byte hex value (`openssl rand -hex 32`). Persist and back it up securely. Never reuse a public value or commit the key. Changing the key makes previously stored mailbox passwords unreadable; re-enter those passwords if the key is lost.
3. Restart/deploy the API. Bootstrap creates the mailbox and audit tables and once-only entries for abhi, aija, zee, support and info at `MAILBOX_DOMAIN` (default `svinamkopa.lv`). No provider accounts are created and no emails are sent during bootstrap. A disconnected seeded address is not recreated on restart.
4. In Superadmin → Email → Settings, enter the real provider hosts, login username and mailbox password, then save and test the saved connection. The default hosts are Mango placeholders; confirm your actual provider. Incoming uses IMAPS 993; outgoing uses implicit TLS 465 or required STARTTLS 587. Certificate validation stays enabled. Public IPv4-resolvable hosts are required.
5. Alternatively, existing passwords can be supplied with `MAILBOX_ABHI_PASS`, `MAILBOX_AIJA_PASS`, `MAILBOX_ZEE_PASS`, `MAILBOX_SUPPORT_PASS`, `MAILBOX_INFO_PASS`. Matching existing SMTP/SMTP_SECURITY/SMTP_INVITES credentials are also reused by email address. Stored credentials take precedence over environment credentials.
6. Confirm the provider's MX, SPF, DKIM and DMARC setup. Test receiving externally and replying manually from the panel. The connection test logs in to IMAP and verifies SMTP without sending a test email.

Production has a persistent encryption key. Support and Invites reuse the existing Mango Mail configuration; Abhi, Aija, Zee and Info still require their mailbox passwords. The panel opens a connected mailbox by default rather than an address awaiting setup.

## Adding accounts later

Create the address with your domain email provider, then choose **Connect mailbox** in Superadmin. Enter its details, save and test. The panel connects existing accounts; it does not provision paid mailboxes, aliases or provider accounts or reset provider passwords.

## Operations

- Provider folders, paginated message lists, unread/seen state, stars, server search, and manual refresh. The visible inbox also checks for incoming messages every 20 seconds and when the window regains focus; an open reader or unsaved composition is preserved. Folder unread counts are shown.
- Read text content without running email HTML or loading tracking images. Messages over 20 MB require provider webmail.
- Compose, reply with threading headers, and forward with original attachments. Original attachments can be excluded before sending. Forward sources are resolved only inside the selected authenticated mailbox and checked against the folder UID validity.
- One recipient each in To/CC/BCC. BCC stays in the SMTP envelope and out of delivered/stored Sent message headers.
- Send/download attachments. Sending permits five files, 5 MB each, 10 MB total. Files are streamed through API request memory, not published in public uploads.
- Save drafts to the provider Drafts folder. **Edit as new draft** creates a new composition; it leaves the original draft and its attachments intact. Original attachments are included when editing as a new draft; move the original draft to Trash when finished. The composer requires a recipient, subject and message for draft saving.
- Delete moves emails to the provider Trash folder, creating it if necessary. Permanent deletion requires an explicit second confirmation from Trash, and the API refuses permanent deletion outside Trash. Move messages between folders to restore or organize them. Disconnecting a mailbox removes its credentials from this dashboard without deleting provider messages or accounts.
- Mutating operations, message reads and downloads are audited in `platform_mailbox_audit` without passwords or message bodies. There is no audit-log UI. Only the open email panel polls; mail continues to arrive at the provider when the dashboard is closed.

Mail delivery cannot be exactly-once across SMTP and IMAP. If SMTP times out, check provider webmail before retrying. If sending succeeds but Sent-copy storage fails, the panel explicitly warns **not to resend**. Provider settings that automatically store Sent mail can result in a second copy; verify the provider's behavior during setup.

## Validation

`cd api && npm run test:mailboxes`

The API tests cover deleting to Trash, permanent-deletion restrictions, stale/missing messages, forwarding attachments and attachment limits, unread counts, credential encryption and identity binding, credential redaction, environment credential reuse, superadmin guard metadata, validation, host restrictions, stale message UID validity, BCC privacy, Sent-copy failure handling, draft saving without SMTP and disconnect behavior. They do not send external messages.

Frontend default-mailbox regression checks: `cd web && node --test test/mailbox-selection.test.cjs`.
