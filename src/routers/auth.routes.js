import { Router } from 'express'
import passport from 'passport'

const router = Router();

// --AUTHENTICATION--
//Google auth route

//Sign in with gogle auth
router.get( 
    '/google/callback',
    passport.authenticate('google', { session: false } ),
    (req, resp)=>{
        resp.json(req.user);
    }
)

POST   /api/transactions
PUT    /api/transactions/:id
DELETE /api/transactions/:id
GET    /api/transactions/summary
GET    /api/transactions/analytics
GET    /api/transactions/monthly-breakdown

export default router;