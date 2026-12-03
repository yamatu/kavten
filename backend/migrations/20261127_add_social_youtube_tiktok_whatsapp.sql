-- Add YouTube / TikTok / WhatsApp profiles to both social settings tables.
--
-- Column names are pinned in the Go models (gorm:"column:...") so AutoMigrate
-- will not invent you_tube_url / tik_tok_url. This script makes the change
-- explicit for installs that run with DB_AUTO_MIGRATE=false.
--
-- NOTE: GORM's initialism splitter turned LinkedInURL into "linked_in_url" on
-- these tables, so the AFTER clauses reference that existing column name.

ALTER TABLE social_media_settings
  ADD COLUMN youtube_url  VARCHAR(500) NOT NULL DEFAULT '' AFTER linked_in_url,
  ADD COLUMN tiktok_url   VARCHAR(500) NOT NULL DEFAULT '' AFTER youtube_url,
  ADD COLUMN whatsapp_url VARCHAR(500) NOT NULL DEFAULT '' AFTER tiktok_url;

ALTER TABLE social_link_settings
  ADD COLUMN youtube_url  VARCHAR(500) NOT NULL DEFAULT '' AFTER linked_in_url,
  ADD COLUMN tiktok_url   VARCHAR(500) NOT NULL DEFAULT '' AFTER youtube_url,
  ADD COLUMN whatsapp_url VARCHAR(500) NOT NULL DEFAULT '' AFTER tiktok_url;
