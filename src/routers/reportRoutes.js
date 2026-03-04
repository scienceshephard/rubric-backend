import { Router } from 'express';
import { query, body, param } from 'express-validator';
import {
  getTaxSummary,
  getIncomeStatement,
  getCashFlowReport,
  generatePDF,
  getFinancialHealth,
  getCategoryBreakdown,
  getReport,
  getReportHistory
} from '../controllers/reportController.js';
import { protect } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validation.js';

const reportRouter = Router();

// All routes require authentication
reportRouter.use(protect);

// GET /api/reports/tax-summary
reportRouter.get('/tax-summary',
  [query('year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100')],
  validateRequest,
  getTaxSummary
);

// GET /api/reports/income-statement
reportRouter.get('/income-statement',
  [query('year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100')],
  validateRequest,
  getIncomeStatement
);

// GET /api/reports/cash-flow
reportRouter.get('/cash-flow',
  [query('year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100')],
  validateRequest,
  getCashFlowReport
);

// GET /api/reports/health
reportRouter.get('/health', getFinancialHealth);

// GET /api/reports/categories
reportRouter.get('/categories',
  [
    query('year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100'),
    query('type').isIn(['income', 'expense']).withMessage('Type must be income or expense')
  ],
  validateRequest,
  getCategoryBreakdown
);

// GET /api/reports/history - Get user's report generation history
reportRouter.get('/history',
  [
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be >= 0'),
    query('type').optional().isIn(['tax', 'income', 'cashflow', 'full', 'category']).withMessage('Invalid report type'),
    query('year').optional().isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100')
  ],
  validateRequest,
  getReportHistory
);

// POST /api/reports/generate - Generate and save a report
reportRouter.post('/generate',
  [
    body('type').isIn(['tax', 'income', 'cashflow', 'full', 'category']).withMessage('Invalid report type'),
    body('year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100'),
    body('format').optional().isIn(['pdf', 'excel', 'csv', 'word']).withMessage('Format must be pdf, excel, csv, or word')
  ],
  validateRequest,
  generatePDF
);

// GET /api/reports/:id - Get specific report status and details
reportRouter.get('/:id',
  [param('id').isUUID().withMessage('Invalid report ID')],
  validateRequest,
  getReport
);

export default reportRouter;