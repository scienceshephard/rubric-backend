import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { 
  getTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getTransactionSummary,
  getTransactionAnalytics,
  getMonthlyBreakdown
} from '../controllers/transactionController.js';
import { protect } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validation.js';

const transactionRouter = Router();

// All routes require authentication
transactionRouter.use(protect);

// GET /api/transactions
transactionRouter.get('/',
  [
    query('year').optional().isInt({ min: 2000, max: 2100 }),
    query('month').optional().isInt({ min: 1, max: 12 }),
    query('type').optional().isIn(['income', 'expense']),
    query('context').optional().isIn(['personal', 'business', 'combined']),
    query('category').optional().isString(),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('offset').optional().isInt({ min: 0 })
  ],
  validateRequest,
  getTransactions
);

// POST /api/transactions
transactionRouter.post('/',
  [
    body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
    body('type').isIn(['income', 'expense']).withMessage('Type must be income or expense'),
    body('date').isISO8601().toDate().withMessage('Date must be valid ISO8601 date'),
    body('description').optional().trim(),
    body('categoryId').optional().isString(),
    body('context').isIn(['personal', 'business', 'combined']).withMessage('Context must be personal, business, or combined'),
    body('vatAmount').optional().isFloat({ min: 0 }).withMessage('VAT amount must be >= 0'),
    body('receiptUrl').optional().isURL().withMessage('Receipt URL must be valid'),
    body('notes').optional().trim(),
    body('taxDeductible').optional().isBoolean().withMessage('Tax deductible must be boolean'),
    body('invoiceNumber').optional().trim().isLength({ max: 100 }).withMessage('Invoice number must be max 100 characters')
  ],
  validateRequest,
  createTransaction
);

// GET /api/transactions/summary (must come before /:id)
transactionRouter.get('/summary',
  [
    query('year').optional().isInt({ min: 2000, max: 2100 }),
    query('month').optional().isInt({ min: 1, max: 12 })
  ],
  validateRequest,
  getTransactionSummary
);

// GET /api/transactions/analytics (must come before /:id)
transactionRouter.get('/analytics',
  [
    query('year').optional().isInt({ min: 2000, max: 2100 }),
    query('type').optional().isIn(['income', 'expense'])
  ],
  validateRequest,
  getTransactionAnalytics
);

// GET /api/transactions/monthly-breakdown (must come before /:id)
transactionRouter.get('/monthly-breakdown',
  [query('year').optional().isInt({ min: 2000, max: 2100 })],
  validateRequest,
  getMonthlyBreakdown
);

// GET /api/transactions/:id
transactionRouter.get('/:id',
  [param('id').isUUID().withMessage('Invalid transaction ID')],
  validateRequest,
  getTransaction
);

// PUT /api/transactions/:id
transactionRouter.put('/:id',
  [
    param('id').isUUID().withMessage('Invalid transaction ID'),
    body('amount').optional().isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
    body('type').optional().isIn(['income', 'expense']).withMessage('Type must be income or expense'),
    body('date').optional().isISO8601().toDate().withMessage('Date must be valid ISO8601 date'),
    body('description').optional().trim(),
    body('categoryId').optional().isString(),
    body('context').optional().isIn(['personal', 'business', 'combined']).withMessage('Context must be personal, business, or combined'),
    body('vatAmount').optional().isFloat({ min: 0 }).withMessage('VAT amount must be >= 0'),
    body('receiptUrl').optional().isURL().withMessage('Receipt URL must be valid'),
    body('notes').optional().trim(),
    body('taxDeductible').optional().isBoolean().withMessage('Tax deductible must be boolean'),
    body('invoiceNumber').optional().trim().isLength({ max: 100 }).withMessage('Invoice number must be max 100 characters')
  ],
  validateRequest,
  updateTransaction
);

// DELETE /api/transactions/:id (soft delete)
transactionRouter.delete('/:id',
  [param('id').isUUID().withMessage('Invalid transaction ID')],
  validateRequest,
  deleteTransaction
);

export default transactionRouter;