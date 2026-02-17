-- Migration: Create conversations table
-- This migration creates the conversations table that is referenced by the messages table
-- but was missing from the initial schema

-- Step 1: Create conversations table
CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    title TEXT NOT NULL DEFAULT 'New Conversation',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT conversations_user_fk
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

-- Step 2: Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC);

-- Step 3: Update messages table to ensure foreign key constraint exists
-- First, check if messages table exists and has the constraint
DO $$
BEGIN
    -- If messages table exists but doesn't have the foreign key, add it
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='messages') THEN
        -- Drop the constraint if it exists (to recreate it properly)
        IF EXISTS (SELECT 1 FROM information_schema.table_constraints 
                   WHERE constraint_name='messages_conversation_fk' AND table_name='messages') THEN
            ALTER TABLE messages DROP CONSTRAINT messages_conversation_fk;
        END IF;
        
        -- Add the foreign key constraint
        ALTER TABLE messages ADD CONSTRAINT messages_conversation_fk
            FOREIGN KEY (conversation_id)
            REFERENCES conversations(id)
            ON DELETE CASCADE;
    END IF;
END $$;

-- Step 4: Ensure messages table has proper structure
ALTER TABLE messages ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE messages ADD COLUMN IF NOT EXISTS metadata JSONB;

-- Update existing messages to use 'metadata' instead of 'meta' if needed
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='messages' AND column_name='meta') THEN
        UPDATE messages SET metadata = meta WHERE metadata IS NULL AND meta IS NOT NULL;
    END IF;
END $$;

COMMIT;
