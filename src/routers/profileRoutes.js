import { Router } from 'express';
import { body } from 'express-validator';
import { 
  getProfile,
  updateProfile,
  createProfile
} from '../controllers/profileController.js';
import { protect } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validation.js';

const profileRouter = Router();

profileRouter.use(protect);

// GET /api/profile
profileRouter.get('/', getProfile);

// POST /api/profile (create or update)
profileRouter.post('/',
  [
    body('name').optional().trim(),
    body('type').optional().isIn(['sole_proprietor', 'partnership', 'limited_company']),
    body('vatRegistered').optional().isBoolean(),
    body('vatNumber').optional().trim(),
    body('fiscalYearStart').optional().matches(/^\d{2}-\d{2}$/),
    body('currency').optional().isLength({ min: 3, max: 3 }),
    body('address').optional().trim(),
    body('phone').optional().trim()
  ],
  validateRequest,
  updateProfile
);

export default profileRouter;