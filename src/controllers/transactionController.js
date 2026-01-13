import { query } from '../config/db.js';

export const getTransactions = async (req, res) => {
  const {
    year,
    month,
    type,
    context,
    category,
    limit = 50,
    offset = 0
  } = req.query;
  const userId = req.user.id;

  try {
    let sql = `
      SELECT 
        t.id,
        t.date,
        t.amount,
        t.type,
        t.context,
        t.description,
        t.category_id,
        t.vat_amount,
        t.receipt_url,
        t.notes,
        t.tax_deductible,
        t.invoice_number,
        t.created_at,
        t.updated_at,
        COALESCE(c.name, 'Uncategorized') as category_name,
        c.icon as category_icon
      FROM transactions t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = $1 AND t.deleted_at IS NULL
    `;

    const params = [userId];
    let paramCount = 1;

    if (year) {
      paramCount++;
      sql += ` AND EXTRACT(YEAR FROM t.date) = $${paramCount}`;
      params.push(year);
    }

    if (month) {
      paramCount++;
      sql += ` AND EXTRACT(MONTH FROM t.date) = $${paramCount}`;
      params.push(month);
    }

    if (type) {
      paramCount++;
      sql += ` AND t.type = $${paramCount}`;
      params.push(type);
    }

    if (context && context !== 'combined') {
      paramCount++;
      sql += ` AND t.context = $${paramCount}`;
      params.push(context);
    }

    if (category) {
      paramCount++;
      sql += ` AND t.category_id = $${paramCount}`;
      params.push(category);
    }

    sql += ` ORDER BY t.date DESC, t.created_at DESC LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await query(sql, params);

    // Get total count for pagination
    let countSql = `
      SELECT COUNT(*) 
      FROM transactions t
      WHERE t.user_id = $1 AND t.deleted_at IS NULL
    `;

    const countParams = [userId];
    let countParamCount = 1;

    if (year) {
      countParamCount++;
      countSql += ` AND EXTRACT(YEAR FROM t.date) = $${countParamCount}`;
      countParams.push(year);
    }

    if (month) {
      countParamCount++;
      countSql += ` AND EXTRACT(MONTH FROM t.date) = $${countParamCount}`;
      countParams.push(month);
    }

    if (type) {
      countParamCount++;
      countSql += ` AND t.type = $${countParamCount}`;
      countParams.push(type);
    }

    if (context && context !== 'combined') {
      countParamCount++;
      countSql += ` AND t.context = $${countParamCount}`;
      countParams.push(context);
    }

    if (category) {
      countParamCount++;
      countSql += ` AND t.category_id = $${countParamCount}`;
      countParams.push(category);
    }

    const countResult = await query(countSql, countParams);
    const total = parseInt(countResult.rows[0].count);

    res.json({
      transactions: result.rows,
      pagination: {
        total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: (parseInt(offset) + parseInt(limit)) < total
      }
    });
  } catch (error) {
    console.error('Get transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
};

export const getTransaction = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const result = await query(
      `SELECT 
        t.*,
        COALESCE(c.name, 'Uncategorized') as category_name,
        c.icon as category_icon
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.id = $1 AND t.user_id = $2 AND t.deleted_at IS NULL`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get transaction error:', error);
    res.status(500).json({ error: 'Failed to fetch transaction' });
  }
};

export const createTransaction = async (req, res) => {
  const userId = req.user.id;
  const {
    amount,
    type,
    date,
    description,
    categoryId,
    context = 'combined',
    vatAmount = 0,
    receiptUrl,
    notes,
    taxDeductible = false,
    invoiceNumber
  } = req.body;

  try {
    const result = await query(
      `INSERT INTO transactions (
        user_id, amount, type, date, description, 
        category_id, context, vat_amount, receipt_url, notes,
        tax_deductible, invoice_number
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      [
        userId, amount, type, date, description,
        categoryId, context, vatAmount, receiptUrl, notes,
        taxDeductible, invoiceNumber
      ]
    );

    // Fetch with category info
    const transactionWithCategory = await query(
      `SELECT 
        t.*,
        COALESCE(c.name, 'Uncategorized') as category_name,
        c.icon as category_icon
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.id = $1`,
      [result.rows[0].id]
    );

    res.status(201).json(transactionWithCategory.rows[0]);
  } catch (error) {
    console.error('Create transaction error:', error);
    res.status(500).json({ error: 'Failed to create transaction' });
  }
};

export const updateTransaction = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const updates = req.body;

  try {
    const checkResult = await query(
      'SELECT id FROM transactions WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [id, userId]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    // Map camelCase to snake_case
    const fieldMap = {
      'amount': 'amount',
      'type': 'type',
      'date': 'date',
      'description': 'description',
      'categoryId': 'category_id',
      'context': 'context',
      'vatAmount': 'vat_amount',
      'receiptUrl': 'receipt_url',
      'notes': 'notes',
      'taxDeductible': 'tax_deductible',
      'invoiceNumber': 'invoice_number'
    };

    const updateFields = [];
    const values = [];
    let paramCount = 1;

    Object.keys(updates).forEach((key) => {
      if (fieldMap[key]) {
        updateFields.push(`${fieldMap[key]} = $${paramCount}`);
        values.push(updates[key]);
        paramCount++;
      }
    });

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updateFields.push(`updated_at = NOW()`);
    values.push(id, userId);

    const sql = `
      UPDATE transactions 
      SET ${updateFields.join(', ')} 
      WHERE id = $${paramCount} AND user_id = $${paramCount + 1}
      RETURNING *
    `;

    const result = await query(sql, values);

    // Fetch with category info
    const transactionWithCategory = await query(
      `SELECT 
        t.*,
        COALESCE(c.name, 'Uncategorized') as category_name,
        c.icon as category_icon
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.id = $1`,
      [result.rows[0].id]
    );

    res.json(transactionWithCategory.rows[0]);
  } catch (error) {
    console.error('Update transaction error:', error);
    res.status(500).json({ error: 'Failed to update transaction' });
  }
};

export const deleteTransaction = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const result = await query(
      `UPDATE transactions 
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING id`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    console.error('Delete transaction error:', error);
    res.status(500).json({ error: 'Failed to delete transaction' });
  }
};

export const getTransactionSummary = async (req, res) => {
  const { year, month } = req.query;
  const userId = req.user.id;

  try {
    let sql = `
      SELECT 
        type,
        context,
        COUNT(*) as count,
        SUM(amount) as total_amount,
        SUM(vat_amount) as total_vat
      FROM transactions
      WHERE user_id = $1 AND deleted_at IS NULL
    `;

    const params = [userId];
    let paramCount = 1;

    if (year) {
      paramCount++;
      sql += ` AND EXTRACT(YEAR FROM date) = $${paramCount}`;
      params.push(year);
    }

    if (month) {
      paramCount++;
      sql += ` AND EXTRACT(MONTH FROM date) = $${paramCount}`;
      params.push(month);
    }

    sql += ` GROUP BY type, context`;

    const result = await query(sql, params);

    let totalIncome = 0;
    let totalExpense = 0;
    let totalVAT = 0;

    result.rows.forEach(row => {
      if (row.type === 'income') {
        totalIncome += parseFloat(row.total_amount);
      } else {
        totalExpense += parseFloat(row.total_amount);
      }
      totalVAT += parseFloat(row.total_vat);
    });

    const netProfit = totalIncome - totalExpense;

    res.json({
      summary: result.rows,
      totals: {
        totalIncome,
        totalExpense,
        netProfit,
        totalVAT,
        transactionCount: result.rows.reduce((sum, row) => sum + parseInt(row.count), 0)
      }
    });
  } catch (error) {
    console.error('Get summary error:', error);
    res.status(500).json({ error: 'Failed to fetch summary' });
  }
};

export const getTransactionAnalytics = async (req, res) => {
  const { year, type = 'expense' } = req.query;
  const userId = req.user.id;

  try {
    const categorySql = `
      SELECT
        c.id,
        COALESCE(c.name, 'Uncategorized') as name,
        c.icon,
        COUNT(t.id) as transaction_count,
        SUM(t.amount) as total_amount,
        AVG(t.amount) as average_amount
      FROM transactions t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = $1 
        AND t.type = $2 
        AND t.deleted_at IS NULL
        ${year ? 'AND EXTRACT(YEAR FROM t.date) = $3' : ''}
      GROUP BY c.id, c.name, c.icon
      ORDER BY total_amount DESC
    `;

    const categoryParams = [userId, type];
    if (year) categoryParams.push(year);

    const categoryResult = await query(categorySql, categoryParams);

    const monthlySql = `
      SELECT 
        EXTRACT(YEAR FROM date) as year,
        EXTRACT(MONTH FROM date) as month,
        type,
        COUNT(*) as count,
        SUM(amount) as total
      FROM transactions
      WHERE user_id = $1 
        AND deleted_at IS NULL
        ${year ? 'AND EXTRACT(YEAR FROM date) = $2' : ''}
      GROUP BY EXTRACT(YEAR FROM date), EXTRACT(MONTH FROM date), type
      ORDER BY year, month
    `;

    const monthlyParams = [userId];
    if (year) monthlyParams.push(year);

    const monthlyResult = await query(monthlySql, monthlyParams);

    res.json({
      categoryBreakdown: categoryResult.rows,
      monthlyTrend: monthlyResult.rows,
      totalAmount: categoryResult.rows.reduce((sum, row) => sum + parseFloat(row.total_amount), 0),
      totalTransactions: categoryResult.rows.reduce((sum, row) => sum + parseInt(row.transaction_count), 0)
    });
  } catch (error) {
    console.error('Get analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
};

export const getMonthlyBreakdown = async (req, res) => {
  const { year } = req.query;
  const userId = req.user.id;

  try {
    const sql = `
      SELECT 
        EXTRACT(YEAR FROM date) as year,
        EXTRACT(MONTH FROM date) as month,
        TO_CHAR(date, 'Month') as month_name,
        COUNT(*) as transaction_count,
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expense,
        SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) as net_profit
      FROM transactions
      WHERE user_id = $1 
        AND deleted_at IS NULL
        ${year ? 'AND EXTRACT(YEAR FROM date) = $2' : ''}
      GROUP BY EXTRACT(YEAR FROM date), EXTRACT(MONTH FROM date), TO_CHAR(date, 'Month')
      ORDER BY year, month
    `;

    const params = [userId];
    if (year) params.push(year);

    const result = await query(sql, params);

    const yearlyTotals = {
      totalIncome: result.rows.reduce((sum, row) => sum + parseFloat(row.total_income), 0),
      totalExpense: result.rows.reduce((sum, row) => sum + parseFloat(row.total_expense), 0),
      netProfit: result.rows.reduce((sum, row) => sum + parseFloat(row.net_profit), 0),
      transactionCount: result.rows.reduce((sum, row) => sum + parseInt(row.transaction_count), 0)
    };

    res.json({
      monthlyData: result.rows,
      yearlyTotals
    });
  } catch (error) {
    console.error('Get monthly breakdown error:', error);
    res.status(500).json({ error: 'Failed to fetch monthly breakdown' });
  }
};