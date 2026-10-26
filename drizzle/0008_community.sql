CREATE TABLE cd_play_sessions(id text PRIMARY KEY, host text NOT NULL, couple_id text NOT NULL, game text NOT NULL, mode text NOT NULL, intensity text NOT NULL, reveal integer NOT NULL DEFAULT 0, state text NOT NULL, version integer NOT NULL DEFAULT 0, round integer NOT NULL DEFAULT 0, turn integer NOT NULL DEFAULT 0, content text NOT NULL DEFAULT '{}', started_at integer, updated_at integer NOT NULL, expires_at integer NOT NULL);
CREATE TABLE cd_play_people(session_id text NOT NULL, user_id text NOT NULL, couple_id text, accepted integer NOT NULL DEFAULT 0, last_seen integer NOT NULL DEFAULT 0, PRIMARY KEY(session_id,user_id));
CREATE TABLE cd_play_events(session_id text NOT NULL, event_id text NOT NULL, version integer NOT NULL, created_at integer NOT NULL, PRIMARY KEY(session_id,event_id), UNIQUE(session_id,version));
CREATE TABLE cd_play_answers(session_id text NOT NULL, round integer NOT NULL, user_id text NOT NULL, answer text NOT NULL, PRIMARY KEY(session_id,round,user_id));
CREATE TRIGGER cd_play_version_guard BEFORE INSERT ON cd_play_events WHEN NEW.version != (SELECT version+1 FROM cd_play_sessions WHERE id=NEW.session_id) BEGIN
 SELECT RAISE(ABORT,'Room version changed');
END;
CREATE TABLE cd_play_favorites(user_id text NOT NULL, game text NOT NULL, PRIMARY KEY(user_id,game));
CREATE TABLE cd_stories(id text PRIMARY KEY, author text NOT NULL, couple_id text, partner text, approved integer NOT NULL DEFAULT 0, image text NOT NULL, created_at integer NOT NULL, expires_at integer NOT NULL);
CREATE TABLE cd_story_views(story_id text NOT NULL, user_id text NOT NULL, consumed_at integer NOT NULL, PRIMARY KEY(story_id,user_id));
CREATE TABLE cd_suggestions(id text PRIMARY KEY, kind text NOT NULL, title text NOT NULL, description text NOT NULL, category text NOT NULL, mode text NOT NULL, intensity text NOT NULL, xp integer NOT NULL, state text NOT NULL DEFAULT 'pending', created_at integer NOT NULL, published_id text);
CREATE TRIGGER cd_moderation_publish_guard BEFORE INSERT ON cd_experiences WHEN NEW.id LIKE 'suggestion:%' AND NOT EXISTS(SELECT 1 FROM cd_suggestions WHERE id=substr(NEW.id,12) AND state='pending' AND kind='challenge') BEGIN
 SELECT RAISE(ABORT,'Suggestion no longer pending');
END;
CREATE TABLE cd_catalog_seen(user_id text PRIMARY KEY, seen_at integer NOT NULL);
CREATE TABLE cd_catalog_updates(experience_id text PRIMARY KEY, created_at integer NOT NULL, mode text NOT NULL, individual integer NOT NULL, couple integer NOT NULL);
INSERT INTO cd_catalog_updates SELECT id,0,'partner',40,20 FROM cd_experiences WHERE couple_id IS NULL;
CREATE TABLE cd_share_proposals(activity_id text PRIMARY KEY, proposer text NOT NULL, couple_id text NOT NULL, text text NOT NULL, revision text NOT NULL, published integer NOT NULL DEFAULT 0);
CREATE TABLE cd_share_approvals(activity_id text NOT NULL, user_id text NOT NULL, revision text NOT NULL, PRIMARY KEY(activity_id,user_id));
CREATE TABLE cd_private_chats(id text PRIMARY KEY, kind text NOT NULL, members text NOT NULL, created_at integer NOT NULL);
CREATE UNIQUE INDEX cd_private_chat_members ON cd_private_chats(kind,members);
CREATE TABLE cd_private_messages(id text NOT NULL, chat_id text NOT NULL, author text NOT NULL, body text NOT NULL, created_at integer NOT NULL, PRIMARY KEY(chat_id,id));
CREATE INDEX cd_private_messages_time ON cd_private_messages(chat_id,created_at);
INSERT INTO cd_game_config(kind,individual,couple) VALUES('multiplayer',20,20);
CREATE TRIGGER cd_cancel_play_on_unlink BEFORE DELETE ON cd_members BEGIN
 UPDATE cd_play_sessions SET state='cancelled',version=version+1 WHERE id IN (SELECT session_id FROM cd_play_people WHERE couple_id=OLD.couple_id) AND state NOT IN ('completed','cancelled','expired');
 DELETE FROM cd_stories WHERE couple_id=OLD.couple_id;
 DELETE FROM cd_share_proposals WHERE couple_id=OLD.couple_id AND published=0;
END;
