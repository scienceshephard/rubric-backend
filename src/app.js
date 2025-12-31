import express from "express";
import helmet from "helmet";
import cors from "cors";
import passport from "passport";
import morgan from "morgan";

import './config/passport';
const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(passport.initialize());
app.use(morgan('dev'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    }
);

export default app;