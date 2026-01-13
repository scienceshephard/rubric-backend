// server.js
import dotenv from 'dotenv';

// Load environment variables FIRST
dotenv.config();

// Then import your app
import app from './app.js';

const PORT = process.env.PORT || 5000;

// Verify critical env vars are loaded
if (!process.env.JWT_SECRET) {
    console.error('❌ FATAL: JWT_SECRET is not defined in .env file');
    process.exit(1);
}

if (!process.env.JWT_REFRESH_SECRET) {
    console.error('❌ FATAL: JWT_REFRESH_SECRET is not defined in .env file');
    process.exit(1);
}

if (!process.env.DATABASE_URL) {
    console.error('❌ FATAL: DATABASE_URL is not defined in .env file');
    process.exit(1);
}

console.log('✅ Environment variables loaded successfully');
console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
console.log(`🔐 JWT_SECRET: ${process.env.JWT_SECRET ? 'Set' : 'Not Set'}`);
console.log(`🤖 GITHUB_MODELS: ${process.env.GITHUB_MODELS_TOKEN ? 'Set' : 'Not Set'}`);
console.log(`🤖 DEEPSEEK: ${process.env.DEEPSEEK_API_KEY ? 'Set' : 'Not Set'}`);

app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
});