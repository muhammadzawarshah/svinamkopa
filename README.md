# AA Wedding

Complete wedding project source snapshot.

- `web/`: Next.js wedding website and Wedding Studio frontend.
- `api/`: NestJS API, database entities, SQL, and backend services.
- `weddingapp/`: Flutter application, platform projects, and companion full-stack source. See `weddingapp/README.md`.
- `deploy/`: Dockerfiles and Docker Compose configuration.

## Local development

Use the Node.js versions supported by the package manifests. Install dependencies with `npm ci` separately in `api/` and `web/`. Copy each directory's `.env.example` to `.env` and set your own values. Start PostgreSQL and configure `DATABASE_URL`, then run `npm run dev` in each directory.

For the Flutter application, follow `weddingapp/README.md`.

Real environment files, login credentials, uploaded guest media, dependencies, generated builds, and historical deployment archives are excluded. Configure credentials and persistent storage separately for deployment.
