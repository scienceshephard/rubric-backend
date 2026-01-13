CREATE TABLE IF NOT EXISTS public.audit (
    id UUID,
    user_id UUID,
    action TEXT,
    details JSONB,
    CONSTRAINT audit_user_fk
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.business_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE,
    name TEXT NOT NULL,
    type VARCHAR NOT NULL DEFAULT 'sole_proprietor',
    vat_registered BOOLEAN NOT NULL DEFAULT FALSE,
    fiscal_year_start TEXT DEFAULT '01-01',
    created_at TIMESTAMP DEFAULT now(),
    updated_at TIMESTAMP NOT NULL DEFAULT now(),
    currency VARCHAR DEFAULT 'NGN',
    address TEXT,
    phone VARCHAR,
    CONSTRAINT business_type_check
        CHECK (type IN ('sole_proprietor', 'partnership', 'limited_company')),
    CONSTRAINT fiscal_year_format
        CHECK (fiscal_year_start ~ '^\d{2}-\d{2}$'),
    CONSTRAINT business_user_fk
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_business_profiles_user_id
ON public.business_profiles(user_id);

CREATE TABLE IF NOT EXISTS public.categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type VARCHAR NOT NULL,
    icon TEXT,
    description VARCHAR,
    CONSTRAINT categories_type_check
        CHECK (type IN ('income', 'expenses')),
    CONSTRAINT categories_desc_check
        CHECK (description IN ('personal', 'business') OR description IS NULL)
);

CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY,
    conversation_id UUID NOT NULL,
    role VARCHAR(10) NOT NULL,
    content TEXT,
    meta JSONB,
    created_at TIMESTAMP DEFAULT now(),
    CONSTRAINT messages_role_check
        CHECK (role IN ('user', 'assistant')),
    CONSTRAINT messages_conversation_fk
        FOREIGN KEY (conversation_id)
        REFERENCES public.conversations(id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS messages_conversation_id_idx
ON public.messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    date DATE NOT NULL,
    amount NUMERIC(14,2) NOT NULL,
    description TEXT,
    category_id TEXT,
    type VARCHAR(10) NOT NULL,
    context VARCHAR(10) NOT NULL DEFAULT 'combined',
    created_at TIMESTAMP DEFAULT now(),
    updated_at TIMESTAMP,
    deleted_at TIMESTAMP,
    vat_amount NUMERIC(14,2) DEFAULT 0,
    receipt_url TEXT,
    notes TEXT,
    tax_deductible BOOLEAN DEFAULT FALSE,
    invoice_number VARCHAR(100),
    CONSTRAINT transactions_amount_check CHECK (amount > 0),
    CONSTRAINT transactions_vat_check CHECK (vat_amount >= 0),
    CONSTRAINT transactions_context_check CHECK (context IN ('personal', 'business', 'combined')),
    CONSTRAINT transactions_type_check CHECK (type IN ('income', 'expense')),
    CONSTRAINT transactions_category_fk
        FOREIGN KEY (category_id)
        REFERENCES public.categories(id)
        ON DELETE SET NULL,
    CONSTRAINT transactions_user_fk
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


CREATE INDEX IF NOT EXISTS idx_category_id ON public.transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_user_id_context ON public.transactions(user_id, context);
CREATE INDEX IF NOT EXISTS idx_user_id_date ON public.transactions(user_id, date);
CREATE INDEX IF NOT EXISTS idx_user_id_type ON public.transactions(user_id, type);

