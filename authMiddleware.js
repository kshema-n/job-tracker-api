require('dotenv').config();
const jwt = require('jsonwebtoken');

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  console.log('Authorization header:', authHeader);

  const token = authHeader && authHeader.split(' ')[1];

  console.log('Extracted token:', token);

  if (!token) {
    return res.status(401).json({
      message: 'Access token required',
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      console.log('JWT verification error:', err.message);
      return res.status(403).json({
        message: 'Invalid or expired token',
      });
    }

    console.log('Verified user:', user);
    req.user = user;
    next();
  });
}

module.exports = authenticateToken;
