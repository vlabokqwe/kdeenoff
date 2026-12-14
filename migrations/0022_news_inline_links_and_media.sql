-- 0022_news_inline_links_and_media.sql: Inline highlighted links/actions, borderless page settings, and uploaded card media

CREATE TABLE IF NOT EXISTS channel_news_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('news_page_title', 'Channel', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('news_page_accent', 'news', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('news_page_subtitle', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('news_grid_cols', '3', CAST(strftime('%s', 'now') AS INTEGER) * 1000);

UPDATE channel_news
SET
  badge = '',
  cta_label = '',
  footnote = 'All active [wager races](/leaderboards/) run with live automatic standings and transparent prize splits. [Stream raffles](/raffles/) go live during Kick broadcasts — link your Kick account and save your partner username under [Account Settings](/account/) to enter in one click.',
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE footnote = 'All active wager races run with live automatic standings and transparent prize splits. Stream raffles go live during Kick broadcasts — link your Kick account and save your partner username under Account Settings to enter in one click.';

UPDATE channel_news
SET
  badge = '',
  cta_label = '',
  footnote = 'Everyone can read the shared [Followers Chat](action:chat) right in the sidebar, including messages bridged from our Discord #followers-chat channel. To send messages from the site, [sign in](action:login), play under code [KDEENOFF](action:copy:KDEENOFF) on a partner site, and save your partner username in [Account Settings](/account/).',
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE footnote = 'Everyone can read the shared Followers Chat right in the sidebar, including messages bridged from our Discord #followers-chat channel. To send messages from the site, sign in, play under code KDEENOFF on a partner site, and save your partner username in Account Settings.';

UPDATE channel_news
SET
  badge = '',
  cta_label = '',
  footnote = 'Sign up with referral code [KDEENOFF](action:copy:KDEENOFF) to qualify for [leaderboard payouts](/leaderboards/), daily race climbs, and [community giveaways](/raffles/). Check the [Bonuses page](/bonuses/) for active partner perks and claim links.',
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE footnote = 'Sign up with referral code KDEENOFF to qualify for leaderboard payouts, daily race climbs, and community giveaways. Check the Bonuses page for active partner perks and claim links.';
