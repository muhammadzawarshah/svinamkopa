# Aija & Abhi Wedding Platform

One repository containing:

- Flutter mobile application
- Next.js website and admin dashboard
- NestJS REST API
- PostgreSQL database configuration

The project is close to final. Start with [DEVELOPER_SETUP.md](DEVELOPER_SETUP.md) before making changes.

## Main folders

| Path | Purpose |
| --- | --- |
| `lib/` | Flutter application source |
| `assets/` | Flutter images and media |
| `apps/web/` | Next.js website and admin dashboard |
| `apps/api/` | NestJS backend API |
| `streaming/` | Streaming-related project files |
| `docker-compose.yml` | Local PostgreSQL database |

## Mobile team messages

Organizer owners and team members can open **Dashboard ? Team messages** to chat privately. Contacts show each member's job role and unread count. Conversations support saved history, replies, earlier messages, read receipts, and duplicate-safe send retries. Refresh pauses when the app is in the background or the screen is covered.

Open a conversation and tap the **Tasks** checklist button. Organizers can assign separate tasks to each accepted team member. Only the assigned member can mark their task complete; completion is permanent. Tasks remain saved and cannot be edited or deleted through the app or API. The website shows the same task list under the conversation's **Tasks** tab.

Use the same backend as the website. The [shared API](../api) includes the `/platform/team-chat` routes; configure the mobile `API_BASE_URL` (or in-app Server settings) to reach that API. Messages sent from the app and website then belong to the same conversations.

Chat checks:

```powershell
flutter test test/team_chat_api_test.dart test/team_messages_screen_test.dart test/team_tasks_test.dart
```

## Quick verification

```powershell
npm install
flutter pub get
npm run build
flutter analyze
flutter test
```

Do not commit `.env` files, signing keys, database dumps, uploaded guest media, or generated build folders.
