-- 0025_rename_followers_chat_to_gamble_chat.sql: Rename Followers Chat to Gamble Chat and remove Discord bridge columns/settings

DROP INDEX IF EXISTS idx_followers_chat_created;

ALTER TABLE followers_chat_messages RENAME TO gamble_chat_messages;
ALTER TABLE followers_chat_personas RENAME TO gamble_chat_personas;

ALTER TABLE gamble_chat_messages DROP COLUMN source;
ALTER TABLE gamble_chat_messages DROP COLUMN discord_tag;

ALTER TABLE gamble_chat_personas DROP COLUMN source;
ALTER TABLE gamble_chat_personas DROP COLUMN discord_tag;

CREATE INDEX IF NOT EXISTS idx_gamble_chat_created
  ON gamble_chat_messages(created_at DESC, id DESC);

INSERT INTO site_settings (key, value, updated_at)
SELECT 'gamble_chat_min_wagered_cents', value, updated_at
FROM site_settings
WHERE key = 'followers_chat_min_wagered_cents'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT 'gamble_chat_locked', value, updated_at
FROM site_settings
WHERE key = 'followers_chat_locked'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT 'gamble_chat_auto_sim_enabled', value, updated_at
FROM site_settings
WHERE key = 'followers_chat_auto_sim_enabled'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT 'gamble_chat_auto_sim_interval_sec', value, updated_at
FROM site_settings
WHERE key = 'followers_chat_auto_sim_interval_sec'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('gamble_chat_min_wagered_cents', '1', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('gamble_chat_locked', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('gamble_chat_auto_sim_enabled', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('gamble_chat_auto_sim_interval_sec', '90', CAST(strftime('%s', 'now') AS INTEGER) * 1000);

DELETE FROM site_settings
WHERE key IN (
  'followers_chat_min_wagered_cents',
  'followers_chat_discord_label',
  'followers_chat_discord_url',
  'followers_chat_locked',
  'followers_chat_auto_sim_enabled',
  'followers_chat_auto_sim_interval_sec'
);

UPDATE gamble_chat_personas SET color = '#38BDF8' WHERE UPPER(color) = '#5865F2';
UPDATE gamble_chat_messages SET author_color = '#38BDF8' WHERE UPPER(author_color) = '#5865F2';

UPDATE gamble_chat_messages
SET content = REPLACE(content, 'Yo followers!', 'Yo gamblers!')
WHERE is_simulated = 1 AND content LIKE '%Yo followers!%';

UPDATE gamble_chat_messages
SET content = 'Code KDEENOFF gang checking in — let''s hit a max win tonight!'
WHERE is_simulated = 1 AND content LIKE '%checking in from Discord%';

UPDATE channel_blog
SET
  title = 'Gamble Chat Is Live',
  footnote = 'Everyone can read [Gamble Chat](action:chat) right in the sidebar alongside the stream feed. To post in Gamble Chat, [sign in](action:login), wager under code [KDEENOFF](action:copy:KDEENOFF) on a partner site, and save your partner username in [Account Settings](/account/).',
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE title = 'Followers Chat & Discord Bridge Live';

UPDATE channel_blog
SET
  title = REPLACE(title, 'Followers Chat', 'Gamble Chat'),
  footnote = REPLACE(footnote, 'Followers Chat', 'Gamble Chat')
WHERE title LIKE '%Followers Chat%' OR footnote LIKE '%Followers Chat%';

UPDATE site_roles
SET name = 'Gamble Chat Manager'
WHERE name IN ('Chat & Bridge Manager', 'Followers Chat Manager');

UPDATE site_roles
SET description = REPLACE(REPLACE(REPLACE(description, 'Followers Chat', 'Gamble Chat'), 'followers chat', 'gamble chat'), 'compose bridge messages', 'compose persona messages')
WHERE description LIKE '%Followers Chat%'
   OR description LIKE '%followers chat%'
   OR description LIKE '%compose bridge messages%';
