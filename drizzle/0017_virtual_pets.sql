-- Personal casual game. No shared couple ownership, wallet, global XP or adult data.
CREATE TABLE cd_virtual_pets (
 user_id TEXT PRIMARY KEY REFERENCES cd_profiles(user_id) ON DELETE CASCADE,
 state TEXT NOT NULL CHECK(json_valid(state)),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 last_event TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE TABLE cd_pet_commands (
 user_id TEXT NOT NULL REFERENCES cd_virtual_pets(user_id) ON DELETE CASCADE,
 event_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 response TEXT NOT NULL CHECK(json_valid(response)),
 created_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,event_id)
);
