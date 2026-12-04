-- Trustees' private birthday list.
--
-- lib/trustee-store.ts runs these same statements on first use, so nothing has
-- to be run by hand. Kept here as the record of the schema. Idempotent.
--
-- Only server routes that check a trustee or admin session read these tables:
--   /api/trustees/*   list / add / CSV import / edit / delete, set password (admin)
--   POST /api/birthdays  brothers send in their own birthday (source = brother)

CREATE TABLE IF NOT EXISTS trustee_birthdays (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  full_name   text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 200),
  line_info   text CHECK (line_info IS NULL OR char_length(line_info) <= 100),
  birth_month smallint NOT NULL CHECK (birth_month BETWEEN 1 AND 12),
  birth_day   smallint NOT NULL CHECK (birth_day BETWEEN 1 AND 31),
  birth_year  smallint CHECK (birth_year IS NULL OR birth_year BETWEEN 1900 AND 2100),
  email       text CHECK (email IS NULL OR char_length(email) <= 320),
  notes       text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  source      text NOT NULL DEFAULT 'trustee' CHECK (source IN ('trustee', 'brother')),
  reviewed    boolean NOT NULL DEFAULT true   -- unused; every entry goes straight onto the list
);

-- password_hash: PBKDF2-SHA256 hash of the trustees' shared password, set by
-- the site administrator from /trustees. The password itself is never stored.
CREATE TABLE IF NOT EXISTS trustee_settings (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
