import passport from "passport";
import { Strategy as GoogleStrategy, Strategy } from 'passport-google-oauth20'
import { query } from "./db";
import jwt from 'jsonwebtoken'

passport.use(
    new GoogleStrategy(
        {
            clientID: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            callbackURL: '/auth/google/calback'
        },
        async ( _, __, profile, done)=>{
            const email = profile.emails[0].value;
            const result = await query(
                "SELECT * FROM users WHERE email=$1",
                [email]
            );
            let user = result.rows[0];

            if ( !user){
                const insert = await query(
                    "INSERT INTO users(email, google_id) VALUES($1, $2) RETURNING *",
                    [email, profile.id]
                );
                user = insert.rows[0];
            }

            const token = jwt.sign(
                { id: user.id, role: user.role },
                process.env.JWT_SECRET,
                { expiresIn: '1d' }
            );

            return done(null, {token});
        }
    )
)