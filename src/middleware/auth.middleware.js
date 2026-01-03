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

// For refresh token handling
export const verifyRefreshToken = async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refresh_token || req.body.refreshToken;
    
    if (!refreshToken) {
      return res.status(401).json({ error: 'No refresh token' });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    
    // Check if refresh token exists in sessions table
    const result = await query(
      `SELECT s.*, u.id as user_id, u.email 
       FROM sessions s
       JOIN users u ON s.user_id = u.id
       WHERE s.refresh_token_hash = $1 
         AND s.expires_at > NOW() 
         AND s.revoked_at IS NULL
         AND u.deleted_at IS NULL`,
      [refreshToken] // In production, hash before comparing!
    );

    if (!result.rows[0]) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    req.user = { id: result.rows[0].user_id };
    req.session = result.rows[0];
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }
};