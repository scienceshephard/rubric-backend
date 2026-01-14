
export const TAX_KNOWLEDGE_2026 = `
## Nigerian Tax Law 2026 Reform - Complete Reference

### 1. Personal Income Tax (PIT) - For Individuals

**Tax Bands (Effective January 1, 2026):**
| Annual Taxable Income (₦) | Rate |
|---------------------------|------|
| 0 – 800,000 | 0% (Tax-Free) |
| 800,001 – 3,000,000 | 15% |
| 3,000,001 – 12,000,000 | 18% |
| 12,000,001 – 25,000,000 | 21% |
| 25,000,001 – 50,000,000 | 23% |
| Above 50,000,000 | 25% |

**Key Point:** The first ₦800,000 is completely TAX-FREE.

**Allowable Reliefs/Deductions:**
- Pension contributions: 8% of gross income
- NHF (National Housing Fund) contributions
- Life assurance premiums (capped)
- Rent relief: 20% of gross income (capped at ₦500,000)

**PIT Calculation Steps:**
1. Start with annual gross income
2. Subtract allowable reliefs (pension, NHF, rent relief, etc.)
3. Apply progressive tax rates to each bracket
4. Sum up tax from all brackets = Total PIT liability

**Example:** 
Employee earning ₦6,000,000 annually:
- Rent relief: min(₦6M × 20%, ₦500K) = ₦500,000
- Pension: ₦6M × 8% = ₦480,000
- Taxable income: ₦6,000,000 - ₦980,000 = ₦5,020,000
- Tax calculation:
  - First ₦800,000: 0% = ₦0
  - ₦800,001 to ₦3,000,000 (₦2,200,000): 15% = ₦330,000
  - ₦3,000,001 to ₦5,020,000 (₦2,020,000): 18% = ₦363,600
  - Total PIT: ₦693,600

### 2. Corporate Income Tax (CIT) - For Companies

**Rate Structure (2026 Nigeria Tax Law):**

| Company Size | Gross Turnover | CIT Rate |
|--------------|----------------|----------|
| Small | ≤ ₦25,000,000 | 0% |
| Medium | > ₦25,000,000 but < ₦100,000,000 | 20% |
| Large | ≥ ₦100,000,000 | 30% |

**Key Points:**
- Classification is based on **gross turnover only**
- Small companies (turnover ≤ ₦25M) pay **ZERO tax**
- Medium companies pay 20% on taxable profits
- Large companies pay 30% on taxable profits

**Development Levy:** 4% on assessable profits (for medium and large companies only)
This replaces Tertiary Education Tax and Police Trust Fund Levy.

**Capital Gains Tax (CGT):** 30% on realized capital gains

**CIT Calculation Steps:**
1. Start with accounting profit before tax
2. Make statutory adjustments (disallowed expenses, capital allowances)
3. Determine company size based on gross turnover
4. Apply appropriate rate (0%, 20%, or 30%)
5. Calculate development levy if applicable (4% for non-small)
6. Add CGT on any capital gains (30%)

**Example - Medium Company (₦50M turnover, ₦10M profit):**
- CIT: ₦10,000,000 × 20% = ₦2,000,000
- Dev Levy: ₦10,000,000 × 4% = ₦400,000
- Total Tax: ₦2,400,000

**Global Minimum Tax:** 15% effective tax rate applies to multinationals with turnover above thresholds (OECD alignment).

### 3. Value Added Tax (VAT)

**Standard Rate:** 7.5%

**Zero-Rated (0%):**
- Non-oil exports
- Goods/services for diplomatic missions

**Exempt (No VAT):**
- Basic food items
- Educational services and materials
- Health and medical services
- Pharmaceuticals
- Books

**VAT Calculation:**
- Output VAT: Collected on sales (7.5% of taxable supplies)
- Input VAT: Paid on purchases (claimable as credit)
- Net VAT Payable: Output VAT - Input VAT

### 4. Withholding Tax (WHT)

Deducted at source on payments:
- Rent: 10%
- Professional fees: 10%
- Dividends: 10%
- Interest: 10% (new rule for short-term securities from financial institutions)
- Government bonds: Exempt

WHT is creditable against final tax liability.

### 5. Tax Administration

- **Nigeria Revenue Service (NRS):** Replaced FIRS for administration
- **PAYE:** Employers must deduct and remit monthly
- **Filing Deadlines:** 
  - Companies: Within 6 months of accounting year-end
  - Individuals: March 31 annually

### Summary of 2026 Key Changes
1. PIT tax-free threshold raised to ₦800,000
2. CIT reduced from 30% to 25% for large companies
3. Small company exemption threshold raised to ₦100M turnover
4. Development levy unified at 4%
5. Minimum tax abolished for most cases
6. Global minimum tax of 15% for multinationals
`;

export const getTaxAdvicePrompt = (context, contextData) => {
  if (!context) return '';

  let enhancement = '\n\n## Current User Context\n';

  if (context === 'tax' && contextData) {
    enhancement += `
The user is viewing their Tax Summary page with the following data:
- Business Type: ${contextData.businessType || 'Not specified'}
- Selected Year: ${contextData.year || new Date().getFullYear()}
- Gross Income: ₦${contextData.grossIncome?.toLocaleString() || 0}
- Allowable Expenses: ₦${contextData.allowableExpenses?.toLocaleString() || 0}
- Net Profit: ₦${contextData.netProfit?.toLocaleString() || 0}
- Taxable Income: ₦${contextData.taxableIncome?.toLocaleString() || 0}
- Tax Payable: ₦${contextData.taxPayable?.toLocaleString() || 0}
- Tax Bracket: ${contextData.taxBracket || 'N/A'}
- Effective Tax Rate: ${contextData.taxRate || 0}%
- Reliefs Applied: ₦${contextData.reliefs?.toLocaleString() || 0}
${contextData.vatRegistered ? `- VAT Registered: Yes
- VAT Payable: ₦${contextData.vatPayable?.toLocaleString() || 0}` : '- VAT Registered: No'}

Use this data to provide personalized tax advice. Reference their specific numbers when explaining calculations.
`;
  } else if (context === 'reports' && contextData) {
    enhancement += `
The user is viewing their Financial Reports page with the following data:
- Report Type: ${contextData.reportType || 'Combined'}
- Selected Year: ${contextData.year || new Date().getFullYear()}
- Total Revenue: ₦${contextData.totalRevenue?.toLocaleString() || 0}
- Total Expenses: ₦${contextData.totalExpenses?.toLocaleString() || 0}
- Net Profit: ₦${contextData.netProfit?.toLocaleString() || 0}
- VAT Output: ₦${contextData.vatOutput?.toLocaleString() || 0}
- VAT Input: ₦${contextData.vatInput?.toLocaleString() || 0}
- VAT Payable: ₦${contextData.vatPayable?.toLocaleString() || 0}
- Transaction Count: ${contextData.transactionCount || 0}
${contextData.topExpenseCategory ? `- Top Expense Category: ${contextData.topExpenseCategory}` : ''}
${contextData.topIncomeCategory ? `- Top Income Category: ${contextData.topIncomeCategory}` : ''}

Use this data to provide personalized financial insights and recommendations. Reference their specific metrics when analyzing trends or suggesting improvements.
`;
  }

  return enhancement;
};

// ============================================
// Nigerian Tax Rates (2026 Reform)
// ============================================

const VAT_RATE = 0.075; // 7.5%

const PIT_BRACKETS_2026 = [
  { min: 0, max: 800_000, rate: 0 },              // 0% - Tax Free
  { min: 800_000, max: 3_000_000, rate: 0.15 },   // 15%
  { min: 3_000_000, max: 12_000_000, rate: 0.18 }, // 18%
  { min: 12_000_000, max: 25_000_000, rate: 0.21 }, // 21%
  { min: 25_000_000, max: 50_000_000, rate: 0.23 }, // 23%
  { min: 50_000_000, max: Infinity, rate: 0.25 },  // 25%
];

const CIT_BRACKETS_2026 = {
  small: {
    turnoverThreshold: 25_000_000, // ≤ ₦25M turnover
    rate: 0
  },
  medium: {
    turnoverThreshold: 100_000_000, // > ₦25M but < ₦100M turnover
    rate: 0.20 // 20%
  },
  large: { rate: 0.30 }, // ≥ ₦100M = 30%
};

const RELIEFS = {
  rentRelief: 0.20, // 20% of gross income
  rentReliefCap: 500_000, // Max ₦500,000
  pensionContribution: 0.08, // 8% of gross income (standard)
};

const DEVELOPMENT_LEVY_RATE = 0.04; // 4%
const CAPITAL_GAINS_TAX_RATE = 0.30; // 30%
const GLOBAL_MINIMUM_TAX_RATE = 0.15; // 15% for multinationals

// ============================================
// Calculation Logic
// ============================================

export const calculatePersonalIncomeTax = (netProfit, grossIncome, inputs = {}) => {
  const pensionContribution = inputs.pensionContribution ?? (grossIncome * RELIEFS.pensionContribution);
  const nhfContribution = inputs.nhfContribution ?? 0;
  const lifeAssurance = inputs.lifeAssurance ?? 0;
  const payeWithheld = inputs.payeWithheld ?? 0;

  const rentReliefAllowed = Math.min(grossIncome * RELIEFS.rentRelief, RELIEFS.rentReliefCap);
  const totalReliefs = pensionContribution + nhfContribution + lifeAssurance + rentReliefAllowed;

  const taxableIncome = Math.max(grossIncome - totalReliefs, 0);

  let annualTax = 0;
  let remainingIncome = taxableIncome;

  for (const bracket of PIT_BRACKETS_2026) {
    if (remainingIncome <= 0) break;
    const bandWidth = bracket.max - bracket.min;
    const taxableBandAmount = Math.min(Math.max(remainingIncome, 0), bandWidth);
    annualTax += taxableBandAmount * bracket.rate;
    remainingIncome -= taxableBandAmount;
  }

  const netPITPayable = Math.max(annualTax - payeWithheld, 0);
  const effectiveRate = taxableIncome > 0 ? (annualTax / taxableIncome) * 100 : 0;

  let taxBracket = 'Tax-Free (≤₦800K)';
  if (taxableIncome > 50_000_000) taxBracket = '25% Bracket (>₦50M)';
  else if (taxableIncome > 25_000_000) taxBracket = '23% Bracket (₦25M-₦50M)';
  else if (taxableIncome > 12_000_000) taxBracket = '21% Bracket (₦12M-₦25M)';
  else if (taxableIncome > 3_000_000) taxBracket = '18% Bracket (₦3M-₦12M)';
  else if (taxableIncome > 800_000) taxBracket = '15% Bracket (₦800K-₦3M)';

  return {
    grossIncome,
    allowableExpenses: grossIncome - netProfit,
    netProfit,
    taxableIncome,
    taxRate: effectiveRate,
    taxPayable: netPITPayable,
    taxBracket,
    reliefs: totalReliefs,
    breakdown: {
      pension: pensionContribution,
      nhf: nhfContribution,
      lifeAssurance,
      rentRelief: rentReliefAllowed
    }
  };
};

export const calculateCompanyIncomeTax = (netProfit, annualTurnover, inputs = {}) => {
  const disallowedExpenses = inputs.disallowedExpenses ?? 0;
  const capitalAllowances = inputs.capitalAllowances ?? 0;
  const isMultinational = inputs.isMultinational ?? false;
  const effectiveTaxRate = inputs.effectiveTaxRate ?? 0;
  const withholdingTaxCredits = inputs.withholdingTaxCredits ?? 0;

  const adjustedTaxableProfit = Math.max(netProfit + disallowedExpenses - capitalAllowances, 0);

  let citRate;
  let taxBracket;
  let companySize;

  if (annualTurnover <= CIT_BRACKETS_2026.small.turnoverThreshold) {
    companySize = 'small';
    citRate = CIT_BRACKETS_2026.small.rate;
    taxBracket = 'Small Company (0% - Turnover ≤₦25M)';
  } else if (annualTurnover < CIT_BRACKETS_2026.medium.turnoverThreshold) {
    companySize = 'medium';
    citRate = CIT_BRACKETS_2026.medium.rate;
    taxBracket = 'Medium Company (20% - ₦25M < Turnover < ₦100M)';
  } else {
    companySize = 'large';
    citRate = CIT_BRACKETS_2026.large.rate;
    taxBracket = 'Large Company (30% - Turnover ≥₦100M)';
  }

  let cit = adjustedTaxableProfit * citRate;
  let globalMinimumTaxApplied = false;

  if (isMultinational && effectiveTaxRate < GLOBAL_MINIMUM_TAX_RATE) {
    const minimumTax = adjustedTaxableProfit * GLOBAL_MINIMUM_TAX_RATE;
    if (minimumTax > cit) {
      cit = minimumTax;
      globalMinimumTaxApplied = true;
      taxBracket = 'Multinational (15% Global Minimum Tax)';
    }
  }

  const developmentLevy = companySize === 'small' ? 0 : adjustedTaxableProfit * DEVELOPMENT_LEVY_RATE;
  const totalCITPayable = Math.max(cit + developmentLevy - withholdingTaxCredits, 0);

  return {
    grossIncome: annualTurnover,
    allowableExpenses: annualTurnover - netProfit,
    netProfit,
    taxableIncome: adjustedTaxableProfit,
    taxRate: citRate * 100,
    taxPayable: totalCITPayable,
    taxBracket,
    reliefs: capitalAllowances,
    breakdown: {
      cit,
      developmentLevy,
      globalMinimumTaxApplied
    }
  };
};

export const calculateTax = (businessType, netProfit, grossIncome, inputs = {}) => {
  if (businessType === 'limited_company') {
    return calculateCompanyIncomeTax(netProfit, grossIncome, inputs);
  }
  return calculatePersonalIncomeTax(netProfit, grossIncome, inputs);
};
