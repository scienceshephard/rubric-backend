import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { sendEmail } from '../service/email.js';
import { hashToken } from '../middleware/auth.middleware.js';

const sendVerificationEmail = async (email, userId) => {
  const verificationToken = jwt.sign(
    { userId, type: 'email_verification' },
    process.env.JWT_EMAIL_SECRET,
    { expiresIn: '24h' }
  );

  const verificationUrl = `${process.env.BACKEND_URL}/api/auth/verify-email/${verificationToken}`;

  await sendEmail({
    to: email,
    subject: 'Verify your email',
    html: `
      <h3>Email Verification</h3>
      <p>Please verify your email by clicking the link below:</p>
      <p>Click <a href="${verificationUrl}">here</a> to verify your email address.</p>
    `
  });
}

export const registerUser = async (req, res) => {
  const { email, password, fullName } = req.body;
  
  try {
    const existingUser = await query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ message: 'Account already exists' });
    }
    
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password.toString(), salt);
    
    // Create user - only use columns that exist in schema
    const result = await query(
      'INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id, email, full_name, role, created_at',
      [email, hashedPassword, fullName || null, 'user']
    );
    
    const user = result.rows[0];
    
    console.log('📝 Creating tokens for user:', user.id);
    
    // Create tokens with explicit expiry
    const accessToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: '30d' }  // Extended to 30 days for persistent login
    );

    const refreshToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '90d' }  // Extended to 90 days
    );
    
    // Verify token was created correctly
    const decoded = jwt.decode(accessToken);
    console.log('✅ Access token created:');
    console.log('  - Issued at:', new Date(decoded.iat * 1000).toISOString());
    console.log('  - Expires at:', new Date(decoded.exp * 1000).toISOString());
    console.log('  - Valid for:', Math.round((decoded.exp - decoded.iat) / 60), 'minutes');
    
    // Hash refresh token before storing
    const hashedRefreshToken = hashToken(refreshToken);
    console.log('🔐 Storing hashed refresh token in database');
    
    await query(
      `INSERT INTO sessions (user_id, refresh_token, expires_at, device_info)
       VALUES ($1, $2, $3, $4)`,
      [
        user.id,
        hashedRefreshToken,
        new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
        req.headers['user-agent'] || 'Unknown'
      ]
    );
    
    console.log('✅ Session created in database');

    // Send verification email
    try {
      await sendVerificationEmail(user.email, user.id);
      console.log('📧 Verification email sent');
    } catch (emailError) {
      console.error('❌ Failed to send verification email:', emailError);
      // Don't fail registration if email fails
    }

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        createdAt: user.created_at
      },
      tokens: {
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    console.error('❌ Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
}

export const loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    const result = await query(
      `SELECT id, email, password_hash, role, full_name 
       FROM users
       WHERE email = $1 AND deleted_at IS NULL`,
      [email]
    );

    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    console.log('📝 Creating tokens for user:', user.id);
    console.log('   - Email:', user.email);
    console.log('   - Full Name:', user.full_name || '(not set)');
    
    // Create tokens with explicit expiry
    const accessToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: '30d' }  // Extended to 30 days for persistent login
    );
    
    const refreshToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '90d' }  // Extended to 90 days
    );
    
    // Verify token was created correctly
    const decoded = jwt.decode(accessToken);
    console.log('✅ Access token created:');
    console.log('  - Issued at:', new Date(decoded.iat * 1000).toISOString());
    console.log('  - Expires at:', new Date(decoded.exp * 1000).toISOString());
    console.log('  - Valid for:', Math.round((decoded.exp - decoded.iat) / 60), 'minutes');

    // Hash refresh token before storing
    const hashedRefreshToken = hashToken(refreshToken);
    console.log('🔐 Storing hashed refresh token in database');

    // Store refresh token
    await query(
      `INSERT INTO sessions (user_id, refresh_token, expires_at, device_info, ip_address)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        user.id,
        hashedRefreshToken,
        new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
        req.headers['user-agent'] || 'Unknown',
        req.ip
      ]
    );
    
    console.log('✅ Session created in database');

    // Update last login
    await query(
      'UPDATE users SET updated_at = NOW() WHERE id = $1',
      [user.id]
    );

    res.json({
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role
      },
      tokens: {
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    console.error('❌ Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
};

// Google auth
export const googleAuth = (req, res) => {
  try {
    // req.user is set by Passport strategy and contains:
    // { user: { id, email, full_name }, tokens: { accessToken, refreshToken } }
    
    if (!req.user || !req.user.tokens) {
      console.error('❌ No user or tokens from Passport');
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      return res.redirect(`${frontendUrl}/dashboard`);
    }

    const { tokens, user } = req.user;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    
    console.log('✅ Google OAuth successful for user:', user.email);
    console.log('🔑 Redirecting to frontend with tokens');
    
    // Redirect to frontend OAuth callback with tokens in URL
    // The frontend will extract these tokens and store them
    const callbackUrl = new URL('/auth/callback', frontendUrl);
    callbackUrl.searchParams.set('accessToken', tokens.accessToken);
    callbackUrl.searchParams.set('refreshToken', tokens.refreshToken);
    
    res.redirect(callbackUrl.toString());
  } catch (error) {
    console.error('❌ Google auth error:', error);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(`${frontendUrl}/auth?error=auth_failed`);
  }
};

export const refreshToken = async (req, res) => {
  try {
    const { session } = req; // From verifyRefreshToken middleware
    
    console.log('🔄 Refreshing tokens for user:', req.user.id);

    // Generate new tokens
    const newAccessToken = jwt.sign(
      { userId: req.user.id },
      process.env.JWT_SECRET,
      { expiresIn: '30d' }  // Extended to 30 days for persistent login
    );

    const newRefreshToken = jwt.sign(
      { userId: req.user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '90d' }  // Extended to 90 days
    );
    
    const hashedNewRefreshToken = hashToken(newRefreshToken);

    // Update session with new refresh token
    await query(
      `UPDATE sessions
       SET refresh_token = $1,
           expires_at = $2,
           last_active_at = NOW()
       WHERE id = $3`,
      [
        hashedNewRefreshToken,
        new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
        session.id
      ]
    );
    
    console.log('✅ Tokens refreshed successfully');

    res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken
    });
  } catch (error) {
    console.error('❌ Refresh token error:', error);
    res.status(500).json({ error: 'Token refresh failed' });
  }
};

export const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies.refresh_token || req.body.refreshToken;
    
    if (refreshToken) {
      const hashedToken = hashToken(refreshToken);
      await query(
        'UPDATE sessions SET revoked_at = NOW() WHERE refresh_token = $1',
        [hashedToken]
      );
    }

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('❌ Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
};

export const logoutAll = async (req, res) => {
  try {
    await query(
      'UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
      [req.user.id]
    );

    res.json({ message: 'Logged out from all devices' });
  } catch (error) {
    console.error('❌ Logout all error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
};

export const verifyEmail = async (req, res) => {
  const { token } = req.params;

  try {
    const payload = jwt.verify(token, process.env.JWT_EMAIL_SECRET);

    if (payload.type !== 'email_verification') {
      return res.status(400).json({ error: 'Invalid verification token' });
    }

    await query(
      `UPDATE users
       SET is_email_verified = TRUE
       WHERE id = $1`,
      [payload.userId]
    );

    res.json({ message: 'Email verified successfully' });
  } catch (error) {
    console.error('❌ Email verification error:', error);
    res.status(400).json({ error: 'Invalid or expired verification token' });
  }
};

export const forgotPassword = async (req, res) => {
  const { email } = req.body;

  try {
    const result = await query(
      'SELECT id, email FROM users WHERE email = $1 AND deleted_at IS NULL',
      [email]
    );

    const user = result.rows[0];

    if (!user) {
      return res.json({ message: 'If your email exists, you will receive a reset link' });
    }

    const resetToken = jwt.sign(
      { userId: user.id, purpose: 'password_reset' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    await query(
      'UPDATE users SET reset_token = $1, reset_token_expires = NOW() + INTERVAL \'1 hour\' WHERE id = $2',
      [resetToken, user.id]
    );

    const resetUrl = `${process.env.BACKEND_URL}/api/auth/reset-password/${resetToken}`;
    await sendEmail({
      to: user.email,
      subject: 'Password Reset Request',
      html: `Click <a href="${resetUrl}">here</a> to reset your password.`
    });

    res.json({ message: 'Password reset email sent' });
  } catch (error) {
    console.error('❌ Forgot password error:', error);
    res.status(500).json({ error: 'Failed to process request' });
  }
};

export const resetPassword = async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    if (decoded.purpose !== 'password_reset') {
      return res.status(400).json({ error: 'Invalid token' });
    }

    const result = await query(
      'SELECT id FROM users WHERE id = $1 AND reset_token = $2 AND reset_token_expires > NOW()',
      [decoded.userId, token]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    await query(
      `UPDATE users 
       SET password_hash = $1, 
           reset_token = NULL, 
           reset_token_expires = NULL,
           updated_at = NOW()
       WHERE id = $2`,
      [passwordHash, decoded.userId]
    );

    await query(
      'UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1',
      [decoded.userId]
    );

    res.json({ message: 'Password reset successful' });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(400).json({ error: 'Token expired' });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(400).json({ error: 'Invalid token' });
    }
    console.error('❌ Reset password error:', error);
    res.status(500).json({ error: 'Password reset failed' });
  }
};