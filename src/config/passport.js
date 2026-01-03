import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { query } from './db.js';
import jwt from 'jsonwebtoken';

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL || '/api/auth/google/callback'
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails[0].value;
        
        // Check if user exists
        const result = await query(
          'SELECT * FROM users WHERE email = $1',
          [email]
        );
        
        let user = result.rows[0];

        if (!user) {
          // Create new user
          const insert = await query(
            `INSERT INTO users (email, full_name, avatar_url, google_id) 
             VALUES ($1, $2, $3, $4) 
             RETURNING id, email, full_name, avatar_url`,
            [
              email,
              profile.displayName,
              profile.photos[0]?.value,
              profile.id
            ]
          );
          user = insert.rows[0];
        }

        // Generate tokens
        const accessToken = jwt.sign(
          { userId: user.id },
          process.env.JWT_SECRET,
          { expiresIn: '15m' }
        );

        const refreshToken = jwt.sign(
          { userId: user.id },
          process.env.JWT_REFRESH_SECRET,
          { expiresIn: '7d' }
        );

        // Store refresh token in sessions table
        await query(
          `INSERT INTO sessions (user_id, refresh_token_hash, expires_at, device_info)
           VALUES ($1, $2, $3, $4)`,
          [
            user.id,
            refreshToken, // In production, hash this!
            new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            'Google OAuth'
          ]
        );

        done(null, {
          user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            avatarUrl: user.avatar_url
          },
          tokens: { accessToken, refreshToken }
        });
      } catch (error) {
        done(error, null);
      }
    }
  )
);