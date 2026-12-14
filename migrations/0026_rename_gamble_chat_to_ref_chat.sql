-- 0026_rename_gamble_chat_to_ref_chat.sql: Rename Gamble Chat tables, settings, blog card, and role descriptions to Ref Chat

DROP INDEX IF EXISTS idx_gamble_chat_created;

ALTER TABLE gamble_chat_messages RENAME TO ref_chat_messages;
ALTER TABLE gamble_chat_personas RENAME TO ref_chat_personas;

CREATE INDEX IF NOT EXISTS idx_ref_chat_created
  ON ref_chat_messages(created_at DESC, id DESC);

INSERT INTO site_settings (key, value, updated_at)
SELECT 'ref_chat_min_wagered_cents', value, updated_at
FROM site_settings
WHERE key = 'gamble_chat_min_wagered_cents'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT 'ref_chat_locked', value, updated_at
FROM site_settings
WHERE key = 'gamble_chat_locked'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT 'ref_chat_auto_sim_enabled', value, updated_at
FROM site_settings
WHERE key = 'gamble_chat_auto_sim_enabled'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT 'ref_chat_auto_sim_interval_sec', value, updated_at
FROM site_settings
WHERE key = 'gamble_chat_auto_sim_interval_sec'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('ref_chat_min_wagered_cents', '1', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_locked', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_auto_sim_enabled', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_auto_sim_interval_sec', '90', CAST(strftime('%s', 'now') AS INTEGER) * 1000);

DELETE FROM site_settings
WHERE key IN (
  'gamble_chat_min_wagered_cents',
  'gamble_chat_locked',
  'gamble_chat_auto_sim_enabled',
  'gamble_chat_auto_sim_interval_sec'
);

UPDATE channel_blog
SET
  title = REPLACE(title, 'Gamble Chat', 'Ref Chat'),
  footnote = REPLACE(footnote, 'Gamble Chat', 'Ref Chat'),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE title LIKE '%Gamble Chat%' OR footnote LIKE '%Gamble Chat%';

UPDATE site_roles
SET name = 'Ref Chat Manager'
WHERE name = 'Gamble Chat Manager';

UPDATE site_roles
SET description = REPLACE(REPLACE(description, 'Gamble Chat', 'Ref Chat'), 'gamble chat', 'ref chat')
WHERE description LIKE '%Gamble Chat%' OR description LIKE '%gamble chat%';
