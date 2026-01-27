# useAuth Hook - User Becoming Null Issue

## Problem Analysis

The `user` variable in the `useAuth` hook can become `null` at several points. Let me trace the exact flow:

### 1. **Initial Load (Component Mounts)**
```typescript
useEffect(() => {
  checkUser();  // Called on mount
}, []);

const checkUser = async () => {
  try {
    const user = await authService.getCurrentUser();  // Calls GET /auth/me
    setUser(user);  // Sets the user with full data
  } catch (error) {
    console.error('Check user failed:', error);
    setUser(null);  // ❌ USER BECOMES NULL if /auth/me fails
  }
};
```

**Why it can fail here:**
- Token is invalid or expired → 401 response
- Token doesn't exist in localStorage
- Backend /auth/me endpoint returns error
- Network error

---

### 2. **After Google OAuth Callback**
```typescript
// Flow:
1. User clicks "Continue with Google"
2. authService.googleLogin() called
3. Redirects to backend: window.location.href = `${backendUrl}/api/auth/google`
4. Google authenticates user
5. Backend redirects back to frontend: /auth/callback?accessToken=...&refreshToken=...
6. OAuthCallback component stores tokens in localStorage
7. Redirects to /dashboard

// Problem: useAuth hook doesn't get the tokens!
// When the page redirects back, useAuth runs checkUser() again
// But now there's a timing issue...
```

**Issue**: After Google OAuth, when you redirect to dashboard:
- OAuthCallback stores tokens in localStorage
- Dashboard renders which uses useAuth
- But useAuth initializes with `user = null` first
- Then calls `checkUser()`
- This calls GET /auth/me with the new Bearer token
- Should return the user with full_name from backend

---

### 3. **After Login (Email/Password)**
```typescript
const signIn = async (email: string, password: string) => {
  try {
    const data = await authService.login(email, password);
    setUser(data.user);  // ✅ User set from response immediately
    return { error: null };
  } catch (error: any) {
    return { error: { message: error.response?.data?.error || error.message } };
    // ❌ User stays as whatever it was (likely null if first login)
  }
};
```

Here `signUp` and `signIn` set user from the response immediately, which is good.

---

### 4. **When Token Expires (401 Response)**

In `api.ts` interceptor:
```typescript
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Try to refresh token
      // If refresh fails:
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      window.location.href = '/auth';  // ❌ Redirects to auth page
      // This doesn't explicitly clear user, but page reload clears it
    }
  }
);
```

**After this redirect**, useAuth hook will run again and:
- Call `checkUser()`
- Try to fetch /auth/me without tokens
- API returns 401
- `setUser(null)` is called

---

### 5. **When User Signs Out**
```typescript
const signOut = async () => {
  try {
    await authService.logout();
    setUser(null);  // ✅ Explicitly set to null (correct)
    return { error: null };
  } catch (error: any) {
    return { error: { message: error.message } };
  }
};
```

---

## Root Causes for User Becoming Null

### A) Missing or Invalid Token
```
User: null
Reason: localStorage doesn't have accessToken
Location: checkUser() → getCurrentUser() → api.get('/auth/me') → 401 → setUser(null)
```

### B) Token Expired
```
User: null → (after login/oauth) → User: { id, email, ... } → null (after expiry)
Reason: Token expires, refresh fails, user cleared
Location: API interceptor catches 401 → tries refresh → fails → clears tokens → redirects
```

### C) Backend Error on /auth/me
```
User: null
Reason: Backend returns error when fetching user from /auth/me
Location: checkUser() → getCurrentUser() → catch error → setUser(null)
```

### D) Google OAuth Timing Issue
```
Flow:
1. User: null (initial)
2. Redirect to Google → backend → redirect back with tokens
3. OAuthCallback stores tokens
4. Redirect to /dashboard
5. useAuth runs checkUser() again
6. Should get user from /auth/me...

Problem: If there's any error fetching /auth/me, user becomes null
```

---

## Current Data Flow

### Successful Scenario:
```
1. Component mounts
   ↓
2. useAuth hook runs
   user = null (initial state)
   ↓
3. checkUser() called
   ↓
4. getCurrentUser() called
   Gets token from localStorage
   Sends GET /auth/me with Bearer token
   ↓
5. Backend /auth/me endpoint
   Validates token
   Queries users table
   Returns { user: { id, email, full_name, ... } }
   ↓
6. setUser(user) called
   user = { id: "123", email: "test@gmail.com", full_name: "John Doe" }
   ✅ User now has data!
   ↓
7. Component renders with user data
```

### Failure Scenario (User Becomes Null):
```
1. Component mounts
   user = null (initial)
   ↓
2. checkUser() called
   ↓
3. getCurrentUser() returns null or throws error
   Possible reasons:
   - No accessToken in localStorage
   - accessToken is expired
   - Backend /auth/me returns error
   - Network error
   ↓
4. setUser(null) called (in catch block)
   user = null
   ✅ User is null
   ↓
5. Component renders with user = null
```

---

## Debugging Steps

### 1. Check If Token Exists
Add this to the browser console while on the app:
```javascript
localStorage.getItem('accessToken')  // Should return a long token string
localStorage.getItem('refreshToken')  // Should return a token string
```

**If they're empty**: Tokens not being stored. Check OAuthCallback or login response.

### 2. Check /auth/me Response
```javascript
// In browser console:
const token = localStorage.getItem('accessToken');
fetch('http://localhost:5000/api/auth/me', {
  headers: { Authorization: `Bearer ${token}` }
})
.then(r => r.json())
.then(data => console.log('User:', data))
.catch(e => console.error('Error:', e))
```

**If returns error**: Backend /auth/me is failing. Check backend logs.
**If returns user with null full_name**: Database column issue or insert failed.

### 3. Check Backend Logs During Login
Look for these log lines:
```
✅ User found: user@email.com
   - ID: [uuid]
   - Full Name: John Doe  ← Should see the name here
   - Profile URL: (not set)
```

**If "Full Name: (not set)"**: The column doesn't exist or insert failed.

---

## How to Fix

### Issue 1: User is null because token doesn't exist
**Cause**: Token not being stored properly
**Fix**: Check that login/OAuth responses include tokens and localStorage is working

### Issue 2: User is null because /auth/me returns error
**Cause**: Backend issue, missing columns, or data problem
**Fix**: 
1. Run migration script
2. Check backend logs for errors
3. Verify database has the columns
4. Test /auth/me directly with a valid token

### Issue 3: User has data but full_name is null/undefined
**Cause**: Database column doesn't exist
**Fix**:
1. Run migration: `sql/001_fix_users_and_sessions_table.sql`
2. Verify column exists: `SELECT column_name FROM information_schema.columns WHERE table_name='users';`
3. For existing Google users, re-login to update full_name

### Issue 4: User shows up briefly then becomes null
**Cause**: Token expiring or some async issue
**Fix**:
1. Check if token is expiring too quickly
2. Look at browser DevTools → Network tab during login
3. Check backend logs for 401 errors
4. Verify refresh token endpoint is working

---

## Code Points Where User Becomes Null

| Location | When | How | Fix |
|----------|------|-----|-----|
| `checkUser()` catch block | On mount or token change | `setUser(null)` | Ensure /auth/me works |
| API interceptor 401 handler | Token expired | Redirects, clears state | Check refresh token |
| Manual signOut | User clicks logout | `setUser(null)` | Expected behavior |
| Initial state | Component first renders | `useState<User \| null>(null)` | Normal |

---

## Detailed Flow: Why User Might Be Null After Google Login

### Step-by-step:
```
1. User clicks "Continue with Google"
   ↓
2. Frontend: authService.googleLogin()
   Executes: window.location.href = `${backendUrl}/api/auth/google`
   Page completely changes URL
   ↓
3. Backend: Google OAuth flow
   User logs in with Google
   Backend creates/updates user with full_name from Google
   Generates tokens
   ↓
4. Backend: Redirects to frontend
   Redirect to: /auth/callback?accessToken=xyz&refreshToken=abc
   Page changes to frontend domain
   ↓
5. Frontend: OAuthCallback component mounts
   const [searchParams] = useSearchParams();
   Gets tokens from URL
   localStorage.setItem('accessToken', accessToken)
   localStorage.setItem('refreshToken', refreshToken)
   setTimeout(() => navigate('/dashboard'), 500)
   ↓
6. Frontend: Redirects to /dashboard
   Page navigates to /dashboard
   ↓
7. Frontend: Dashboard component mounts
   Uses useAuth hook
   ↓
8. useAuth hook: Initialization
   [user, setUser] = useState(null)  // user is null
   useEffect(() => checkUser())
   ↓
9. checkUser() function:
   Calls: authService.getCurrentUser()
   ↓
10. getCurrentUser():
    Gets token from localStorage (the one just stored by OAuthCallback)
    Sends GET /auth/me with Bearer token
    ↓
11. Backend /auth/me endpoint:
    Receives token
    Validates token → gets userId
    Queries: SELECT id, email, full_name FROM users WHERE id = ?
    Returns: { user: { id: "123", email: "user@gmail.com", full_name: "John Doe" } }
    ↓
12. Frontend getCurrentUser():
    Returns: { id: "123", email: "user@gmail.com", full_name: "John Doe" }
    ↓
13. checkUser() setUser():
    setUser({ id: "123", email: "user@gmail.com", full_name: "John Doe" })
    ✅ User now has data with full_name!
    ↓
14. Dashboard renders with user data
    <Dashboard user={{ id: "123", email: "user@gmail.com", full_name: "John Doe" }} />
```

### If User Becomes Null After Step 7:
```
Possible causes:
- Step 9: checkUser() is called but fails
  - Reason: localStorage doesn't have accessToken
  - Reason: localStorage tokens are cleared by api interceptor
  
- Step 11: Backend /auth/me fails
  - 401: Token invalid
  - 500: Database error (full_name column missing!)
  - Error: User record corrupted
  
- Step 13: setUser(null) called in catch block
  - This happens if any error in steps 9-11
```

---

## How to Verify Data is Correct

### 1. After Google Login, Check Browser Storage
```javascript
// Console
localStorage.getItem('accessToken')  // Should exist
localStorage.getItem('refreshToken')  // Should exist
```

### 2. Check Network Request to /auth/me
```
Open DevTools → Network tab
Look for GET request to /api/auth/me
Response should show:
{
  "user": {
    "id": "uuid",
    "email": "user@gmail.com",
    "full_name": "John Doe"  ← THIS SHOULD BE HERE
  }
}
```

### 3. Check Database Directly
```sql
SELECT id, email, full_name FROM users WHERE email = 'user@gmail.com';
-- Should show the full_name from Google
```

### 4. Check Backend Logs
When /auth/me is called:
```
✅ User found: user@gmail.com
   - ID: [uuid]
   - Full Name: John Doe  ← Look for this
```

---

## Key Takeaways

1. **User starts as null** - This is normal, it's the initial state
2. **User becomes populated** - When checkUser() successfully fetches from /auth/me
3. **User becomes null again** - If checkUser() fails or token is invalid
4. **The issue is in the backend** - If /auth/me returns null for full_name or fails
5. **Check logs everywhere** - Backend logs, browser console, Network tab
