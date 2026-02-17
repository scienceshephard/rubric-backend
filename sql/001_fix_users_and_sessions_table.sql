-- Migration: Fix users table and create sessions table
-- This migration updates the users table to include missing columns
-- and creates the sessions table for managing user sessions

-- Step 1: Add missing columns to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_email_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expires TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;

-- Step 2: Migrate data from 'password' to 'password_hash' if needed
-- Only run this if password column exists and password_hash is empty
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='password') THEN
    UPDATE users SET password_hash = password WHERE password_hash IS NULL AND password IS NOT NULL;
    ALTER TABLE users DROP COLUMN password;
  END IF;
END $$;

-- Step 2.5: Set a placeholder password hash for OAuth users (who don't have passwords)
-- This is a bcrypt hash of a random string that cannot be used for login
UPDATE users 
SET password_hash = '$2b$10$OAUTH_USER_NO_PASSWORD_PLACEHOLDER_HASH_INVALID'
WHERE password_hash IS NULL;

-- Step 3: Ensure password_hash is NOT NULL
ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL;

-- Step 4: Create sessions table
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    device_info TEXT,
    ip_address TEXT,
    last_active_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT sessions_user_fk
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

-- Step 5: Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON users(deleted_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_refresh_token ON sessions(refresh_token);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

-- Step 6: Add role column if it doesn't exist with proper default
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user';

COMMIT;
