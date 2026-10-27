-- New room engine. Legacy tables and private content are preserved.
CREATE TABLE cd_pg_rooms(id text PRIMARY KEY,host text NOT NULL,couple_id text NOT NULL,game text NOT NULL,mode text NOT NULL,intensity text NOT NULL,state text NOT NULL DEFAULT 'waiting',seq integer NOT NULL DEFAULT 0,request_key text NOT NULL,created_at integer NOT NULL,expires_at integer NOT NULL,UNIQUE(host,request_key));
CREATE TABLE cd_pg_members(room_id text NOT NULL,user_id text NOT NULL,couple_id text,seat integer NOT NULL,accepted integer NOT NULL DEFAULT 0,live integer NOT NULL DEFAULT 0,PRIMARY KEY(room_id,user_id),UNIQUE(room_id,seat));
CREATE INDEX cd_pg_member_lookup ON cd_pg_members(user_id,room_id);
CREATE INDEX cd_pg_room_status ON cd_pg_rooms(state,expires_at);
CREATE TABLE cd_pg_events(room_id text NOT NULL,event_id text NOT NULL,seq integer NOT NULL,type text NOT NULL,actor text NOT NULL,created_at integer NOT NULL,PRIMARY KEY(room_id,event_id),UNIQUE(room_id,seq));
CREATE TABLE cd_pg_rounds(room_id text NOT NULL,round integer NOT NULL,outcome text NOT NULL,completed_at integer NOT NULL,PRIMARY KEY(room_id,round));
CREATE TABLE cd_pg_live(room_id text NOT NULL,post_id text PRIMARY KEY,revoked_at integer NOT NULL DEFAULT 0);
CREATE TRIGGER cd_pg_unlink AFTER DELETE ON cd_members BEGIN
 UPDATE cd_pg_rooms SET state='cancelled' WHERE id IN(SELECT room_id FROM cd_pg_members WHERE couple_id=OLD.couple_id) AND state NOT IN('completed','cancelled','expired');
 UPDATE cd_pg_live SET revoked_at=CAST(strftime('%s','now') AS integer)*1000 WHERE room_id IN(SELECT room_id FROM cd_pg_members WHERE couple_id=OLD.couple_id) AND revoked_at=0;
END;
CREATE TRIGGER cd_pg_block AFTER INSERT ON cd_blocks BEGIN
 UPDATE cd_pg_rooms SET state='cancelled' WHERE id IN(SELECT m.room_id FROM cd_pg_members m JOIN cd_pg_members n ON n.room_id=m.room_id WHERE m.user_id=NEW.user_id AND n.user_id=NEW.target) AND state NOT IN('completed','cancelled','expired');
 UPDATE cd_pg_live SET revoked_at=CAST(strftime('%s','now') AS integer)*1000 WHERE room_id IN(SELECT m.room_id FROM cd_pg_members m JOIN cd_pg_members n ON n.room_id=m.room_id WHERE m.user_id=NEW.user_id AND n.user_id=NEW.target) AND revoked_at=0;
END;
CREATE TRIGGER cd_pg_friend_removed AFTER DELETE ON cd_friends BEGIN
 UPDATE cd_pg_rooms SET state='cancelled' WHERE id IN(SELECT m.room_id FROM cd_pg_members m JOIN cd_pg_members n ON n.room_id=m.room_id WHERE m.user_id=OLD.low AND n.user_id=OLD.high AND m.couple_id IS NOT n.couple_id) AND state NOT IN('completed','cancelled','expired');
 UPDATE cd_pg_live SET revoked_at=CAST(strftime('%s','now') AS integer)*1000 WHERE room_id IN(SELECT m.room_id FROM cd_pg_members m JOIN cd_pg_members n ON n.room_id=m.room_id WHERE m.user_id=OLD.low AND n.user_id=OLD.high AND m.couple_id IS NOT n.couple_id) AND revoked_at=0;
END;
CREATE TRIGGER cd_pg_couple_friend_removed AFTER DELETE ON cd_couple_friends BEGIN
 UPDATE cd_pg_rooms SET state='cancelled' WHERE mode='couples' AND couple_id IN(OLD.pair_a,OLD.pair_b) AND id IN(SELECT room_id FROM cd_pg_members WHERE user_id IN(SELECT value FROM json_each(OLD.members))) AND state NOT IN('completed','cancelled','expired');
 UPDATE cd_pg_live SET revoked_at=CAST(strftime('%s','now') AS integer)*1000 WHERE room_id IN(SELECT id FROM cd_pg_rooms WHERE state='cancelled') AND revoked_at=0;
END;
