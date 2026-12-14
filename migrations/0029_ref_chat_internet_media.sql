-- 0028_ref_chat_internet_media.sql: Dynamic internet reactions and removal of local promo GIF messages

ALTER TABLE ref_chat_reactions ADD COLUMN reaction_label TEXT NOT NULL DEFAULT '';
ALTER TABLE ref_chat_reactions ADD COLUMN reaction_url TEXT NOT NULL DEFAULT '';

DELETE FROM ref_chat_messages WHERE media_url LIKE '/img/chat/gifs/%';
DELETE FROM ref_chat_reactions WHERE reaction_url = '';
