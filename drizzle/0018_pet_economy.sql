-- Additive upgrade: keep existing pet JSON, names, species and progress untouched.
ALTER TABLE cd_virtual_pets ADD COLUMN last_hash TEXT;
CREATE TABLE cd_pet_wallet_ledger (
 user_id TEXT NOT NULL REFERENCES cd_virtual_pets(user_id) ON DELETE CASCADE,
 event_id TEXT NOT NULL,
 reason TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount<>0),
 balance_after INTEGER NOT NULL CHECK(balance_after>=0),
 created_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,event_id,reason)
);
CREATE INDEX cd_pet_wallet_history ON cd_pet_wallet_ledger(user_id,created_at DESC);
-- Deterministic welcome grant for existing pets; their JSON remains untouched.
INSERT INTO cd_pet_wallet_ledger(user_id,event_id,reason,amount,balance_after,created_at)
 SELECT user_id,'upgrade-v2','welcome',50,50,CAST(strftime('%s','now') AS INTEGER)*1000
 FROM cd_virtual_pets;
