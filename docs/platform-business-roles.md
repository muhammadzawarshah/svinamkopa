# Platform staff access

Each business role has an independent account and dashboard: `platform_sales` -> `/sales`, `platform_marketing` -> `/marketing`, `platform_finance` -> `/finance`, and `platform_accounts` -> `/accounts`. Super Admin keeps all existing dashboards.

Business report APIs recheck the database role and allow only the matching report. Accounts staff can list, export, grant packages, suspend/reactivate and remove customer workspaces. They cannot access other administration endpoints, payment exports, organiser credit controls, sign-in activity or Super Admin settings. Existing confirmation dialogs remain in place.

As requested, password-only login currently applies to Super Admin, Support, Developer and the four business roles. Password verification, inactive-account checks, session revocation and role guards remain enforced. Direct couple owners, wedding clients, organiser owners and organiser members still require their emailed OTP. Signup and password reset still use OTP for everyone.

Provision business accounts with explicit `PLATFORM_{SALES,MARKETING,FINANCE,ACCOUNTS}_{EMAIL,PASSWORD}` environment variables. Passwords must have at least 12 characters. Startup creates missing accounts only; existing passwords and roles are not replaced. Support and Developer use their existing explicit provisioning variables. Credentials must stay outside Git.

Validation: build the API, then run `node --test api/test/platform-business-roles.test.cjs api/test/developer-dashboard.test.cjs`. These tests cover the password/OTP policy, the cross-role access matrix, revoked/inactive accounts, restricted exports and non-destructive provisioning.
