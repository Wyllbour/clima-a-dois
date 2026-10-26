CREATE TABLE cd_partner_admissions (
 user_id text PRIMARY KEY NOT NULL,
 email_hash text NOT NULL,
 invite_hash text NOT NULL,
 created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX partner_admission_email ON cd_partner_admissions(email_hash);
--> statement-breakpoint
CREATE UNIQUE INDEX partner_admission_invite ON cd_partner_admissions(invite_hash);
