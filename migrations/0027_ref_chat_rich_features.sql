-- 0027_ref_chat_rich_features.sql: Discord-style replies, media/GIFs/stickers, @mentions, reactions, and GIF/sticker catalog

ALTER TABLE ref_chat_messages ADD COLUMN reply_to_id INTEGER;
ALTER TABLE ref_chat_messages ADD COLUMN reply_author_name TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_messages ADD COLUMN reply_author_avatar TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_messages ADD COLUMN reply_author_color TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_messages ADD COLUMN reply_preview TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_messages ADD COLUMN media_url TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_messages ADD COLUMN media_kind TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_messages ADD COLUMN media_alt TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_messages ADD COLUMN mentions_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS ref_chat_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id TEXT,
  mime TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ref_chat_media_created
  ON ref_chat_media(created_at DESC);

CREATE TABLE IF NOT EXISTS ref_chat_reactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL,
  reaction_key TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  person_id TEXT,
  author_name TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE(message_id, reaction_key, actor_key)
);

CREATE INDEX IF NOT EXISTS idx_ref_chat_reactions_msg
  ON ref_chat_reactions(message_id, id ASC);

CREATE TABLE IF NOT EXISTS ref_chat_catalog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Community',
  url TEXT NOT NULL,
  preview_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ref_chat_catalog_kind
  ON ref_chat_catalog(kind, sort_order ASC, id DESC);

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('ref_chat_gif_provider', 'auto', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_gif_api_key', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
