CREATE TABLE cd_push_preferences(user_id text PRIMARY KEY, preferences text NOT NULL);
CREATE TABLE cd_push_subscriptions(id text PRIMARY KEY,user_id text NOT NULL,session_id text NOT NULL,endpoint_hash text NOT NULL UNIQUE,encrypted text NOT NULL,created_at integer NOT NULL,expires_at integer NOT NULL);
CREATE INDEX cd_push_subscriptions_user ON cd_push_subscriptions(user_id);
CREATE TABLE cd_push_presence(session_id text PRIMARY KEY,user_id text NOT NULL,context text NOT NULL,seen_at integer NOT NULL);
CREATE TABLE cd_push_mutes(user_id text NOT NULL,context text NOT NULL,PRIMARY KEY(user_id,context));
ALTER TABLE cd_notifications ADD COLUMN context text NOT NULL DEFAULT '';
ALTER TABLE cd_notifications ADD COLUMN entity_id text NOT NULL DEFAULT '';
CREATE TABLE cd_push_events(id text PRIMARY KEY,user_id text NOT NULL,created_at integer NOT NULL);
CREATE TABLE cd_push_deliveries(id text PRIMARY KEY,event_id text NOT NULL,subscription_id text NOT NULL,status text NOT NULL,attempts integer NOT NULL DEFAULT 0,next_at integer NOT NULL,UNIQUE(event_id,subscription_id));
CREATE INDEX cd_push_deliveries_pending ON cd_push_deliveries(status,next_at);
CREATE TRIGGER cd_notification_push AFTER INSERT ON cd_notifications WHEN NEW.user_id<>NEW.actor BEGIN
 INSERT OR IGNORE INTO cd_push_events VALUES(NEW.id,NEW.user_id,NEW.created_at);
END;
CREATE TRIGGER cd_message_push AFTER INSERT ON cd_messages BEGIN
 INSERT OR IGNORE INTO cd_notifications(id,user_id,actor,kind,message,created_at,context,entity_id)
 SELECT 'message:'||NEW.id||':'||m.user_id,m.user_id,NEW.author_id,'message','Você recebeu uma nova mensagem.',NEW.created_at,'couple:'||NEW.couple_id,NEW.id FROM cd_members m WHERE m.couple_id=NEW.couple_id AND m.user_id<>NEW.author_id;
END;
CREATE TRIGGER cd_private_message_push AFTER INSERT ON cd_private_messages BEGIN
 INSERT OR IGNORE INTO cd_notifications(id,user_id,actor,kind,message,created_at,context,entity_id)
 SELECT 'private-message:'||NEW.chat_id||':'||NEW.id||':'||j.value,j.value,NEW.author,'message','Você recebeu uma nova mensagem.',NEW.created_at,'private:'||NEW.chat_id,NEW.id FROM cd_private_chats c,json_each(c.members) j WHERE c.id=NEW.chat_id AND j.value<>NEW.author;
END;
CREATE TRIGGER cd_xp_push AFTER INSERT ON cd_xp WHEN NEW.amount>0 AND NEW.reason NOT IN('referral','invitation_verified') BEGIN
 INSERT OR IGNORE INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES('earned:'||NEW.id,NEW.user_id,'','xp','Seu XP foi atualizado.',NEW.created_at);
END;
CREATE TRIGGER cd_calendar_live_push AFTER INSERT ON cd_entries WHEN NEW.owner_key LIKE 'stickers:%' BEGIN
 INSERT OR IGNORE INTO cd_notifications(id,user_id,actor,kind,message,created_at)
 SELECT 'live:'||NEW.owner_key||':'||NEW.date,m.user_id,NEW.author_id,'live','Há uma atualização no calendário.',CAST(strftime('%s','now') AS integer)*1000 FROM cd_members m JOIN cd_members a ON a.couple_id=m.couple_id WHERE a.user_id=NEW.author_id AND m.user_id<>NEW.author_id AND NEW.owner_key='stickers:'||m.couple_id||':'||NEW.author_id;
END;
