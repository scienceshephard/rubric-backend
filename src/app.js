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
import { errorHandler } from "./middleware/error.js";

const app = express();

app.use(helmet());
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(passport.initialize());
app.use(morgan('dev'));

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRouter);
app.use('/api/transactions', transactionRouter);
app.use('/api/profile', profileRouter);
app.use('/api/chat', chatRouter);
app.use('/api/reports', reportRouter);

// 404 handler
app.use('*path', (req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

// Error handler (must be last)
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const testConnection = async() => {
    try {
        await query('SELECT NOW()');
        console.log('✅ Database connected successfully');
    } catch (err) {
        console.error('❌ Database connection failed:', err);
        process.exit(1);
    }
};

app.listen(PORT, async() => {
    await testConnection();
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
});

export default app;