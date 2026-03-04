import pkg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pkg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create database connection
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});

async function runMigration(filename) {
    try {
        console.log(`Running migration: ${filename}`);
        const sql = fs.readFileSync(
            path.join(__dirname, '../sql', filename),
            'utf8'
        );
        await pool.query(sql);
        console.log(`✓ Migration completed: ${filename}`);
    } catch (error) {
        console.error(`✗ Migration failed: ${filename}`, error.message);
        throw error;
    }
}

async function main() {
    try {
        console.log('Starting database migrations...\n');

        // Run migrations in order
        const migrations = [
            '001_fix_users_and_sessions_table.sql',
            '002_create_conversations_table.sql'
        ];

        for (const migration of migrations) {
            await runMigration(migration);
        }

        console.log('\n✓ All migrations completed successfully!');
        process.exit(0);
    } catch (error) {
        console.error('\n✗ Migration failed:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

main();
