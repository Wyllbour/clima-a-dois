-- Keep the relationship that authorized an invitation/request, never a future partner.
ALTER TABLE cd_referral_pending ADD COLUMN couple_id text;
ALTER TABLE cd_friends ADD COLUMN couple_id text;
ALTER TABLE cd_friends ADD COLUMN target_couple_id text;
CREATE TRIGGER cd_end_social_permissions BEFORE DELETE ON cd_members BEGIN
  DELETE FROM cd_referral_pending WHERE couple_id=OLD.couple_id;
  DELETE FROM cd_friends WHERE status='pending' AND (couple_id=OLD.couple_id OR target_couple_id=OLD.couple_id);
  UPDATE cd_social SET code='CLIMA-' || upper(hex(randomblob(4))) WHERE user_id IN (SELECT user_id FROM cd_members WHERE couple_id=OLD.couple_id);
END;
