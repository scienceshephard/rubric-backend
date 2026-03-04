import pkg from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const { Pool } = pkg;
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

const allCategories = [
    { id: 'salary', name: 'Salary', type: 'income', icon: '💼', context: 'personal' },
    { id: 'investments', name: 'Investments', type: 'income', icon: '📈', context: 'personal' },
    { id: 'gifts', name: 'Gifts Received', type: 'income', icon: '🎁', context: 'personal' },
    { id: 'rental_income', name: 'Rental Income', type: 'income', icon: '🏠', context: 'personal' },
    { id: 'other_personal_income', name: 'Other Income', type: 'income', icon: '💵', context: 'personal' },
    { id: 'food', name: 'Food & Dining', type: 'expense', icon: '🍽️', context: 'personal' },
    { id: 'groceries', name: 'Groceries', type: 'expense', icon: '🛒', context: 'personal' },
    { id: 'housing', name: 'Rent & Housing', type: 'expense', icon: '🏠', context: 'personal' },
    { id: 'personal_transport', name: 'Transportation', type: 'expense', icon: '🚗', context: 'personal' },
    { id: 'healthcare', name: 'Healthcare', type: 'expense', icon: '🏥', context: 'personal' },
    { id: 'education', name: 'Education', type: 'expense', icon: '📚', context: 'personal' },
    { id: 'entertainment', name: 'Entertainment', type: 'expense', icon: '🎬', context: 'personal' },
    { id: 'clothing', name: 'Clothing', type: 'expense', icon: '👕', context: 'personal' },
    { id: 'personal_utilities', name: 'Utilities', type: 'expense', icon: '💡', context: 'personal' },
    { id: 'subscriptions', name: 'Subscriptions', type: 'expense', icon: '📱', context: 'personal' },
    { id: 'personal_other', name: 'Other Expenses', type: 'expense', icon: '📋', context: 'personal' },
    { id: 'sales', name: 'Sales Revenue', type: 'income', icon: '💰', context: 'business' },
    { id: 'services', name: 'Service Income', type: 'income', icon: '🔧', context: 'business' },
    { id: 'consulting', name: 'Consulting Fees', type: 'income', icon: '💼', context: 'business' },
    { id: 'commissions', name: 'Commissions', type: 'income', icon: '📊', context: 'business' },
    { id: 'other_income', name: 'Other Income', type: 'income', icon: '📈', context: 'business' },
    { id: 'cost_of_sales', name: 'Cost of Sales', type: 'expense', icon: '📦', context: 'business' },
    { id: 'rent', name: 'Rent', type: 'expense', icon: '🏢', context: 'business' },
    { id: 'utilities', name: 'Utilities', type: 'expense', icon: '💡', context: 'business' },
    { id: 'salaries', name: 'Salaries & Wages', type: 'expense', icon: '👥', context: 'business' },
    { id: 'transport', name: 'Transportation', type: 'expense', icon: '🚗', context: 'business' },
    { id: 'repairs', name: 'Repairs & Maintenance', type: 'expense', icon: '🔨', context: 'business' },
    { id: 'office_supplies', name: 'Office Supplies', type: 'expense', icon: '📎', context: 'business' },
    { id: 'communication', name: 'Communication', type: 'expense', icon: '📱', context: 'business' },
    { id: 'insurance', name: 'Insurance', type: 'expense', icon: '🛡️', context: 'business' },
    { id: 'marketing', name: 'Marketing & Ads', type: 'expense', icon: '📢', context: 'business' },
    { id: 'professional_fees', name: 'Professional Fees', type: 'expense', icon: '⚖️', context: 'business' },
    { id: 'other_expense', name: 'Other Expenses', type: 'expense', icon: '📋', context: 'business' },
];

async function seed() {
    for (const cat of allCategories) {
        const dbType = cat.type === 'expense' ? 'expenses' : 'income';
        await pool.query(
            'INSERT INTO categories (id, name, type, icon, description) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, type = EXCLUDED.type, icon = EXCLUDED.icon, description = EXCLUDED.description',
            [cat.id, cat.name, dbType, cat.icon, cat.context]
        );
    }
}

seed().then(() => {
    console.log('SEEDED_CATEGORIES_SUCCESS');
    process.exit(0);
}).catch(e => {
    console.error('FAIL_SEED', e.message);
    process.exit(1);
});
