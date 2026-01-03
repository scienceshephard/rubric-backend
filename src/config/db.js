import pkg from 'pg'

const { Pool } = pkg;

const isProduction = process.env.NODE_ENV === 'production';
const pool = new Pool ({
    connectionString: process.env.DATABASE_URL,
    ssl: false,
})
pool.on('connect', ()=>{
    console.log(isProduction? 'Connected to prooduction database' : 'Connected to local database');
})

export const query = (text, params) => pool.query(text, params);