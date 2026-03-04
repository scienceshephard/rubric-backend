import { query } from '../config/db.js';
import documentService from '../service/document.service.js';

// Helper function to calculate tax
const calculateTax = (businessType, netProfit, totalRevenue) => {
  let taxRate = 0;
  let taxPayable = 0;

  if (businessType === 'sole_proprietor' || businessType === 'partnership') {
    // Personal Income Tax (simplified progressive)
    if (netProfit <= 300000) taxRate = 7;
    else if (netProfit <= 600000) taxRate = 11;
    else if (netProfit <= 1100000) taxRate = 15;
    else if (netProfit <= 1600000) taxRate = 19;
    else taxRate = 24;
  } else if (businessType === 'limited_company') {
    // Company Income Tax
    if (totalRevenue <= 25000000) taxRate = 0;
    else if (totalRevenue <= 100000000) taxRate = 20;
    else taxRate = 30;
  }

  taxPayable = netProfit * (taxRate / 100);
  return { taxRate, taxPayable };
};

// Helper function to get tax summary data (reusable)
const getTaxSummaryData = async (userId, year) => {
  const profileResult = await query(
    'SELECT type, vat_registered FROM business_profiles WHERE user_id = $1',
    [userId]
  );

  if (profileResult.rows.length === 0) {
    throw new Error('Business profile not found. Please complete your business profile first.');
  }

  const businessType = profileResult.rows[0].type;
  const vatRegistered = profileResult.rows[0].vat_registered;

  const financialResult = await query(
    `SELECT 
      SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_revenue,
      SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expenses,
      SUM(CASE WHEN type = 'income' THEN vat_amount ELSE 0 END) as vat_output,
      SUM(CASE WHEN type = 'expense' THEN vat_amount ELSE 0 END) as vat_input
     FROM transactions
     WHERE user_id = $1 
       AND deleted_at IS NULL
       AND EXTRACT(YEAR FROM date) = $2`,
    [userId, year]
  );

  const data = financialResult.rows[0];
  const totalRevenue = parseFloat(data.total_revenue) || 0;
  const totalExpenses = parseFloat(data.total_expenses) || 0;
  const netProfit = totalRevenue - totalExpenses;
  const vatOutput = parseFloat(data.vat_output) || 0;
  const vatInput = parseFloat(data.vat_input) || 0;
  const vatPayable = Math.max(0, vatOutput - vatInput);

  const { taxRate, taxPayable } = calculateTax(businessType, netProfit, totalRevenue);

  return {
    year: parseInt(year),
    businessType,
    vatRegistered,
    financials: {
      totalRevenue,
      totalExpenses,
      netProfit,
      vatOutput,
      vatInput,
      vatPayable
    },
    taxCalculation: {
      taxRate,
      taxPayable,
      taxableIncome: netProfit,
      taxYear: year
    }
  };
};

// Helper function to get income statement data (reusable)
const getIncomeStatementData = async (userId, year) => {
  const incomeResult = await query(
    `SELECT 
      COALESCE(c.name, 'Uncategorized') as category,
      COUNT(t.id) as transaction_count,
      SUM(t.amount) as total_amount
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     WHERE t.user_id = $1 
       AND t.type = 'income'
       AND t.deleted_at IS NULL
       AND EXTRACT(YEAR FROM t.date) = $2
     GROUP BY c.id, c.name
     ORDER BY total_amount DESC`,
    [userId, year]
  );

  const expenseResult = await query(
    `SELECT 
      COALESCE(c.name, 'Uncategorized') as category,
      COUNT(t.id) as transaction_count,
      SUM(t.amount) as total_amount
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     WHERE t.user_id = $1 
       AND t.type = 'expense'
       AND t.deleted_at IS NULL
       AND EXTRACT(YEAR FROM t.date) = $2
     GROUP BY c.id, c.name
     ORDER BY total_amount DESC`,
    [userId, year]
  );

  const monthlyResult = await query(
    `SELECT 
      EXTRACT(MONTH FROM date) as month,
      TO_CHAR(date, 'Month') as month_name,
      SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
      SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses,
      COUNT(*) as transaction_count
     FROM transactions
     WHERE user_id = $1 
       AND deleted_at IS NULL
       AND EXTRACT(YEAR FROM date) = $2
     GROUP BY EXTRACT(MONTH FROM date), TO_CHAR(date, 'Month')
     ORDER BY month`,
    [userId, year]
  );

  const totalsResult = await query(
    `SELECT 
      SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income,
      SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expenses,
      COUNT(*) as total_transactions
     FROM transactions
     WHERE user_id = $1 
       AND deleted_at IS NULL
       AND EXTRACT(YEAR FROM date) = $2`,
    [userId, year]
  );

  const totals = totalsResult.rows[0];
  const netProfit = (parseFloat(totals.total_income) || 0) - (parseFloat(totals.total_expenses) || 0);

  return {
    year: parseInt(year),
    incomeByCategory: incomeResult.rows,
    expensesByCategory: expenseResult.rows,
    monthlyBreakdown: monthlyResult.rows,
    totals: {
      totalIncome: parseFloat(totals.total_income) || 0,
      totalExpenses: parseFloat(totals.total_expenses) || 0,
      netProfit,
      totalTransactions: parseInt(totals.total_transactions) || 0
    }
  };
};

// Helper function to get cash flow data (reusable)
const getCashFlowData = async (userId, year) => {
  const cashFlowResult = await query(
    `SELECT 
      EXTRACT(MONTH FROM date) as month,
      TO_CHAR(date, 'Month') as month_name,
      SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as cash_in,
      SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as cash_out,
      SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) as net_cash_flow
     FROM transactions
     WHERE user_id = $1 
       AND deleted_at IS NULL
       AND EXTRACT(YEAR FROM date) = $2
     GROUP BY EXTRACT(MONTH FROM date), TO_CHAR(date, 'Month')
     ORDER BY month`,
    [userId, year]
  );

  const openingBalance = 0;
  const totalCashIn = cashFlowResult.rows.reduce((sum, row) => sum + parseFloat(row.cash_in), 0);
  const totalCashOut = cashFlowResult.rows.reduce((sum, row) => sum + parseFloat(row.cash_out), 0);
  const closingBalance = openingBalance + totalCashIn - totalCashOut;

  const categoryResult = await query(
    `SELECT 
      COALESCE(c.name, 'Uncategorized') as category,
      t.type,
      SUM(t.amount) as amount,
      COUNT(*) as transaction_count
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     WHERE t.user_id = $1 
       AND t.deleted_at IS NULL
       AND EXTRACT(YEAR FROM t.date) = $2
     GROUP BY c.name, t.type
     ORDER BY t.type, amount DESC`,
    [userId, year]
  );

  return {
    year: parseInt(year),
    monthlyCashFlow: cashFlowResult.rows,
    balances: {
      openingBalance,
      totalCashIn,
      totalCashOut,
      netCashFlow: totalCashIn - totalCashOut,
      closingBalance
    },
    cashFlowByCategory: categoryResult.rows
  };
};

// Public endpoints for getting report data
export const getTaxSummary = async (req, res) => {
  const { year } = req.query;
  const userId = req.user.id;

  try {
    const data = await getTaxSummaryData(userId, year);
    res.json(data);
  } catch (error) {
    console.error('Get tax summary error:', error);
    const statusCode = error.message.includes('Business profile not found') ? 400 : 500;
    res.status(statusCode).json({ error: error.message || 'Failed to generate tax summary' });
  }
};

export const getIncomeStatement = async (req, res) => {
  const { year } = req.query;
  const userId = req.user.id;

  try {
    const data = await getIncomeStatementData(userId, year);
    res.json(data);
  } catch (error) {
    console.error('Get income statement error:', error);
    res.status(500).json({ error: 'Failed to generate income statement' });
  }
};

export const getCashFlowReport = async (req, res) => {
  const { year } = req.query;
  const userId = req.user.id;

  try {
    const data = await getCashFlowData(userId, year);
    res.json(data);
  } catch (error) {
    console.error('Get cash flow report error:', error);
    res.status(500).json({ error: 'Failed to generate cash flow report' });
  }
};

export const getFinancialHealth = async (req, res) => {
  const userId = req.user.id;
  const currentYear = new Date().getFullYear();

  try {
    const currentResult = await query(
      `SELECT 
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses,
        COUNT(*) as transactions
       FROM transactions
       WHERE user_id = $1 
         AND deleted_at IS NULL
         AND EXTRACT(YEAR FROM date) = $2`,
      [userId, currentYear]
    );

    const previousResult = await query(
      `SELECT 
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses
       FROM transactions
       WHERE user_id = $1 
         AND deleted_at IS NULL
         AND EXTRACT(YEAR FROM date) = $2`,
      [userId, currentYear - 1]
    );

    const current = currentResult.rows[0];
    const previous = previousResult.rows[0];

    const currentIncome = parseFloat(current.income) || 0;
    const currentExpenses = parseFloat(current.expenses) || 0;
    const currentNet = currentIncome - currentExpenses;

    const previousIncome = parseFloat(previous.income) || 0;
    const previousExpenses = parseFloat(previous.expenses) || 0;

    const profitMargin = currentIncome > 0 ? (currentNet / currentIncome) * 100 : 0;
    const expenseRatio = currentIncome > 0 ? (currentExpenses / currentIncome) * 100 : 0;
    const incomeGrowth = previousIncome > 0
      ? ((currentIncome - previousIncome) / previousIncome) * 100
      : 0;
    const expenseGrowth = previousExpenses > 0
      ? ((currentExpenses - previousExpenses) / previousExpenses) * 100
      : 0;

    let healthScore = 50;

    if (profitMargin > 20) healthScore += 20;
    else if (profitMargin > 10) healthScore += 10;
    else if (profitMargin > 0) healthScore += 5;

    if (incomeGrowth > 10) healthScore += 15;
    else if (incomeGrowth > 0) healthScore += 5;

    if (expenseRatio < 70) healthScore += 15;
    else if (expenseRatio < 85) healthScore += 5;

    healthScore = Math.min(100, Math.max(0, healthScore));

    let healthStatus = 'healthy';
    if (healthScore < 40) healthStatus = 'poor';
    else if (healthScore < 70) healthStatus = 'moderate';

    const recommendations = [];
    if (profitMargin < 10) {
      recommendations.push('Consider ways to increase profit margins by reducing costs or increasing prices.');
    }
    if (expenseRatio > 80) {
      recommendations.push('Your expenses are high relative to income. Review discretionary spending.');
    }
    if (incomeGrowth < 0) {
      recommendations.push('Revenue is declining. Consider marketing initiatives or new revenue streams.');
    }

    res.json({
      metrics: {
        profitMargin: parseFloat(profitMargin.toFixed(2)),
        expenseRatio: parseFloat(expenseRatio.toFixed(2)),
        incomeGrowth: parseFloat(incomeGrowth.toFixed(2)),
        expenseGrowth: parseFloat(expenseGrowth.toFixed(2)),
        currentIncome,
        currentExpenses,
        currentNet,
        transactionCount: parseInt(current.transactions) || 0
      },
      healthScore: Math.round(healthScore),
      healthStatus,
      recommendations,
      year: currentYear
    });
  } catch (error) {
    console.error('Get financial health error:', error);
    res.status(500).json({ error: 'Failed to assess financial health' });
  }
};

export const getCategoryBreakdown = async (req, res) => {
  const { year, type } = req.query;
  const userId = req.user.id;

  try {
    const result = await query(
      `SELECT 
        c.id,
        COALESCE(c.name, 'Uncategorized') as name,
        c.icon,
        c.color,
        COUNT(t.id) as transaction_count,
        SUM(t.amount) as total_amount,
        AVG(t.amount) as average_amount,
        MIN(t.amount) as min_amount,
        MAX(t.amount) as max_amount,
        CASE 
          WHEN (SELECT SUM(amount) FROM transactions WHERE user_id = $1 AND type = $2 AND deleted_at IS NULL AND EXTRACT(YEAR FROM date) = $3) > 0
          THEN (SUM(t.amount) * 100.0 / (SELECT SUM(amount) FROM transactions WHERE user_id = $1 AND type = $2 AND deleted_at IS NULL AND EXTRACT(YEAR FROM date) = $3))
          ELSE 0
        END as percentage
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = $1 
         AND t.type = $2
         AND t.deleted_at IS NULL
         AND EXTRACT(YEAR FROM t.date) = $3
       GROUP BY c.id, c.name, c.icon, c.color
       ORDER BY total_amount DESC`,
      [userId, type, year]
    );

    const totalResult = await query(
      `SELECT SUM(amount) as total
       FROM transactions
       WHERE user_id = $1 
         AND type = $2
         AND deleted_at IS NULL
         AND EXTRACT(YEAR FROM date) = $3`,
      [userId, type, year]
    );

    const total = parseFloat(totalResult.rows[0]?.total) || 0;

    res.json({
      year: parseInt(year),
      type,
      categories: result.rows,
      summary: {
        totalAmount: total,
        categoryCount: result.rows.length,
        transactionCount: result.rows.reduce((sum, row) => sum + parseInt(row.transaction_count), 0)
      }
    });
  } catch (error) {
    console.error('Get category breakdown error:', error);
    res.status(500).json({ error: 'Failed to generate category breakdown' });
  }
};

// Generate and save report to database
export const generatePDF = async (req, res) => {
  const { type, year, format = 'pdf' } = req.body;
  const userId = req.user.id;
  let reportId = null;

  try {
    // Create report record
    const reportResult = await query(
      `INSERT INTO reports (user_id, type, params, format, year, status)
       VALUES ($1, $2, $3, $4, $5, 'processing')
       RETURNING id`,
      [userId, type, JSON.stringify({ year, format }), format, year]
    );

    reportId = reportResult.rows[0].id;

    // Fetch report data based on type
    let reportData;
    switch (type) {
      case 'tax':
        reportData = await getTaxSummaryData(userId, year);
        break;
      case 'income':
        reportData = await getIncomeStatementData(userId, year);
        break;
      case 'cashflow':
        reportData = await getCashFlowData(userId, year);
        break;
      case 'category':
        // For category report, you might need to pass additional params
        reportData = { message: 'Category report generation pending implementation' };
        break;
      case 'full':
        reportData = {
          tax: await getTaxSummaryData(userId, year),
          income: await getIncomeStatementData(userId, year),
          cashflow: await getCashFlowData(userId, year)
        };
        break;
      default:
        throw new Error('Invalid report type');
    }

    // Generate file URL (in production, you'd actually generate the file here)
    const filename = `${type}-report-${year}-${Date.now()}.${format}`;

    let fileUrl;
    if (format === 'pdf') {
      fileUrl = await documentService.generatePDF(reportData, type, year, filename);
    } else if (format === 'excel') {
      fileUrl = await documentService.generateExcel(reportData, type, year, filename);
    } else if (format === 'word' || format === 'docx') {
      fileUrl = await documentService.generateWord(reportData, type, year, filename);
    } else {
      fileUrl = `/reports/${filename}`;
    }

    // Update report record with file URL
    await query(
      `UPDATE reports 
       SET status = 'completed', file_url = $1, updated_at = NOW()
       WHERE id = $2`,
      [fileUrl, reportId]
    );

    res.json({
      reportId,
      type,
      year,
      format,
      status: 'completed',
      downloadUrl: fileUrl,
      generatedAt: new Date().toISOString(),
      message: 'Report and AI analysis generated successfully.'
    });

  } catch (error) {
    console.error('Generate PDF error:', error);

    // Update report status to failed if report was created
    if (reportId) {
      await query(
        `UPDATE reports 
         SET status = 'failed', error_message = $1, updated_at = NOW()
         WHERE id = $2`,
        [error.message, reportId]
      );
    }

    res.status(500).json({ error: error.message || 'Failed to generate report' });
  }
};

// Get specific report
export const getReport = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const result = await query(
      `SELECT id, type, format, year, status, file_url, error_message, created_at, updated_at
       FROM reports
       WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Report not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get report error:', error);
    res.status(500).json({ error: 'Failed to fetch report' });
  }
};

// Get report history
export const getReportHistory = async (req, res) => {
  const { limit = 20, offset = 0, type, year } = req.query;
  const userId = req.user.id;

  try {
    let sql = `
      SELECT id, type, format, year, status, file_url, created_at
      FROM reports
      WHERE user_id = $1
    `;

    const params = [userId];
    let paramCount = 1;

    if (type) {
      paramCount++;
      sql += ` AND type = $${paramCount}`;
      params.push(type);
    }

    if (year) {
      paramCount++;
      sql += ` AND year = $${paramCount}`;
      params.push(year);
    }

    sql += ` ORDER BY created_at DESC LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await query(sql, params);

    // Get count
    let countSql = 'SELECT COUNT(*) FROM reports WHERE user_id = $1';
    const countParams = [userId];
    let countParamCount = 1;

    if (type) {
      countParamCount++;
      countSql += ` AND type = $${countParamCount}`;
      countParams.push(type);
    }

    if (year) {
      countParamCount++;
      countSql += ` AND year = $${countParamCount}`;
      countParams.push(year);
    }

    const countResult = await query(countSql, countParams);

    res.json({
      reports: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count),
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: (parseInt(offset) + parseInt(limit)) < parseInt(countResult.rows[0].count)
      }
    });
  } catch (error) {
    console.error('Get report history error:', error);
    res.status(500).json({ error: 'Failed to fetch report history' });
  }
};