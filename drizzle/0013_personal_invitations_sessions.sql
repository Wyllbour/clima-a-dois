CREATE TABLE cd_personal_invites (
 id text PRIMARY KEY, inviter text NOT NULL, code text NOT NULL UNIQUE,
 created_at integer NOT NULL, expires_at integer NOT NULL, revoked_at integer
);
CREATE UNIQUE INDEX cd_personal_invites_active ON cd_personal_invites(inviter) WHERE revoked_at IS NULL;
INSERT INTO cd_personal_invites SELECT 'legacy:'||user_id,user_id,code,created_at,CAST(strftime('%s','now') AS integer)*1000+15552000000,NULL FROM cd_social;
ALTER TABLE cd_referral_pending ADD COLUMN invitation_id text;
UPDATE cd_referral_pending SET invitation_id='legacy:'||inviter,couple_id=NULL;
ALTER TABLE cd_referrals ADD COLUMN invitation_id text;
ALTER TABLE cd_referrals ADD COLUMN relationship_status text NOT NULL DEFAULT 'legacy';
ALTER TABLE cd_referrals ADD COLUMN awarded_xp integer NOT NULL DEFAULT 10;
ALTER TABLE cd_referrals ADD COLUMN inviter_couple_at_redemption text;
DROP TRIGGER cd_end_social_permissions;
CREATE TRIGGER cd_end_social_permissions BEFORE DELETE ON cd_members BEGIN
 DELETE FROM cd_referral_pending WHERE couple_id=OLD.couple_id;
 DELETE FROM cd_friends WHERE status='pending' AND (couple_id=OLD.couple_id OR target_couple_id=OLD.couple_id);
END;
CREATE TABLE cd_app_sessions (
 id text PRIMARY KEY, user_id text NOT NULL, provider_id text NOT NULL,
 created_at integer NOT NULL, last_seen integer NOT NULL,
 expires_at integer NOT NULL, absolute_expires_at integer NOT NULL,
 revoked_at integer, device_label text NOT NULL
);
CREATE INDEX cd_app_sessions_user ON cd_app_sessions(user_id,provider_id);
