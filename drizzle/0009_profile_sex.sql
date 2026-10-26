-- Optional self-only profile attribute. Public social projections omit this column.
ALTER TABLE cd_social ADD COLUMN sex text NOT NULL DEFAULT 'undisclosed'
  CHECK (sex IN ('male', 'female', 'undisclosed'));
