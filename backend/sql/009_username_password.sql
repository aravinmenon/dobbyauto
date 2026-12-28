-- Username & password authentication support

ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(60);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
  ON users (LOWER(username))
  WHERE username IS NOT NULL;
