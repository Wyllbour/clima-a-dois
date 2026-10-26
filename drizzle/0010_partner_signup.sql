CREATE TABLE cd_partner_signups (
  user_id text PRIMARY KEY NOT NULL,
  email_hash text NOT NULL,
  invite_hash text NOT NULL,
  couple_id text NOT NULL,
  created_at integer NOT NULL
);
CREATE INDEX cd_partner_signups_invite ON cd_partner_signups(invite_hash);
