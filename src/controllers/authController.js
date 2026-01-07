import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import crypto from 'crypto';
import { sendEmail } from '../service/email.js';

const hashToken = (token) => {
    return crypto.createHash('sha256').update(token).digest('hex');
};

const sendVerificationEmail = async (email, userId) => {
  const verificationToken = jwt.sign(
    { userId, type: 'email_verification' },
    process.env.JWT_EMAIL_SECRET,
    { expiresIn: '24h' }
  );

  const verificationUrl =  `http://localhost:5000/api/auth/verify-email/${verificationToken}`;

  await sendEmail({
    to: email,
    subject: 'Verify your email',
    html: `
      <h3> Email Verification </h3>
      <p> Please verify your email by clicking the link below: </p>
      <p> Click <a href="${verificationUrl}">here</a> to verify your email address. </p>
    `
  });
}


export const registerUser = async (req, res) => {
    const { email, password, fullName } = req.body;
    try{
        const existingUser = await query('SELECT * FROM users WHERE email = $1', [email]);
        if(existingUser.rows.length > 0){
            return res.status(400).json({ message: 'Account already exists' });
        }
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password.toString(), salt);
        //Create user
        const result = await query(
            'INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id, email, full_name, created_at, is_email_verified',
            [email, hashedPassword, fullName] ||  null
        );
        const user = result.rows[0];
        const accessToken = jwt.sign(
            { userId: user.id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
        );

        const refreshToken = jwt.sign(
            { userId: user.id },
            process.env.JWT_REFRESH_SECRET,
            { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
        );
        await query(
            `INSERT INTO sessions (user_id, refresh_token, expires_at, device_info)
            VALUES ($1, $2, $3, $4)`,
            [
                user.id,
                hashToken(refreshToken),
                new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
                req.headers['user-agent'] || 'Unknown'
            ]
        );

         // Send verification email (optional)
        // await sendVerificationEmail(user.email, user.id);
        await sendVerificationEmail(user.email, user.id);

        res.status(201).json({
        message: 'User registered successfully, Please verify your email.',
        user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            createdAt: user.created_at,
            emailVerified: user.is_email_verified
        },
        tokens: {
            accessToken,
            refreshToken
        },
        });
    } catch (error) {
        console.error('Registration error: ', error);
        
        res.status(500).json({ error: 'Registration failed!!!' });
    }
}
export const loginUser = async(req, res) => { // Changed resp to res
    const { email, password } = req.body;

    try {
        const result = await query(
            `SELECT id, email, password_hash, full_name, profile_url 
            FROM users
            WHERE email = $1 AND deleted_at IS NULL`,
            [email]
        );

        const user = result.rows[0];

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // if(!user.is_email_verified){
        //   return res.status(401).json({ error: 'Please verify your email before logging in.' });
        // }
        // Verify password - FIXED: use password_hash
        const isValidPassword = await bcrypt.compare(password, user.password_hash);
        if (!isValidPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const accessToken = jwt.sign(
            { userId: user.id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
        );
        
        const refreshToken = jwt.sign(
            { userId: user.id },
            process.env.JWT_REFRESH_SECRET,
            { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
        );

        // Store refresh token
        await query(
            `INSERT INTO sessions (user_id, refresh_token, expires_at, device_info, ip_address)
            VALUES ($1, $2, $3, $4, $5)`,
            [
                user.id,
                hashToken(refreshToken),
                new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                req.headers['user-agent'] || 'Unknown',
                req.ip
            ]
        );

        // Update last login
        await query(
            'UPDATE users SET updated_at = NOW() WHERE id = $1',
            [user.id]
        );

        res.json({
            user: {
                id: user.id,
                email: user.email,
                fullName: user.full_name,
                profileUrl: user.profile_url
            },
            tokens: {
                accessToken,
                refreshToken
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
};

//Google auth
export const googleAuth = (req, res) => {
  // Passport already handled authentication
  // req.user contains user data from passport.js
  res.json(req.user);
};

export const refreshToken = async (req, res) => {
  try {
    const { session } = req; // From verifyRefreshToken middleware

    // Generate new tokens
    const newAccessToken = jwt.sign(
      { userId: req.user.id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
    );

    const newRefreshToken = jwt.sign(
      { userId: req.user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
    );

    // Update session with new refresh token
    await query(
      `UPDATE sessions
       SET refresh_token = $1,
           expires_at = $2,
           last_active_at = NOW()
       WHERE id = $3`,
      [
        hashToken(newRefreshToken),
        new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        session.id
      ]
    );

    res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    res.status(500).json({ error: 'Token refresh failed' });
  }
};

export const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies.refresh_token || req.body.refreshToken;
    
    if (refreshToken) {
      await query(
        'UPDATE sessions SET revoked_at = NOW() WHERE refresh_token = $1',
        [hashToken(refreshToken)]
      );
    }

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
};

//To logout from al device
export const logoutAll = async (req, res) => {
  try {
    await query(
      'UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
      [req.user.id]
    );

    res.json({ message: 'Logged out from all devices' });
  } catch (error) {
    console.error('Logout all error:', error);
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
    console.error('Email verification error:', error);
    res.status(400).json({ error: 'Invalid or expired verification token' });
  }
};



//Forget password
export const forgotPassword = async (req, res) => {
  const { email } = req.body;

  try {
    const result = await query(
      'SELECT id, email FROM users WHERE email = $1 AND deleted_at IS NULL',
      [email]
    );

    const user = result.rows[0];

    if (!user) {
      // Don't reveal if user exists for security
      return res.json({ message: 'If your email exists, you will receive a reset link' });
    }

    // Generate reset token
    const resetToken = jwt.sign(
      { userId: user.id, purpose: 'password_reset' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Store reset token (in real app, use separate table)
    await query(
      'UPDATE users SET reset_token = $1, reset_token_expires = NOW() + INTERVAL \'1 hour\' WHERE id = $2',
      [resetToken, user.id]
    );

    // Send email
    const resetUrl = `${process.env.BACKEND_URL}/api/auth/reset-password/${resetToken}`;
    await sendEmail({
      to: user.email,
      subject: 'Password Reset Request',
      html: `Click <a href="${resetUrl}">here</a> to reset your password.`
    });

    res.json({ message: 'Password reset email sent' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Failed to process request' });
  }
};

export const resetPassword = async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    if (decoded.purpose !== 'password_reset') {
      return res.status(400).json({ error: 'Invalid token' });
    }

    // Check if token is still valid in database
    const result = await query(
      'SELECT id FROM users WHERE id = $1 AND reset_token = $2 AND reset_token_expires > NOW()',
      [decoded.userId, token]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Update password and clear reset token
    await query(
      `UPDATE users 
       SET password_hash = $1, 
           reset_token = NULL, 
           reset_token_expires = NULL,
           updated_at = NOW()
       WHERE id = $2`,
      [passwordHash, decoded.userId]
    );

    // Revoke all existing sessions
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
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Password reset failed' });
  }
};