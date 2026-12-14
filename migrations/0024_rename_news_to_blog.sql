-- 0024_rename_news_to_blog.sql: Rename Channel News tables, settings, asset paths, and role permissions to Blog

DROP INDEX IF EXISTS idx_channel_news_visible;

ALTER TABLE channel_news RENAME TO channel_blog;
ALTER TABLE channel_news_media RENAME TO channel_blog_media;

CREATE INDEX IF NOT EXISTS idx_channel_blog_visible
  ON channel_blog(hidden, pinned DESC, sort_order ASC, published_at DESC);

INSERT INTO site_settings (key, value, updated_at)
SELECT
  'blog_page_title',
  value,
  updated_at
FROM site_settings
WHERE key = 'news_page_title'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT
  'blog_page_accent',
  CASE
    WHEN value = 'news' THEN 'blog'
    WHEN value = 'News' THEN 'Blog'
    WHEN value = 'NEWS' THEN 'BLOG'
    ELSE value
  END,
  updated_at
FROM site_settings
WHERE key = 'news_page_accent'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT
  'blog_page_subtitle',
  value,
  updated_at
FROM site_settings
WHERE key = 'news_page_subtitle'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT INTO site_settings (key, value, updated_at)
SELECT
  'blog_grid_cols',
  value,
  updated_at
FROM site_settings
WHERE key = 'news_grid_cols'
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('blog_page_title', 'Channel', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('blog_page_accent', 'blog', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('blog_page_subtitle', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('blog_grid_cols', '3', CAST(strftime('%s', 'now') AS INTEGER) * 1000);

DELETE FROM site_settings
WHERE key IN ('news_page_title', 'news_page_accent', 'news_page_subtitle', 'news_grid_cols');

UPDATE channel_blog
SET badge = 'Blog'
WHERE badge = 'News';

UPDATE channel_blog
SET media_poster = '/api/blog/media/' || SUBSTR(media_poster, 17)
WHERE media_poster LIKE '/api/news/media/%';

UPDATE channel_blog
SET media_poster = '/img/deco/blog/' || SUBSTR(media_poster, 16)
WHERE media_poster LIKE '/img/deco/news/%';

UPDATE channel_blog
SET cta_url = '/blog/'
WHERE cta_url IN ('/news', '/news/');

UPDATE channel_blog
SET footnote = REPLACE(REPLACE(footnote, '](/news/)', '](/blog/)'), '](/news)', '](/blog/)')
WHERE footnote LIKE '%](/news%';

UPDATE site_roles
SET permissions_json = REPLACE(permissions_json, '"news"', '"blog"')
WHERE permissions_json LIKE '%"news"%';

UPDATE site_roles
SET name = 'Blog Editor'
WHERE name = 'News Editor';

UPDATE site_roles
SET badge = 'BLOG'
WHERE badge = 'NEWS';

UPDATE site_roles
SET description = REPLACE(REPLACE(description, 'Channel News', 'Channel Blog'), 'channel news', 'channel blog')
WHERE description LIKE '%Channel News%' OR description LIKE '%channel news%';
