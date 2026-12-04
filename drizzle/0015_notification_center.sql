CREATE INDEX cd_notifications_recipient_time ON cd_notifications(user_id,created_at DESC,id DESC);
CREATE INDEX cd_notifications_recipient_unread ON cd_notifications(user_id,read,created_at DESC,id DESC);
CREATE TRIGGER cd_feed_like_notification AFTER INSERT ON cd_likes BEGIN
 INSERT OR IGNORE INTO cd_notifications(id,user_id,actor,kind,message,created_at,context,entity_id)
 SELECT 'feed-like:'||NEW.post_id||':'||NEW.user_id,p.user_id,NEW.user_id,'feed-like','Alguém reagiu à sua publicação.',CAST(strftime('%s','now') AS integer)*1000,'post:'||p.id,p.id FROM cd_posts p WHERE p.id=NEW.post_id AND p.user_id<>NEW.user_id;
END;
CREATE TRIGGER cd_feed_comment_notification AFTER INSERT ON cd_comments BEGIN
 INSERT OR IGNORE INTO cd_notifications(id,user_id,actor,kind,message,created_at,context,entity_id)
 SELECT 'feed-comment:'||NEW.id,p.user_id,NEW.user_id,'feed-comment','Há um novo comentário na sua publicação.',NEW.created_at,'post:'||p.id,p.id FROM cd_posts p WHERE p.id=NEW.post_id AND p.user_id<>NEW.user_id;
END;
CREATE TRIGGER cd_post_published_notification AFTER INSERT ON cd_posts BEGIN
 INSERT OR IGNORE INTO cd_notifications(id,user_id,actor,kind,message,created_at,context,entity_id)
 VALUES('post-published:'||NEW.id,NEW.user_id,NEW.user_id,'post-published','Sua publicação está disponível.',NEW.created_at,'post:'||NEW.id,NEW.id);
END;
