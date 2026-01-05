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
    body('amount').isFloat({ min: 0.01 }),
    body('type').isIn(['income', 'expense']),
    body('date').isISO8601().toDate(),
    body('description').optional().trim(),
    body('categoryId').optional().isString(),
    body('context').isIn(['personal', 'business', 'combined']).default('combined'),
    body('vatAmount').optional().isFloat({ min: 0 }),
    body('receiptUrl').optional().isURL(),
    body('notes').optional().trim()
  ],
  validateRequest,
  createTransaction
);

// GET /api/transactions/summary
transactionRouter.get('/summary',
  [
    query('year').optional().isInt({ min: 2000, max: 2100 }),
    query('month').optional().isInt({ min: 1, max: 12 })
  ],
  validateRequest,
  getTransactionSummary
);

// GET /api/transactions/analytics
transactionRouter.get('/analytics',
  [
    query('year').isInt({ min: 2000, max: 2100 }),
    query('type').optional().isIn(['income', 'expense'])
  ],
  validateRequest,
  getTransactionAnalytics
);

// GET /api/transactions/monthly-breakdown
transactionRouter.get('/monthly-breakdown',
  [query('year').isInt({ min: 2000, max: 2100 })],
  validateRequest,
  getMonthlyBreakdown
);


// GET /api/transactions/:id
transactionRouter.get('/:id',
  [param('id').isUUID()],
  validateRequest,
  getTransaction
);


// PUT /api/transactions/:id
transactionRouter.put('/:id',
  [
    param('id').isUUID(),
    body('amount').optional().isFloat({ min: 0.01 }),
    body('type').optional().isIn(['income', 'expense']),
    body('date').optional().isISO8601().toDate(),
    body('description').optional().trim(),
    body('categoryId').optional().isString(),
    body('context').optional().isIn(['personal', 'business', 'combined'])
  ],
  validateRequest,
  updateTransaction
);


// DELETE /api/transactions/:id (soft delete)
transactionRouter.delete('/:id',
  [param('id').isUUID()],
  validateRequest,
  deleteTransaction
);


export default transactionRouter;


// POST   /api/transactions
// PUT    /api/transactions/:id
// DELETE /api/transactions/:id
// GET    /api/transactions/summary
// GET    /api/transactions/analytics
// GET    /api/transactions/monthly-breakdown
