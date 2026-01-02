import { query } from '../config/database.js';

// Helper function to calculate tax
const calculateTax = (businessType, netProfit, totalRevenue) => {
  // Simplified tax calculation for Nigeria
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

export const getTaxSummary = async (req, res) => {
  const { year } = req.query;
  const userId = req.user.id;

  try {
    // Get user's business profile
    const profileResult = await query(
      'SELECT type, vat_registered FROM business_profiles WHERE user_id = $1',
      [userId]
    );

    if (profileResult.rows.length === 0) {
      return res.status(400).json({ error: 'Business profile not found' });
    }

    const businessType = profileResult.rows[0].type;
    const vatRegistered = profileResult.rows[0].vat_registered;

    // Get financial data for the year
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

    // Calculate tax
    const { taxRate, taxPayable } = calculateTax(businessType, netProfit, totalRevenue);

    res.json({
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
    });
  } catch (error) {
    console.error('Get tax summary error:', error);
    res.status(500).json({ error: 'Failed to generate tax summary' });
  }
};

export const getIncomeStatement = async (req, res) => {
  const { year } = req.query;
  const userId = req.user.id;

  try {
    // Income by category
    const incomeResult = await query(
      `SELECT 
        c.name as category,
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

    // Expenses by category
    const expenseResult = await query(
      `SELECT 
        c.name as category,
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

    // Monthly breakdown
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

    // Totals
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

    res.json({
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
    });
  } catch (error) {
    console.error('Get income statement error:', error);
    res.status(500).json({ error: 'Failed to generate income statement' });
  }
};

export const getCashFlowReport = async (req, res) => {
  const { year } = req.query;
  const userId = req.user.id;

  try {
    // Cash flow by month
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

    // Opening and closing balances (simplified)
    const openingBalance = 0; // In real app, this would come from previous period
    const totalCashIn = cashFlowResult.rows.reduce((sum, row) => sum + parseFloat(row.cash_in), 0);
    const totalCashOut = cashFlowResult.rows.reduce((sum, row) => sum + parseFloat(row.cash_out), 0);
    const closingBalance = openingBalance + totalCashIn - totalCashOut;

    // Cash flow by category
    const categoryResult = await query(
      `SELECT 
        c.name as category,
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

    res.json({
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
    });
  } catch (error) {
    console.error('Get cash flow report error:', error);
    res.status(500).json({ error: 'Failed to generate cash flow report' });
  }
};

export const getFinancialHealth = async (req, res) => {
  const userId = req.user.id;
  const currentYear = new Date().getFullYear();

  try {
    // Get current year data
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

    // Get previous year data for comparison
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

    // Calculate metrics
    const profitMargin = currentIncome > 0 ? (currentNet / currentIncome) * 100 : 0;
    const expenseRatio = currentIncome > 0 ? (currentExpenses / currentIncome) * 100 : 0;
    const incomeGrowth = previousIncome > 0 
      ? ((currentIncome - previousIncome) / previousIncome) * 100 
      : 0;
    const expenseGrowth = previousExpenses > 0 
      ? ((currentExpenses - previousExpenses) / previousExpenses) * 100 
      : 0;

    // Health score (simplified)
    let healthScore = 50; // Base score

    // Adjust based on metrics
    if (profitMargin > 20) healthScore += 20;
    else if (profitMargin > 10) healthScore += 10;
    else if (profitMargin > 0) healthScore += 5;

    if (incomeGrowth > 10) healthScore += 15;
    else if (incomeGrowth > 0) healthScore += 5;

    if (expenseRatio < 70) healthScore += 15;
    else if (expenseRatio < 85) healthScore += 5;

    // Cap at 100
    healthScore = Math.min(100, Math.max(0, healthScore));

    // Determine health status
    let healthStatus = 'healthy';
    if (healthScore < 40) healthStatus = 'poor';
    else if (healthScore < 70) healthStatus = 'moderate';

    // Recommendations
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
        c.name,
        c.icon,
        c.color,
        COUNT(t.id) as transaction_count,
        SUM(t.amount) as total_amount,
        AVG(t.amount) as average_amount,
        MIN(t.amount) as min_amount,
        MAX(t.amount) as max_amount,
        (SUM(t.amount) * 100.0 / (
          SELECT SUM(amount) 
          FROM transactions 
          WHERE user_id = $1 
            AND type = $2 
            AND deleted_at IS NULL
            AND EXTRACT(YEAR FROM date) = $3
        )) as percentage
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

    // Total for the type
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

export const generatePDF = async (req, res) => {
  const { reportType, year, format = 'pdf' } = req.body;
  const userId = req.user.id;

  try {
    // Mock PDF generation
    // In real app, use libraries like pdfkit, puppeteer, or html-pdf
    
    const reportData = {
      reportType,
      year,
      generatedAt: new Date().toISOString(),
      user: req.user.email,
      message: 'PDF generation would be implemented here with a proper PDF library.'
    };

    if (format === 'excel') {
      res.json({
        ...reportData,
        format: 'excel',
        downloadUrl: `/api/reports/download/${Date.now()}.xlsx`
      });
    } else if (format === 'csv') {
      res.json({
        ...reportData,
        format: 'csv',
        downloadUrl: `/api/reports/download/${Date.now()}.csv`
      });
    } else {
      res.json({
        ...reportData,
        format: 'pdf',
        downloadUrl: `/api/reports/download/${Date.now()}.pdf`
      });
    }
  } catch (error) {
    console.error('Generate PDF error:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
};