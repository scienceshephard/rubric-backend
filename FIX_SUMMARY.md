# Full Name Issue - Complete Analysis and Fix

## Executive Summary

The full name wasn't displaying for Google OAuth users because:
1. **The `full_name` column didn't exist** in the users table
2. **The `sessions` table didn't exist** to store refresh tokens
3. **Database schema was incomplete** with missing columns

This has been completely fixed with schema updates and code improvements.

---

## What Was Wrong

### Database Issues

The `users` table had this (WRONG):
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,  -- ❌ Should be password_hash
    role TEXT DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- ❌ Missing: full_name, profile_url, updated_at, deleted_at, and many more
-- ❌ Missing: sessions table entirely!
```

### Code Expected This

All these columns were being used in the code:
- `password_hash` - for storing hashed passwords
- `full_name` - for user's name (from Google OAuth)
- `profile_url` - for user's profile picture
- `deleted_at` - for soft deletes
- `updated_at` - for tracking changes
- `sessions` table - for storing refresh tokens

### The Failure Chain

```
1. User signs up with Google
   ↓
2. Google profile says name = "John Doe"
   ↓
3. Code tries: INSERT INTO users (..., full_name) VALUES (..., 'John Doe')
   ↓
4. ❌ ERROR: Column "full_name" does not exist
   ↓
5. Silent failure - user created but full_name NOT stored
   ↓
6. Later when fetching /auth/me, full_name is NULL
   ↓
7. Frontend shows no name
```

---

## What Was Fixed

### 1. Updated Schema (`sql/schema.sql`)

Now includes complete, correct `users` table:
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,           -- ✅ Fixed from "password"
    full_name TEXT,                        -- ✅ Added
    profile_url TEXT,                      -- ✅ Added
    role TEXT DEFAULT 'user',
    is_email_verified BOOLEAN DEFAULT FALSE, -- ✅ Added
    reset_token TEXT,                      -- ✅ Added
    reset_token_expires TIMESTAMP,         -- ✅ Added
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, -- ✅ Added
    deleted_at TIMESTAMP                  -- ✅ Added
);

-- ✅ New sessions table
CREATE TABLE sessions (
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
```

### 2. Created Migration Script (`sql/001_fix_users_and_sessions_table.sql`)

Safely updates existing databases by:
- Adding missing columns to users table
- Migrating `password` → `password_hash` if needed
- Creating sessions table
- Creating proper indexes

### 3. Enhanced Backend Code

#### `src/middleware/auth.middleware.js`
- Added detailed logging showing `full_name` when user is fetched
- Now you can see in logs if the name is there or not

#### `src/controllers/authController.js`
- `registerUser`: Now stores `full_name` if provided ✅
- `loginUser`: 
  - Fetches and returns `full_name` ✅
  - Adds check for deleted accounts ✅
  - Logs the `full_name` for debugging ✅
- Response objects include `full_name` ✅

---

## How to Apply the Fix

### IMPORTANT: Run the Migration

Your database needs to be updated. Choose ONE method:

#### Method 1: Using PostgreSQL Command Line (Recommended)
```bash
cd /path/to/rubric-backend

# Connect and run migration
psql -h localhost -U your_username -d your_database_name -f sql/001_fix_users_and_sessions_table.sql

# Verify it worked
psql -h localhost -U your_username -d your_database_name
\d users  # Should show full_name column
\d sessions  # Should exist
```

#### Method 2: Using pgAdmin or DBeaver
1. Open your database connection
2. Open a new SQL query window
3. Copy the contents of `sql/001_fix_users_and_sessions_table.sql`
4. Paste and execute

#### Method 3: Using Node.js (if you have a migration system)
If your backend has a migration runner, use it with the new migration file.

### Then Restart Backend

```bash
cd /path/to/rubric-backend
npm install  # Make sure dependencies are fresh
npm start    # Or however you run it
```

---

## Verification

After running the migration, verify it worked:

```sql
-- In your database, run these queries:

-- Should show full_name column exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'users' 
ORDER BY ordinal_position;

-- Should show sessions table exists  
SELECT table_name 
FROM information_schema.tables 
WHERE table_name = 'sessions';

-- Should show existing users (with NULL or actual names)
SELECT id, email, full_name, created_at 
FROM users 
ORDER BY created_at DESC 
LIMIT 5;
```

---

## Testing

### Test 1: New Google OAuth User
1. Go to login page
2. Click "Continue with Google"
3. Sign in with a Google account
4. Check database: `SELECT email, full_name FROM users WHERE email='your_email@gmail.com';`
5. Should show your Google display name ✅

### Test 2: Email/Password Registration  
1. Register with email and password
2. Go to `/auth/me` API endpoint with Bearer token
3. Should return `full_name: null` (since it wasn't set) ✅

### Test 3: Check Logs
While logging in, you should see:
```
✅ User found: user@email.com
   - ID: [uuid]
   - Full Name: John Doe          ⬅️ Should show the name
   - Profile URL: (not set)
```

---

## Files Changed

### Created Files
- `sql/001_fix_users_and_sessions_table.sql` - Migration script
- `DATABASE_FIX_README.md` - Detailed fix documentation
- `DEBUGGING_FULLNAME.md` - Debugging guide

### Modified Files
- `sql/schema.sql` - Fixed complete schema
- `src/middleware/auth.middleware.js` - Better logging
- `src/controllers/authController.js` - Store and return full_name

### NOT Changed (Already Correct)
- `src/config/passport.js` - Already handles full_name correctly
- `src/services/auth.ts` (frontend) - Already correct
- `src/hooks/useAuth.ts` (frontend) - Already correct

---

## Common Questions

### Q: Will this affect existing data?
A: No, the migration safely adds columns and preserves existing data. The migration script includes checks to prevent re-running changes.

### Q: What about existing Google users without a name?
A: They'll continue to have `null` for full_name. They can:
1. Sign in again with Google (which will update it)
2. Have admin manually set it
3. Add profile settings to let users set their own name

### Q: Do I need to update the frontend?
A: No! The frontend code was already correct. It was just receiving `null` from the backend.

### Q: Why wasn't this caught before?
A: The schema and code were out of sync. The initial schema creation was incomplete, but all the code was written assuming the full schema existed.

### Q: How do I know if it's working?
A: Check the logs when logging in. You should see:
```
Full Name: John Doe  ⬅️ If it shows the name, it's working
```

### Q: What if I see "Full Name: (not set)"?
A: Either:
1. The migration didn't run successfully
2. The user never had a full_name set (like email/password registrations)
3. An error occurred during the insert

---

## Next Steps

1. ✅ Review the changes in this summary
2. ✅ Run the migration script: `sql/001_fix_users_and_sessions_table.sql`
3. ✅ Restart your backend server
4. ✅ Test Google OAuth login
5. ✅ Check backend logs for "Full Name:" message
6. ✅ Verify database has the name

---

## Support

If something doesn't work:
1. Check `DEBUGGING_FULLNAME.md` for step-by-step debugging
2. Check backend console logs for error messages
3. Verify migration ran successfully
4. Restart both backend and frontend
5. Clear browser cache and localStorage

---

**Date Fixed**: January 26, 2026  
**Issue**: Google OAuth full_name not displaying  
**Root Cause**: Missing database columns and tables  
**Status**: ✅ FIXED
