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

// Register with email
router.post(
    '/api/auth/register',
    (req, resp) =>{

    }
)

router.post(
    'api/auth/login'
)


export default router;