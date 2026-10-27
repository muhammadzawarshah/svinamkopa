import { DataSource } from 'typeorm';
export async function ensureWorkspaceThemeSchema(db: DataSource) {
  await db.query(`CREATE TABLE IF NOT EXISTS platform_workspace_themes (
    "userId" uuid PRIMARY KEY, colors jsonb NOT NULL, "updatedAt" timestamptz NOT NULL DEFAULT now()
  )`);
}
