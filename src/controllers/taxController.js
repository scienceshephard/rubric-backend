
import { calculateTax, calculatePersonalIncomeTax, calculateCompanyIncomeTax } from '../service/tax.service.js';

export const calculateTaxLiability = async (req, res) => {
  try {
    const { businessType, netProfit, grossIncome, ...inputs } = req.body;

    if (netProfit === undefined || grossIncome === undefined) {
      return res.status(400).json({ error: 'Net profit and gross income are required' });
    }

    const result = calculateTax(businessType || 'sole_proprietorship', Number(netProfit), Number(grossIncome), inputs);
    
    res.json(result);
  } catch (error) {
    console.error('Tax calculation error:', error);
    res.status(500).json({ error: 'Failed to calculate tax' });
  }
};

export const getTaxBreakdown = async (req, res) => {
  // Can be extended to provide more detailed analysis if needed
  // For now, reuses the main calculation
  return calculateTaxLiability(req, res);
};
