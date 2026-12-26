import { getSql } from "./index";

let schemaInitialized = false;

/**
 * Ensures all LifeHub application tables exist in Postgres.
 * Better Auth tables are managed via `npx auth@latest migrate`, while LifeHub
 * domain tables are idempotently initialized on first request.
 */
export async function ensureLifehubSchema() {
  if (schemaInitialized) return;
  const sql = getSql();

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      due TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      done BOOLEAN NOT NULL DEFAULT FALSE,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS tasks_user_idx ON lifehub_tasks (user_id)`;

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_shopping (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      item TEXT NOT NULL,
      price TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      bought BOOLEAN NOT NULL DEFAULT FALSE,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS shopping_user_idx ON lifehub_shopping (user_id)`;

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL DEFAULT '',
      end_time TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      google_event_id TEXT NOT NULL DEFAULT '',
      outlook_event_id TEXT NOT NULL DEFAULT '',
      apple_synced BOOLEAN NOT NULL DEFAULT FALSE,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS events_user_idx ON lifehub_events (user_id)`;

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS notes_user_idx ON lifehub_notes (user_id)`;

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_video_slots (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      slot_index INTEGER NOT NULL,
      category TEXT NOT NULL,
      label TEXT NOT NULL,
      url TEXT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS video_user_slot_idx ON lifehub_video_slots (user_id, slot_index)`;

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_widgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS widgets_user_idx ON lifehub_widgets (user_id)`;

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_connections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      account_email TEXT NOT NULL DEFAULT '',
      encrypted_payload TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      updated_at BIGINT NOT NULL
    )
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS conn_user_provider_idx ON lifehub_connections (user_id, provider)`;

  await sql`
    CREATE TABLE IF NOT EXISTS lifehub_oauth_states (
      state TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      expires_at BIGINT NOT NULL
    )
  `;

  schemaInitialized = true;
}
