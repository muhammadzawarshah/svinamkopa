# Native mobile workspaces

The Flutter app uses the existing platform API and server authorization. No browser dashboard is embedded.

- Platform staff: separate Sales, Marketing, Finance, Accounts, Support, Developer and Superadmin workspaces.
- Organizer owner: weddings, planning, team chat/tasks, calendar, budget/payment ledger, meetings, enquiries, team assignments, branding, appearance, credit packages and notifications.
- Organizer member: assigned weddings, planning/calendar, messages/tasks, assigned enquiries and notifications. No organizer budgets, meetings or credit purchasing.
- Wedding owner/client: existing package/storage/wedding features plus planning, responses and guest management.

Staff password login accepts the API session immediately. Couple and organizer login retain the email-code flow. The navigation allow-list is in `lib/config/workspace_access.dart`; APIs enforce access independently. Unknown roles have no workspace access.

Payments use integer minor units. Budget edits carry the server version. Payment and meeting retries retain their reference unless the input changes. Credits are only changed by the server and confirmed payment providers. Private document downloads use the authenticated API before opening the native share sheet.

Validation: `flutter test --no-pub` (116 tests), changed-source analysis, Android release build and an actual local Sales login in the emulator. All seven staff logins/data endpoints and owner/client/organizer/member read permissions were checked against the local backend. iOS compilation and device testing require macOS/Xcode and were not performed on Windows.

Use `tool/run_android_preview.ps1` for the emulator preview. Its renderer workaround only applies to explicit emulator builds. File/share plugin buildscript toolchains are aligned with the app's existing AGP/Kotlin versions in `android/settings.gradle.kts`.
