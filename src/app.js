import express from "express";
import helmet from "helmet";
import cors from "cors";
import passport from "passport";
import morgan from "morgan";

import './config/passport.js';
import { query } from "./config/db.js";
import authRouter from "./routers/auth.routes.js";

const app = express();

app.use(helmet());
app.use(cors(
    {
        origin: process.env.FRONTEND_URL || 'http://localhost:5173',
        credentials: true
    }
));

// app.use(cookiePaser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(passport.initialize());
app.use(morgan('dev'));

// Routes
app.use('/api/auth', authRouter);


const PORT = process.env.PORT || 5000;

const testConnection = async()=>{
    try{
        await query('SELECT NOW()');
        console.log('Database connected');
    }catch(err){
        console.error('Database connection failed: ', err);
        process.exit(1);
        
    }
}

app.listen(PORT, async() => {
        await testConnection();
        console.log(`Server is running on port ${PORT}`);
    }
);

export default app;