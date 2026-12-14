-- 0028_blog_header_title.sql: Simplify default Channel blog heading to Blog

UPDATE site_settings
SET value = '',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE key = 'blog_page_accent'
  AND LOWER(TRIM(value)) = 'blog'
  AND EXISTS (
    SELECT 1 FROM site_settings s2
    WHERE s2.key = 'blog_page_title'
      AND LOWER(TRIM(s2.value)) IN ('channel', 'blog')
  );

UPDATE site_settings
SET value = 'Blog',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE key = 'blog_page_title'
  AND LOWER(TRIM(value)) = 'channel';

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('blog_page_title', 'Blog', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('blog_page_accent', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
