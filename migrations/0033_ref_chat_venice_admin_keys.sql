-- 0033_ref_chat_venice_admin_keys.sql: Venice.ai Admin API key auto-provisioning, rotation policy, and managed key metadata

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('ref_chat_ai_venice_admin_key', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_auto_provision', '1', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_rotate_days', '30', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_revoke_old_on_rotate', '1', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_key_limit_usd', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_key_limit_diem', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_managed_key_id', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_managed_key_last6', '', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_managed_key_created_at', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_managed_key_expires_at', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('ref_chat_ai_last_provision_at', '0', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
