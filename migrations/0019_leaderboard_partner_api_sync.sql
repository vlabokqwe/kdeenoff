-- 0019_leaderboard_partner_api_sync.sql: Partner API sync configuration and state for leaderboards

ALTER TABLE leaderboards ADD COLUMN api_provider TEXT NOT NULL DEFAULT '';
ALTER TABLE leaderboards ADD COLUMN api_sync_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE leaderboards ADD COLUMN api_public_key TEXT NOT NULL DEFAULT '';
ALTER TABLE leaderboards ADD COLUMN api_private_key TEXT NOT NULL DEFAULT '';
ALTER TABLE leaderboards ADD COLUMN api_race_slug TEXT NOT NULL DEFAULT '';
ALTER TABLE leaderboards ADD COLUMN api_resolved_race_slug TEXT NOT NULL DEFAULT '';
ALTER TABLE leaderboards ADD COLUMN api_sync_prizes INTEGER NOT NULL DEFAULT 1;
ALTER TABLE leaderboards ADD COLUMN api_sync_dates INTEGER NOT NULL DEFAULT 1;
ALTER TABLE leaderboards ADD COLUMN api_last_sync_at INTEGER;
ALTER TABLE leaderboards ADD COLUMN api_last_sync_error TEXT;
ALTER TABLE leaderboards ADD COLUMN api_cache_until INTEGER;
