import jwt from 'jsonwebtoken';

export const protect = (req, resp, next) =>{
    const token = req.headers.authorization?.split(" ")[1];
    if(!token) return resp.sendStatus(401);
    try{
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    }catch{
        resp.sendStatus(403);
    }
}