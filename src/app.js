import express from "express";
import helmet from "helmet";
import cors from "cors";
import passport from "passport";
import morgan from "morgan";
import './config/passport.js';
import { query } from "./config/db.js";
import authRouter from "./routers/authRoutes.js";
import transactionRouter from "./routers/transactionRoutes.js";
import chatRouter from "./routers/chatRoutes.js";
import profileRouter from "./routers/profileRoutes.js";
import reportRouter from "./routers/reportRoutes.js";
import cookieParser from "cookie-parser";

const app = express();

// Test database connection
const testConnection = async() => {
    try {
        await query('SELECT NOW()');
        console.log('✅ Database connected successfully');
    } catch (err) {
        console.error('❌ Database connection failed:', err);
        process.exit(1);
    }
};

// Test connection on startup
testConnection();
app.use(express.json());
app.use(cookieParser());
// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true
}));

// Body parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Passport initialization
app.use(passport.initialize());

// Logging middleware
app.use(morgan('dev'));

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        service: 'RUBRIC³ API'
    });
});

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/transactions', transactionRouter);
app.use('/api/profile', profileRouter);
app.use('/api/chat', chatRouter);
app.use('/api/reports', reportRouter);

// 404 handler
app.use((req, res) => {
    res.status(404).json({ 
        error: 'Route not found',
        path: req.originalUrl 
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
    res.status(statusCode).json({
        error: err.message || 'Internal Server Error',
        stack: process.env.NODE_ENV === 'production' ? undefined : err.stack
    });
});

export default app;