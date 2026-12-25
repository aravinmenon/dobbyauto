-- Social authentication (Google & Facebook) support on users table

ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(20) NOT NULL DEFAULT 'phone';
ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_user_id VARCHAR(150);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_social_provider
  ON users (auth_provider, provider_user_id)
  WHERE provider_user_id IS NOT NULL;
