
import { Router } from 'express';
import { calculateTaxLiability } from '../controllers/taxController.js';
import { protect } from '../middleware/auth.middleware.js';

const taxRouter = Router();

// Protect all tax routes
taxRouter.use(protect);

taxRouter.post('/calculate', calculateTaxLiability);

export default taxRouter;
