-- 0021_news_and_followers_chat.sql: Channel News cards & Followers/Discord bridge chat

ALTER TABLE site_people ADD COLUMN chat_allowed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE site_people ADD COLUMN chat_muted INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS channel_news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  badge TEXT NOT NULL DEFAULT 'News',
  card_theme TEXT NOT NULL DEFAULT 'indigo',
  media_poster TEXT NOT NULL DEFAULT '/img/deco/raffle-burst.webp',
  media_video TEXT NOT NULL DEFAULT '/img/deco/raffle-burst.mp4',
  footnote TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT '',
  cta_url TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_channel_news_visible
  ON channel_news(hidden, pinned DESC, sort_order ASC, published_at DESC);

CREATE TABLE IF NOT EXISTS followers_chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'site',
  person_id TEXT,
  is_simulated INTEGER NOT NULL DEFAULT 0,
  author_name TEXT NOT NULL,
  author_avatar TEXT NOT NULL DEFAULT '',
  author_color TEXT NOT NULL DEFAULT '',
  author_badge TEXT NOT NULL DEFAULT '',
  discord_tag TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_followers_chat_created
  ON followers_chat_messages(id DESC);

CREATE TABLE IF NOT EXISTS followers_chat_personas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'discord',
  name TEXT NOT NULL,
  avatar_url TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT '',
  discord_tag TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('followers_chat_min_wagered_cents', '1', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('followers_chat_discord_label', '#followers-chat', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('followers_chat_discord_url', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('followers_chat_locked', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('followers_chat_auto_sim_enabled', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('followers_chat_auto_sim_interval_sec', '90', CAST(strftime('%s', 'now') AS INTEGER) * 1000);

INSERT INTO channel_news (
  title, badge, card_theme, media_poster, media_video, footnote, cta_label, cta_url,
  pinned, hidden, sort_order, published_at, created_at, updated_at
)
SELECT
  'Weekly Race & Raffle Schedule',
  'Schedule',
  'sky',
  '/img/deco/dash-live.webp',
  '/img/deco/dash-live.mp4',
  'All active wager races run with live automatic standings and transparent prize splits. Stream raffles go live during Kick broadcasts — link your Kick account and save your partner username under Account Settings to enter in one click.',
  'View Leaderboards',
  '/leaderboards/',
  1,
  0,
  0,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3600000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3600000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3600000
WHERE NOT EXISTS (SELECT 1 FROM channel_news);

INSERT INTO channel_news (
  title, badge, card_theme, media_poster, media_video, footnote, cta_label, cta_url,
  pinned, hidden, sort_order, published_at, created_at, updated_at
)
SELECT
  'Followers Chat & Discord Bridge Live',
  'Community',
  'indigo',
  '/img/deco/raffle-burst.webp',
  '/img/deco/raffle-burst.mp4',
  'Everyone can read the shared Followers Chat right in the sidebar, including messages bridged from our Discord #followers-chat channel. To send messages from the site, sign in, play under code KDEENOFF on a partner site, and save your partner username in Account Settings.',
  'Account Settings',
  '/account/',
  0,
  0,
  1,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 7200000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 7200000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 7200000
WHERE (SELECT COUNT(*) FROM channel_news) = 1;

INSERT INTO channel_news (
  title, badge, card_theme, media_poster, media_video, footnote, cta_label, cta_url,
  pinned, hidden, sort_order, published_at, created_at, updated_at
)
SELECT
  'Partner Bonuses & Stream Code Drops',
  'Bonuses',
  'coral',
  '/img/deco/bonus-burst.webp',
  '/img/deco/bonus-burst.mp4',
  'Sign up with referral code KDEENOFF to qualify for leaderboard payouts, daily race climbs, and community giveaways. Check the Bonuses page for active partner perks and claim links.',
  'Claim Bonuses',
  '/bonuses/',
  0,
  0,
  2,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 10800000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 10800000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 10800000
WHERE (SELECT COUNT(*) FROM channel_news) = 2;

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'discord', 'slot_wizard', '', '#5865F2', 'VIP', 'slot_wizard#0420', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE NOT EXISTS (SELECT 1 FROM followers_chat_personas);

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'discord', 'neon_ace', '', '#38BDF8', '', 'neon_ace', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE (SELECT COUNT(*) FROM followers_chat_personas) = 1;

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'discord', 'vault_raider', '', '#F472B6', 'MOD', 'vault_raider', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE (SELECT COUNT(*) FROM followers_chat_personas) = 2;

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'discord', 'moon_spinner', '', '#A78BFA', '', 'moon_spinner', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE (SELECT COUNT(*) FROM followers_chat_personas) = 3;

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'site', 'lucky_seven', '', '#22C55E', 'VIP', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE (SELECT COUNT(*) FROM followers_chat_personas) = 4;

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'site', 'highroller_x', '', '#F59E0B', '', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE (SELECT COUNT(*) FROM followers_chat_personas) = 5;

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'site', 'crimson_dice', '', '#EF4444', '', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE (SELECT COUNT(*) FROM followers_chat_personas) = 6;

INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
SELECT 'site', 'turbo_bet', '', '#14B8A6', '', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE (SELECT COUNT(*) FROM followers_chat_personas) = 7;

INSERT INTO followers_chat_messages (
  source, person_id, is_simulated, author_name, author_avatar, author_color, author_badge, discord_tag, content, pinned, created_at
)
SELECT
  'discord', NULL, 1, 'slot_wizard', '', '#5865F2', 'VIP', 'slot_wizard#0420',
  'Yo followers! Just locked in my wager for this week''s race. Who else is grinding tonight?',
  0,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 900000
WHERE NOT EXISTS (SELECT 1 FROM followers_chat_messages);

INSERT INTO followers_chat_messages (
  source, person_id, is_simulated, author_name, author_avatar, author_color, author_badge, discord_tag, content, pinned, created_at
)
SELECT
  'site', NULL, 1, 'lucky_seven', '', '#22C55E', 'VIP', '',
  'Watching from the site! Top 5 on the board is already moving fast today.',
  0,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 740000
WHERE (SELECT COUNT(*) FROM followers_chat_messages) = 1;

INSERT INTO followers_chat_messages (
  source, person_id, is_simulated, author_name, author_avatar, author_color, author_badge, discord_tag, content, pinned, created_at
)
SELECT
  'discord', NULL, 1, 'vault_raider', '', '#F472B6', 'MOD', 'vault_raider',
  'Reminder: make sure your partner username is saved in Account Settings so your leaderboard wager unlocks site chat & raffles.',
  1,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 580000
WHERE (SELECT COUNT(*) FROM followers_chat_messages) = 2;

INSERT INTO followers_chat_messages (
  source, person_id, is_simulated, author_name, author_avatar, author_color, author_badge, discord_tag, content, pinned, created_at
)
SELECT
  'site', NULL, 1, 'highroller_x', '', '#F59E0B', '', '',
  'Just saved mine and it unlocked right away. Let''s hit a bonus hunt on stream!',
  0,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 410000
WHERE (SELECT COUNT(*) FROM followers_chat_messages) = 3;

INSERT INTO followers_chat_messages (
  source, person_id, is_simulated, author_name, author_avatar, author_color, author_badge, discord_tag, content, pinned, created_at
)
SELECT
  'discord', NULL, 1, 'neon_ace', '', '#38BDF8', '', 'neon_ace',
  'Drop your raffle tickets before the next spin — good luck everyone!',
  0,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 220000
WHERE (SELECT COUNT(*) FROM followers_chat_messages) = 4;

INSERT INTO followers_chat_messages (
  source, person_id, is_simulated, author_name, author_avatar, author_color, author_badge, discord_tag, content, pinned, created_at
)
SELECT
  'site', NULL, 1, 'crimson_dice', '', '#EF4444', '', '',
  'GL all, see you at the top of the board!',
  0,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 90000
WHERE (SELECT COUNT(*) FROM followers_chat_messages) = 5;
