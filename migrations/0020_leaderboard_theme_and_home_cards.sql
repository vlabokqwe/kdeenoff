-- 0020_leaderboard_theme_and_home_cards.sql: Per-leaderboard visual theme selection
ALTER TABLE leaderboards ADD COLUMN board_theme TEXT NOT NULL DEFAULT 'zeus';
