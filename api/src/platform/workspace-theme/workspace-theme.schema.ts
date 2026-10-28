import { DataSource } from 'typeorm';
export async function ensureWorkspaceThemeSchema(db: DataSource) {
  await db.query(`CREATE TABLE IF NOT EXISTS platform_workspace_themes (
    "userId" uuid PRIMARY KEY, colors jsonb, design jsonb, "updatedAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('ALTER TABLE IF EXISTS platform_workspace_themes ALTER COLUMN colors DROP NOT NULL');
  await db.query('ALTER TABLE IF EXISTS platform_workspace_themes ADD COLUMN IF NOT EXISTS design jsonb');
}
