export const apiKeyAuth = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  const validApiKey = process.env.X_API_KEY;

  if (!apiKey || apiKey !== validApiKey) {
    console.warn(`⚠️  Unauthorized API access attempt from ${req.ip}`);
    return res.status(401).json({ error: 'Unauthorized: Invalid API Key' });
  }

  next();
};
