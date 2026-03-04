import pkg from 'pg'
import fs from 'fs'
import path from 'path'
const { Pool } = pkg;

const isProduction = process.env.NODE_ENV === 'production';
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }, // Remote Supabase requires SSL
})
export const initDB = async () => {
    try {
        const sql = fs.readFileSync(
            path.join(process.cwd(), 'sql/schema.sql'),
            'utf8'
        );
        await pool.query(sql);
        console.log('Database initialized');
    } catch (error) {
        console.error('Failed to initialize database:', error);
    }
}

pool.on('connect', () => {
    console.log(isProduction ? 'Connected to prooduction database' : 'Connected to local database');
})

export const query = (text, params) => pool.query(text, params);