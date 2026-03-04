import 'dotenv/config';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { query } from './db.js';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// Hash function for refresh tokens - must match auth.middleware.js
const hashToken = (token) => {
  return crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');
};

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails[0].value;
        const displayName = profile.displayName || '';

        // Check if user exists
        const result = await query(
          'SELECT * FROM users WHERE email = $1',
          [email]
        );

        let user = result.rows[0];

        if (!user) {
          // Create new user - only insert fields that exist in the schema
          const insert = await query(
            `INSERT INTO users (email, password_hash, role, full_name) 
             VALUES ($1, $2, $3, $4) 
             RETURNING id, email, role, full_name`,
            [
              email,
              '', // Empty password_hash for OAuth users (they don't use password login)
              'user',
              displayName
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
            user.full_name = displayName;
          }
          console.log('✅ Found existing user via Google OAuth:', user.email);
        }

        // Generate tokens with extended expiry for persistent login
        const accessTokenJWT = jwt.sign(
          { userId: user.id },
          process.env.JWT_SECRET,
          { expiresIn: '30d' }  // Extended to 30 days for persistent login
        );

        const refreshTokenJWT = jwt.sign(
          { userId: user.id },
          process.env.JWT_REFRESH_SECRET,
          { expiresIn: '90d' }  // Extended to 90 days
        );

        // Hash refresh token before storing (must match verifyRefreshToken middleware)
        const hashedRefreshToken = hashToken(refreshTokenJWT);

        // Store hashed refresh token in sessions table
        try {
          await query(
            `INSERT INTO sessions (user_id, refresh_token, expires_at, device_info)
             VALUES ($1, $2, $3, $4)`,
            [
              user.id,
              hashedRefreshToken,  // Store HASHED token
              new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),  // 90 days
              'Google OAuth'
            ]
          );
          console.log('✅ Session created for Google OAuth user');
        } catch (sessionError) {
          console.warn('⚠️  Could not store session (sessions table may not exist):', sessionError.message);
        }

        done(null, {
          user: {
            id: user.id,
            email: user.email,
            full_name: user.full_name
          },
          tokens: { accessToken: accessTokenJWT, refreshToken: refreshTokenJWT }
        });
      } catch (error) {
        console.error('❌ Passport Google strategy error:', error);
        done(error, null);
      }
    }
  )
);