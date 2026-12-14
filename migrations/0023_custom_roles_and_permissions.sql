-- 0023_custom_roles_and_permissions.sql: Custom staff roles with granular admin function permissions.

CREATE TABLE IF NOT EXISTS site_roles (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  permissions_json TEXT NOT NULL DEFAULT '[]',
  is_system INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_roles_sort
  ON site_roles(sort_order ASC, created_at ASC);

INSERT OR IGNORE INTO site_roles (
  slug, name, description, badge, color, permissions_json, is_system, sort_order, created_at, updated_at
) VALUES (
  'streamer',
  'Streamer',
  'Create, edit, spin, eliminate, and reroll raffles via the Raffle Overlay without full Admin access.',
  'STREAMER',
  '#53FC18',
  '["raffles"]',
  1,
  10,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
);
