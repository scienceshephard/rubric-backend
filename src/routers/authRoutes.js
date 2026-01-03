import { Router } from 'express';
import passport from 'passport';
import { body } from 'express-validator';
import { 
  registerUser,
  loginUser,
  logout,
  logoutAll,
  refreshToken,
  googleAuth,
  verifyEmail,
  forgotPassword,
  resetPassword
} from '../controllers/authController.js';
import { protect, verifyRefreshToken } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validation.js';

const authRouter = Router();

// Google OAuth
authRouter.get('/google', passport.authenticate('google', { 
  scope: ['profile', 'email'],
  session: false 
}));

authRouter.get('/api/auth/google/callback', 
  passport.authenticate('google', { session: false }),
  googleAuth
);

// Email registration
authRouter.post('/api/auth/signup',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }),
    body('fullName').optional().trim()
  ],
  validateRequest,
  registerUser
);

// Login
authRouter.post('/api/auth/login',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty()
  ],
  validateRequest,
  loginUser
);

// Token refresh
authRouter.post('/refresh', verifyRefreshToken, refreshToken);

// Logout
authRouter.post('/api/auth/logout', protect, logout);
authRouter.post('/api/auth/logout-all', protect, logoutAll);

// Email verification
authRouter.post('/verify-email/:token', verifyEmail);

// Password reset
authRouter.post('/forgot-password', 
  [body('email').isEmail().normalizeEmail()],
  validateRequest,
  forgotPassword
);

authRouter.post('/reset-password/:token',
  [
    body('password').isLength({ min: 6 }),
    body('confirmPassword').custom((value, { req }) => value === req.body.password)
  ],
  validateRequest,
  resetPassword
);

// Get current user
authRouter.get('/me', protect, (req, res) => {
  res.json({ user: req.user });
});

export default authRouter;