import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('❌ No authorization header or wrong format');
      return res.status(401).json({ error: 'No token provided' });
    }
    
    const token = authHeader.split(" ")[1];
    
    if (!token) {
      console.log('❌ Token is empty');
      return res.status(401).json({ error: 'No token provided' });
    }
    
    console.log('🔍 Verifying access token...');
    console.log('Token preview:', token.substring(0, 20) + '...');
    
    // Decode first to see what's in it
    const decoded = jwt.decode(token);
    console.log('📋 Token decoded (not verified yet):');
    console.log('  - User ID:', decoded?.userId);
    console.log('  - Issued at:', decoded?.iat ? new Date(decoded.iat * 1000).toISOString() : 'N/A');
    console.log('  - Expires at:', decoded?.exp ? new Date(decoded.exp * 1000).toISOString() : 'N/A');
    console.log('  - Current time:', new Date().toISOString());
    
    if (decoded?.exp) {
      const now = Math.floor(Date.now() / 1000);
      const timeLeft = decoded.exp - now;
      console.log('  - Time left:', timeLeft > 0 ? `${Math.floor(timeLeft / 60)} minutes ${timeLeft % 60} seconds` : 'EXPIRED');
    }
    
    // Now verify the signature
    const verified = jwt.verify(token, process.env.JWT_SECRET);
    console.log('✅ Token signature verified');
    
    // Fetch user from database
    const result = await query(
      'SELECT id, email, full_name, profile_url FROM users WHERE id = $1 AND deleted_at IS NULL',
      [verified.userId]
    );

    if (result.rows.length === 0) {
      console.log('❌ User not found in database');
      return res.status(401).json({ error: 'User not found' });
    }
    
    const user = result.rows[0];
    console.log('✅ User found:', user.email);
    console.log('   - ID:', user.id);
    console.log('   - Full Name:', user.full_name || '(not set)');
    console.log('   - Profile URL:', user.profile_url || '(not set)');

    req.user = user;
    next();
  } catch (error) {
    console.error('❌ Token verification error:', error.name, error.message);
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        error: 'Token expired',
        expiredAt: error.expiredAt
      });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ error: 'Invalid token' });
    }
    return res.status(403).json({ error: 'Token verification failed' });
  }
};

export const verifyRefreshToken = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refresh_token || req.body?.refreshToken;
    
    if (!refreshToken) {
      console.log('❌ No refresh token provided');
      return res.status(401).json({ error: 'No refresh token provided' });
    }

    console.log('🔍 Verifying refresh token...');
    console.log('Token preview:', refreshToken.substring(0, 20) + '...');

    // 1. Verify JWT signature
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    console.log('✅ JWT verified, userId:', decoded.userId);

    // 2. Hash the raw token
    const hashedToken = hashToken(refreshToken);
    console.log('🔐 Token hashed, hash preview:', hashedToken.substring(0, 20) + '...');

    // 3. Find session in database
    const result = await query(
      `SELECT s.*, u.id as user_id, u.email 
       FROM sessions s
       JOIN users u ON s.user_id = u.id
       WHERE s.refresh_token = $1 
         AND s.expires_at > NOW() 
         AND s.revoked_at IS NULL
         AND u.deleted_at IS NULL`,
      [hashedToken]
    );

    if (result.rows.length === 0) {
      console.log('❌ No valid session found in database');
      console.log('Looking for hashed token:', hashedToken.substring(0, 20) + '...');
      
      // Debug: Show what's actually in the database
      const debugResult = await query(
        `SELECT 
          id,
          user_id,
          LEFT(refresh_token, 20) as token_preview,
          expires_at,
          revoked_at,
          created_at
         FROM sessions 
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 3`,
        [decoded.userId]
      );
      console.log('📊 Recent sessions for this user:', debugResult.rows);
      
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    console.log('✅ Session found:', result.rows[0].id);
    console.log('Session expires at:', result.rows[0].expires_at);

    req.user = { id: result.rows[0].user_id };
    req.session = result.rows[0];
    next();
  } catch (error) {
    console.error('❌ Refresh token verification error:', error.name, error.message);
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Refresh token expired' });
    }
    return res.status(401).json({ error: 'Token verification failed' });
  }
};

// Hash function - simple SHA256
export const hashToken = (token) => {
  return crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');
};