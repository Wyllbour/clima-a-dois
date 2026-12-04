CREATE TABLE cd_truth_rounds(session_id text NOT NULL, round integer NOT NULL, payload text NOT NULL, updated_at integer NOT NULL, PRIMARY KEY(session_id,round));
CREATE TRIGGER cd_truth_delete_session AFTER DELETE ON cd_play_sessions BEGIN
 DELETE FROM cd_truth_rounds WHERE session_id=OLD.id;
END;
