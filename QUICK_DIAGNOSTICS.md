# Quick Diagnostics - Add This to Your App

## Browser Console Diagnostic Script

Copy and paste this into your browser console to diagnose the issue:

```javascript
// ========================================
// 1. CHECK LOCAL STORAGE
// ========================================
console.log('=== LOCAL STORAGE ===');
console.log('accessToken:', localStorage.getItem('accessToken') ? 'EXISTS ✅' : 'MISSING ❌');
console.log('refreshToken:', localStorage.getItem('refreshToken') ? 'EXISTS ✅' : 'MISSING ❌');

// ========================================
// 2. FETCH CURRENT USER FROM /auth/me
// ========================================
console.log('\n=== FETCHING /auth/me ===');
const token = localStorage.getItem('accessToken');
if (!token) {
  console.error('❌ No token found! Cannot fetch /auth/me');
} else {
  fetch('http://localhost:5000/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` }
  })
  .then(r => {
    console.log('Response status:', r.status);
    return r.json();
  })
  .then(data => {
    console.log('✅ Response:', data);
    if (data.user) {
      console.log('   User ID:', data.user.id);
      console.log('   Email:', data.user.email);
      console.log('   Full Name:', data.user.full_name || '(NOT SET)');
      console.log('   Profile URL:', data.user.profile_url || '(NOT SET)');
    }
  })
  .catch(e => console.error('❌ Error:', e.message));
}

// ========================================
// 3. DECODE JWT TOKEN
// ========================================
console.log('\n=== JWT TOKEN INFO ===');
if (token) {
  try {
    const parts = token.split('.');
    const payload = JSON.parse(atob(parts[1]));
    console.log('Token Payload:', payload);
    console.log('User ID in token:', payload.userId);
    console.log('Issued at:', new Date(payload.iat * 1000).toISOString());
    console.log('Expires at:', new Date(payload.exp * 1000).toISOString());
    console.log('Time remaining:', Math.round((payload.exp - Date.now() / 1000) / 60), 'minutes');
  } catch (e) {
    console.error('Error decoding token:', e);
  }
}

// ========================================
// 4. CHECK CURRENT REACT STATE (if using React DevTools)
// ========================================
console.log('\n=== REACT STATE CHECK ===');
console.log('Check React DevTools → Components tab → App → useAuth hook');
console.log('Look for the "user" state variable in the hook');
```

## Backend Diagnostic Endpoints (Optional)

### Create a test endpoint in your backend temporarily:

Add to `src/routers/authRoutes.js`:

```javascript
// Diagnostic endpoint - REMOVE IN PRODUCTION
authRouter.get('/debug/me', protect, (req, res) => {
  console.log('\n🔍 DEBUG /auth/me called');
  console.log('   Token valid: YES ✅');
  console.log('   User object:', req.user);
  console.log('   User keys:', Object.keys(req.user));
  console.log('   Full Name value:', req.user.full_name);
  console.log('   Full Name type:', typeof req.user.full_name);
  console.log('   Full Name is null?:', req.user.full_name === null);
  console.log('   Full Name is undefined?:', req.user.full_name === undefined);
  
  res.json({ 
    user: req.user,
    debug: {
      hasFullName: !!req.user.full_name,
      fullNameValue: req.user.full_name,
      allKeys: Object.keys(req.user)
    }
  });
});
```

Then in your browser console:
```javascript
fetch('http://localhost:5000/api/auth/debug/me', {
  headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` }
})
.then(r => r.json())
.then(data => {
  console.log('Debug response:', data);
  console.log('Full name is set?:', data.debug.hasFullName);
  console.log('Full name value:', data.debug.fullNameValue);
})
```

## Database Diagnostic Queries

### Run these in your PostgreSQL client:

```sql
-- 1. Check if full_name column exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'users' 
ORDER BY ordinal_position;

-- 2. Check a specific user's data
SELECT id, email, full_name, created_at 
FROM users 
ORDER BY created_at DESC 
LIMIT 5;

-- 3. If you know the email, check that user
SELECT * FROM users WHERE email = 'user@gmail.com';

-- 4. Check if sessions table exists
SELECT table_name FROM information_schema.tables WHERE table_name = 'sessions';

-- 5. Check sessions for a user
SELECT * FROM sessions ORDER BY created_at DESC LIMIT 5;
```

## Step-by-Step Debugging Process

### Step 1: Verify Migration Ran
```bash
# In your database
SELECT column_name FROM information_schema.columns WHERE table_name='users';
# Should include: full_name
```

### Step 2: Verify Token Exists
```javascript
// In browser console
localStorage.getItem('accessToken')  // Should return a long string
```

### Step 3: Test /auth/me Directly
```javascript
// In browser console
fetch('http://localhost:5000/api/auth/me', {
  headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` }
})
.then(r => r.json())
.then(data => console.log(data))
```

### Step 4: Check Backend Logs
Look for output like:
```
✅ User found: user@gmail.com
   - ID: [uuid]
   - Full Name: John Doe  ← Should show the name
   - Profile URL: (not set)
```

### Step 5: Check useAuth Hook State
- Open React DevTools
- Go to Components tab
- Find your App component
- Look for useAuth hook
- Check the `user` state value

## What You Should See

### ✅ Success Case:
```
Browser Console:
- accessToken: EXISTS ✅
- refreshToken: EXISTS ✅
- Response: { user: { id: "xxx", email: "user@gmail.com", full_name: "John Doe" } }
- Time remaining: 720 minutes

React State:
- user = { id: "xxx", email: "user@gmail.com", full_name: "John Doe" }

Backend Logs:
✅ User found: user@gmail.com
   - Full Name: John Doe
```

### ❌ Failure Cases:

**Case 1: No Token**
```
Browser Console:
- accessToken: MISSING ❌
- Error: No token found! Cannot fetch /auth/me

Reason: Tokens not stored after Google OAuth or login
```

**Case 2: Token Exists but /auth/me Returns Error**
```
Browser Console:
- accessToken: EXISTS ✅
- Response status: 401
- Error: Unauthorized

Reason: Token is invalid or expired
```

**Case 3: /auth/me Returns Success but full_name is null**
```
Browser Console:
- accessToken: EXISTS ✅
- Response: { user: { id: "xxx", email: "user@gmail.com", full_name: null } }

Reason: Database column exists but data wasn't stored
Solution: Full_name column missing or INSERT failed
```

**Case 4: User State is null in React**
```
React DevTools:
- user = null

Reason: checkUser() failed or setUser(null) was called
Check:
1. Are tokens in localStorage?
2. Did /auth/me return an error?
3. Are there console errors?
```

## Common Solutions

| Symptom | Solution |
|---------|----------|
| No token in localStorage | Check OAuthCallback and login response |
| /auth/me returns 401 | Check token expiry, verify token format |
| /auth/me returns but full_name is null | Run migration, check database column exists |
| User state is null | Check if getCurrentUser() is failing |
| Tokens present but /auth/me fails | Restart backend, check /auth/me endpoint |

---

**Remember**: Always check in this order:
1. ✅ Backend running?
2. ✅ Database schema updated?
3. ✅ Tokens in localStorage?
4. ✅ /auth/me endpoint working?
5. ✅ User data in database?
6. ✅ React DevTools showing user state?
