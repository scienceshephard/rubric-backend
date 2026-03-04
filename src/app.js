import express from "express";
import helmet from "helmet";
import cors from "cors";
import passport from "passport";
import morgan from "morgan";
import './config/passport.js';
import { query, initDB } from "./config/db.js";
import authRouter from "./routers/authRoutes.js";
import transactionRouter from "./routers/transactionRoutes.js";
import chatRouter from "./routers/chatRoutes.js";
import profileRouter from "./routers/profileRoutes.js";
import reportRouter from "./routers/reportRoutes.js";
import taxRouter from "./routers/taxRoutes.js";
import cookieParser from "cookie-parser";
import { apiKeyAuth } from "./middleware/apiKey.js";

const app = express();
initDB();

// Global API Key Protection
app.use('/api', apiKeyAuth);

// Security and CORS middleware - MUST be first
app.use(cors({
    origin: [process.env.FRONTEND_URL, 'http://localhost:3000', 'http://localhost:5173'].filter(Boolean),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cookie']
}));

app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Body parsing and cookies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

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
app.use('/api/tax', taxRouter);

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