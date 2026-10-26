-- Favorites belong to each side of an accepted friendship and disappear with it.
ALTER TABLE cd_friends ADD COLUMN favorite_low integer NOT NULL DEFAULT 0 CHECK(favorite_low IN (0,1));
ALTER TABLE cd_friends ADD COLUMN favorite_high integer NOT NULL DEFAULT 0 CHECK(favorite_high IN (0,1));
