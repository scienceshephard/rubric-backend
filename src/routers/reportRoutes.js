import { Router } from 'express';
import { query, body } from 'express-validator';
import { 
  getTaxSummary,
  getIncomeStatement,
  getCashFlowReport,
  generatePDF,
  getFinancialHealth,
  getCategoryBreakdown
} from '../controllers/reportController.js';
import { protect } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validation.js';

const reportRouter = Router();

reportRouter.use(protect);

// GET /api/reports/tax-summary
reportRouter.get('/tax-summary',
  [query('year').isInt({ min: 2000, max: 2100 })],
  validateRequest,
  getTaxSummary
);

// GET /api/reports/income-statement
reportRouter.get('/income-statement',
  [query('year').isInt({ min: 2000, max: 2100 })],
  validateRequest,
  getIncomeStatement
);

// GET /api/reports/cash-flow
reportRouter.get('/cash-flow',
  [query('year').isInt({ min: 2000, max: 2100 })],
  validateRequest,
  getCashFlowReport
);

// GET /api/reports/health
reportRouter.get('/health', getFinancialHealth);

// GET /api/reports/categories
reportRouter.get('/categories',
  [
    query('year').isInt({ min: 2000, max: 2100 }),
    query('type').isIn(['income', 'expense'])
  ],
  validateRequest,
  getCategoryBreakdown
);

// POST /api/reports/generate-pdf
reportRouter.post('/generate-pdf',
  [
    body('type').isIn(['tax', 'income', 'cashflow', 'full']),
    body('year').isInt({ min: 2000, max: 2100 }),
    body('format').optional().isIn(['pdf', 'excel', 'csv'])
  ],
  validateRequest,
  generatePDF
);

export default reportRouter;