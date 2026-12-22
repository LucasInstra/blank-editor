-- Backfill pre-migration GitHub accounts into auth_identities so signing in with
-- another provider later never orphans an existing GitHub user's pages.
INSERT OR IGNORE INTO auth_identities (provider, provider_id, user_id, email, created_at)
SELECT 'github', id, id, email, created_at
  FROM users
 WHERE id NOT LIKE 'google_%' AND id NOT LIKE 'email_%';

-- Case-insensitive email lookup indexes and expiry cleanup index.
CREATE INDEX IF NOT EXISTS users_email_lower ON users (lower(email));
CREATE INDEX IF NOT EXISTS auth_identities_email_lower ON auth_identities (lower(email));
CREATE INDEX IF NOT EXISTS email_login_codes_expires_at ON email_login_codes (expires_at);

-- Redundant with the UNIQUE (user_id, page_id) constraint on shares.
DROP INDEX IF EXISTS shares_user_page;

-- Lightweight per-IP rate limit buckets for unauthenticated email auth routes.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limits_reset_at ON rate_limits (reset_at);
