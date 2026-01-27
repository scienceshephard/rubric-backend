# Exact Code Locations: User Becomes Null

## Frontend Code Locations

### File: `RUBRIC-3/src/hooks/useAuth.ts`

#### **Location 1: Initial State (Line 6)**
```typescript
// Line 6
const [user, setUser] = useState<User | null>(null);
                                              ^^^^
                            USER STARTS AS NULL HERE
```
- **When**: Component mounts
- **Status**: ✅ Expected behavior
- **Next**: `useEffect` runs `checkUser()`

---

#### **Location 2: checkUser() Function (Lines 23-30)**
```typescript
// Lines 23-30
const checkUser = async () => {
  try {
    const user = await authService.getCurrentUser();  // Line 26
    setUser(user);  // Line 27 - User is set from API response
    
  } catch (error) {
    console.error('Check user failed:', error);  // Line 29
    setUser(null);  // Line 30 - ❌ USER BECOMES NULL HERE
  }
};
```

**Critical Point**: Line 30 is where user becomes null if `/auth/me` fails

**When this runs**:
- On component mount (Line 10)
- When storage changes (Line 18)

**Why it might fail**:
1. No token in localStorage
2. Token is expired
3. Backend `/auth/me` returns error
4. Network error
5. **Database doesn't have full_name column** ← Most likely for your issue

---

#### **Location 3: signIn() Function (Lines 40-48)**
```typescript
// Lines 40-48
const signIn = async (email: string, password: string) => {
  try {
    const data = await authService.login(email, password);
    setUser(data.user);  // Line 44 - User is set from login response
    return { error: null };
  } catch (error: any) {
    return { error: { message: error.response?.data?.error || error.message } };
    // Note: User state is NOT changed here, so it keeps its current value
  }
};
```

**Important**: If login fails, `setUser()` is NOT called, so user stays the same

---

#### **Location 4: signOut() Function (Lines 63-71)**
```typescript
// Lines 63-71
const signOut = async () => {
  try {
    await authService.logout();
    setUser(null);  // Line 66 - ✅ USER INTENTIONALLY SET TO NULL
    return { error: null };
  } catch (error: any) {
    return { error: { message: error.message } };
  }
};
```

**Expected**: User should be null after logout

---

### File: `RUBRIC-3/src/services/auth.ts`

#### **Location 5: getCurrentUser() Function (Lines 50-57)**
```typescript
// Lines 50-57
async getCurrentUser() {
  try {
    const response = await api.get<{ user: User }>('/auth/me');  // Line 52
    
    return response.data.user;  // Line 54 - Returns the user object
  } catch (error) {
    return null;  // Line 56 - Returns null if there's an error ❌
  }
}
```

**Critical Point**: If `/auth/me` fails, this returns `null`, which causes `checkUser()` to call `setUser(null)`

**What should be returned**: `{ id: "xxx", email: "user@gmail.com", full_name: "John Doe" }`

**What's being returned if backend is broken**: `null`

---

### File: `RUBRIC-3/src/lib/api.ts`

#### **Location 6: API Interceptor Error Handler (Lines 27-54)**
```typescript
// Lines 27-54
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    
    // If error is 401 and we haven't retried yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      // ... try to refresh token ...
      
      if (refreshToken) {
        try {
          const response = await axios.post('/api/auth/refresh', { refreshToken }, {
             baseURL: api.defaults.baseURL
          });
          // ... handle refresh ...
        } catch (refreshError) {
          // If refresh fails, logout
          localStorage.removeItem('accessToken');  // Line 46
          localStorage.removeItem('refreshToken');  // Line 47
          window.location.href = '/auth';  // Line 48 - Redirects to login
          return Promise.reject(refreshError);
        }
      } else {
          // No refresh token, logout
          localStorage.removeItem('accessToken');  // Line 53
          localStorage.removeItem('refreshToken');  // Line 54
      }
    }
    return Promise.reject(error);
  }
);
```

**When this triggers**: Any API call gets 401 response
**What happens**: Tokens are cleared and user redirected to /auth
**Result**: useAuth runs again, calls checkUser(), which fails because there's no token, so `setUser(null)`

---

## Backend Code Locations

### File: `rubric-backend/src/middleware/auth.middleware.js`

#### **Location 7: protect Middleware - User Fetched (Lines 44-50)**
```javascript
// Lines 44-50
const result = await query(
  'SELECT id, email, full_name, profile_url FROM users WHERE id = $1 AND deleted_at IS NULL',
  [verified.userId]
);

if (result.rows.length === 0) {
  console.log('❌ User not found in database');  // Line 49
  return res.status(401).json({ error: 'User not found' });  // ❌ Returns 401
}

const user = result.rows[0];
console.log('✅ User found:', user.email);
console.log('   - ID:', user.id);
console.log('   - Full Name:', user.full_name || '(not set)');  // Line 55 - Shows if full_name exists
console.log('   - Profile URL:', user.profile_url || '(not set)');

req.user = user;  // Line 58 - Sets req.user with data from database
```

**Critical Point**: If the database query fails (missing `full_name` column), an error is thrown and the middleware fails

**Logging**: Line 55 shows what the backend retrieved from the database

---

### File: `rubric-backend/src/routers/authRoutes.js`

#### **Location 8: GET /auth/me Endpoint (Lines 75-77)**
```javascript
// Lines 75-77
authRouter.get('/auth/me', protect, (req, res) => {
  res.json({ user: req.user });  // Line 76 - Returns user from request object
});
```

**What happens**:
1. Request comes in with Authorization header
2. `protect` middleware runs (Location 7)
3. If successful, `req.user` is set with database data
4. Returns `{ user: req.user }`

**What's returned**: `{ user: { id: "xxx", email: "...", full_name: "John Doe", ... } }`

**If protect middleware fails**: Returns 401 error instead

---

### File: `rubric-backend/src/controllers/authController.js`

#### **Location 9: registerUser Function (Lines 44-45)**
```javascript
// Lines 44-45
const result = await query(
  'INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id, email, full_name, role, created_at',
  [email, hashedPassword, fullName || null, 'user']
);
```

**What this does**: Inserts user with full_name (if provided)

**Problem**: If `full_name` column doesn't exist, this query fails

---

#### **Location 10: loginUser Function (Lines 122-125)**
```javascript
// Lines 122-125
const result = await query(
  `SELECT id, email, password_hash, role, full_name 
   FROM users
   WHERE email = $1 AND deleted_at IS NULL`,
  [email]
);
```

**What this does**: Fetches user including full_name

**Problem**: If column doesn't exist, query fails

---

#### **Location 11: loginUser Response (Lines 188-195)**
```javascript
// Lines 188-195
res.json({
  user: {
    id: user.id,
    email: user.email,
    full_name: user.full_name,  // Line 191 - Returns full_name
    role: user.role
  },
  tokens: {
    accessToken,
    refreshToken
  }
});
```

**What's returned**: User object includes `full_name`

---

### File: `rubric-backend/src/config/passport.js`

#### **Location 12: Google OAuth Strategy (Lines 38-60)**
```javascript
// Lines 38-60
if (!user) {
  // Create new user
  const insert = await query(
    `INSERT INTO users (email, password_hash, role, full_name) 
     VALUES ($1, $2, $3, $4) 
     RETURNING id, email, role, full_name`,
    [
      email,
      '', // Empty password_hash for OAuth users
      'user',
      displayName  // Line 47 - displayName from Google profile
    ]
  );
  user = insert.rows[0];
  console.log('✅ Created new user via Google OAuth:', user.email);
} else {
  // Update display name if it was empty
  if (!user.full_name && displayName) {
    await query(
      'UPDATE users SET full_name = $1 WHERE id = $2',
      [displayName, user.id]
    );
    user.full_name = displayName;  // Line 58
  }
  console.log('✅ Found existing user via Google OAuth:', user.email);
}
```

**What this does**: 
- Line 45-51: Inserts new Google OAuth user with full_name from Google's displayName
- Line 54-58: Updates existing user's full_name if it's empty

**Problem**: If `full_name` column doesn't exist, the INSERT/UPDATE fails

---

## Where User Becomes Null - Summary Table

| Location | File | Line(s) | Reason | Status |
|----------|------|---------|--------|--------|
| Initial State | useAuth.ts | 6 | setState initial | ✅ Expected |
| checkUser() failure | useAuth.ts | 30 | setUser(null) catch block | ❌ Problem |
| API 401 handler | api.ts | 46-47 | Clears tokens on expiry | ✅ Normal |
| loginUser failure | useAuth.ts | 46-48 | Not setting user | ❌ Problem |
| signOut | useAuth.ts | 66 | setUser(null) | ✅ Expected |
| getCurrentUser returns null | auth.ts | 56 | API failure | ❌ Problem |
| /auth/me fails | authRoutes.js | 76 | protect middleware fails | ❌ Problem |
| protect middleware fails | auth.middleware.js | 49 | User not in database | ❌ Problem |

---

## The Problem Flow

```
1. checkUser() called (Line 23 in useAuth.ts)
   ↓
2. authService.getCurrentUser() called (Line 26)
   ↓
3. api.get('/auth/me') called (Line 52 in auth.ts)
   ↓
4. Request sent to backend with Authorization header
   ↓
5. Backend protect middleware runs (auth.middleware.js Line 44)
   ↓
6. Database query: SELECT id, email, full_name FROM users...
   ↓
   IF Column doesn't exist:
     ❌ Query fails with error
     protect middleware returns 401 (Line 49)
     ↓
   IF Query succeeds but full_name is null:
     ✅ Returns user with full_name: null
     ↓
7. Frontend receives response
   ↓
8. If error (401): catch block triggers → setUser(null) (Line 30 in useAuth.ts)
   If successful: setUser(user) (Line 27 in useAuth.ts)
   ↓
9. user = null ❌ OR user = { ...data... } ✅
```

---

## Code To Add for Better Debugging

Add this to `useAuth.ts` after Line 24 to see what's happening:

```typescript
const checkUser = async () => {
  try {
    console.log('🔍 checkUser: Attempting to fetch current user...');
    const user = await authService.getCurrentUser();
    console.log('✅ checkUser: User fetched successfully:', user);
    setUser(user);
  } catch (error) {
    console.error('❌ checkUser failed:', error);
    console.error('  Error details:', (error as any)?.message);
    setUser(null);
  }
};
```

Then in `auth.ts` after Line 50, add logging:

```typescript
async getCurrentUser() {
  try {
    console.log('📡 getCurrentUser: Calling GET /auth/me');
    const response = await api.get<{ user: User }>('/auth/me');
    console.log('📡 getCurrentUser: Response received:', response.data);
    return response.data.user;
  } catch (error) {
    console.error('📡 getCurrentUser: Failed with error:', error);
    return null;
  }
}
```

---

## To Fix

1. **Run migration** to add missing columns
2. **Restart backend** to clear cache
3. **Check logs** for error messages
4. **Test /auth/me** directly from browser console
5. **Verify database** has the columns and data
