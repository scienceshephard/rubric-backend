# The User State = null Problem - Explained Simply

## Where User Becomes Null

In the `useAuth` hook, `user` becomes `null` at **specific points in the code**:

### **Point 1: Initial State**
```typescript
const [user, setUser] = useState<User | null>(null);
//                                              ^^^^
//                                              User starts as null
```
**When**: Component first renders
**Why**: React initializes state before any data is fetched
**Expected**: User should be filled after `checkUser()` completes

---

### **Point 2: When checkUser() Fails** 
```typescript
const checkUser = async () => {
  try {
    const user = await authService.getCurrentUser();  // ← This tries to fetch from /auth/me
    setUser(user);  // ← If successful, user is set to the returned data
  } catch (error) {
    console.error('Check user failed:', error);
    setUser(null);  // ❌ USER BECOMES NULL HERE if /auth/me fails
  }
};
```

**When**: `checkUser()` runs and the API call to `/auth/me` fails
**Why**: The try-catch catches the error and explicitly sets user to null
**Reasons API could fail**:
- No `accessToken` in localStorage
- `accessToken` is expired or invalid
- Backend `/auth/me` endpoint has an error
- Database query fails (missing columns!)
- User record was deleted

---

### **Point 3: When User Logs Out**
```typescript
const signOut = async () => {
  try {
    await authService.logout();
    setUser(null);  // ✅ USER BECOMES NULL HERE - this is correct/expected
    return { error: null };
  } catch (error: any) {
    return { error: { message: error.message } };
  }
};
```

**When**: User clicks logout button
**Why**: Explicitly clearing the user state
**Expected**: User should be null after logout

---

### **Point 4: Token Expires (401 Response)**
```typescript
// In api.ts - the axios interceptor
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Token expired, try to refresh...
      // If refresh fails:
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      window.location.href = '/auth';  // Redirects to login page
    }
  }
);
```

**When**: Any API call returns 401 (token expired)
**Why**: The interceptor clears tokens and redirects to login
**Result**: When page redirects to `/auth`, useAuth runs again and calls `checkUser()` which fails because there's no token → `setUser(null)` in catch block

---

## Why User Might Be Null When It Shouldn't Be

### **After Google OAuth Login:**

```
Expected flow:
1. User logs in with Google
2. Tokens are stored in localStorage ✅
3. useAuth runs checkUser()
4. checkUser() calls GET /auth/me with the token
5. Backend returns { user: { id, email, full_name, ... } }
6. setUser(user) is called
7. user = { id: "xyz", email: "user@gmail.com", full_name: "John Doe" } ✅

Actual flow if something fails:
1. User logs in with Google ✅
2. Tokens might not be stored (Step 8 in OAuthCallback fails)
3. OR Tokens are stored but /auth/me fails because:
   - Backend migration not run (full_name column doesn't exist)
   - User record doesn't have full_name field set
   - Token is invalid
4. checkUser() fails → setUser(null) called
5. user = null ❌
```

---

## The Critical Code Points

### **1. `checkUser()` - Where user becomes null**
```typescript
const checkUser = async () => {
  try {
    const user = await authService.getCurrentUser();  
    setUser(user);  // ← User is populated here
  } catch (error) {
    console.error('Check user failed:', error);
    setUser(null);  // ← User becomes NULL here if there's any error
  }
};
```

### **2. `authService.getCurrentUser()` - What it does**
```typescript
async getCurrentUser() {
  try {
    const response = await api.get<{ user: User }>('/auth/me');
    return response.data.user;  // ← Should return { id, email, full_name, ... }
  } catch (error) {
    return null;  // ← Returns null if there's an error
  }
}
```

### **3. Backend `/auth/me` - What it returns**
```javascript
authRouter.get('/auth/me', protect, (req, res) => {
  // protect middleware:
  // 1. Validates token
  // 2. Queries database: SELECT id, email, full_name, ... FROM users WHERE id = ?
  // 3. Sets req.user with the data
  // 4. Calls next()
  
  // Then this endpoint returns:
  res.json({ user: req.user });
  // So it returns: { user: { id, email, full_name, ... } }
});
```

---

## The Complete Timeline for Google OAuth

```
T=0:  User on login page, user = null
T=1:  User clicks "Continue with Google"
T=2:  authService.googleLogin() called
T=3:  window.location.href = 'backend/api/auth/google'
      Page now shows Google login
T=4:  User logs in with Google account
T=5:  Backend Google OAuth handler:
      - Fetches Google profile (displayName = "John Doe")
      - Queries users table for email
      - Creates new user with full_name = "John Doe" OR updates existing
      - Generates JWT tokens
      - Redirects to: /auth/callback?accessToken=xxx&refreshToken=yyy
T=6:  OAuthCallback component mounts
      - Parses tokens from URL
      - localStorage.setItem('accessToken', xxx)
      - localStorage.setItem('refreshToken', yyy)
      - setTimeout(() => navigate('/dashboard'), 500)
T=7:  Page navigates to /dashboard
T=8:  Dashboard component mounts
      - Uses useAuth hook
      - user = null (initial state)
T=9:  useEffect in useAuth runs checkUser()
T=10: checkUser() calls authService.getCurrentUser()
T=11: getCurrentUser() calls api.get('/auth/me')
      - Gets token from localStorage ✅
      - Sends: GET /auth/me with Authorization: Bearer xxx
T=12: Backend /auth/me endpoint (protect middleware):
      - Validates token
      - Decodes token to get userId
      - Queries: SELECT id, email, full_name FROM users WHERE id = ?
      - Returns: { user: { id, email: "user@gmail.com", full_name: "John Doe" } }
T=13: Frontend receives response
T=14: setUser({ id, email, full_name: "John Doe" })
T=15: user = { id, email: "user@gmail.com", full_name: "John Doe" } ✅
T=16: Component re-renders with user data

IF SOMETHING FAILS:
- At T=5: Google auth fails → redirects to /auth?error=auth_failed
- At T=11: No token in localStorage → getCurrentUser() returns null → setUser(null)
- At T=12: Backend /auth/me fails (401, 500, etc) → getCurrentUser() returns null → setUser(null)
- At T=12: Backend /auth/me succeeds but returns full_name: null
```

---

## The Most Likely Cause: Database Migration Not Run

### **Scenario: Everything looks correct but full_name is still null**

```typescript
// What the code expects:
const user = await authService.getCurrentUser();
// Expected response: { id: "123", email: "user@gmail.com", full_name: "John Doe" }

// But actually receiving:
// { id: "123", email: "user@gmail.com", full_name: null }
// OR error because column doesn't exist
```

**Why this happens:**
1. Backend code tries: `INSERT INTO users (email, password_hash, full_name) VALUES (...)`
2. Database responds: `ERROR: Column "full_name" does not exist`
3. Insert fails silently (in some cases) or user created without full_name
4. Later when fetching, full_name is NULL

**Solution:**
```bash
Run the migration:
psql -h localhost -U user -d dbname -f sql/001_fix_users_and_sessions_table.sql
```

---

## How to Fix User Becoming Null

### **Check 1: Is /auth/me working?**
```javascript
// Browser console
const token = localStorage.getItem('accessToken');
fetch('http://localhost:5000/api/auth/me', {
  headers: { Authorization: `Bearer ${token}` }
})
.then(r => r.json())
.then(d => console.log(d))
```

**If it returns an error**: Backend issue
**If it returns null values**: Database issue
**If it returns data**: Frontend state issue

### **Check 2: Is the token stored?**
```javascript
localStorage.getItem('accessToken')  // Should exist
```

**If empty**: Check OAuthCallback and login endpoints

### **Check 3: Does the database have the columns?**
```sql
SELECT column_name FROM information_schema.columns WHERE table_name='users';
```

**If missing full_name**: Run migration

### **Check 4: Do users have data?**
```sql
SELECT id, email, full_name FROM users LIMIT 5;
```

**If full_name is null**: 
- Data wasn't inserted
- Column didn't exist when inserted
- Need to re-login or manually update

---

## Summary

**User becomes null because:**
1. ✅ Initial state → normal, expected
2. ❌ `checkUser()` fails → backend/database issue
3. ✅ User logs out → normal, expected  
4. ❌ Token expires → normal, but should redirect to login
5. ❌ `/auth/me` returns error → backend issue
6. ❌ `/auth/me` returns but full_name is null → database column issue

**The flow is:**
```
useAuth mounts
  ↓
user = null (initial)
  ↓
checkUser() called
  ↓
getCurrentUser() makes GET /auth/me request
  ↓
Backend returns { user: { id, email, full_name, ... } }
  ↓
setUser(user)
  ↓
user = { id, email: "...", full_name: "..." } ✅
```

**If user stays null:**
- Step in above flow failed
- Most likely: `/auth/me` failed or returned null/error
- Check: Backend logs, database, token existence
