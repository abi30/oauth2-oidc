const { verifyJWTToken } = require('../utils/auth');
const { pool } = require('../config/database');

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ 
      error: 'access_denied',
      error_description: 'Access token required' 
    });
  }

  const payload = verifyJWTToken(token);
  if (!payload) {
    return res.status(403).json({ 
      error: 'invalid_token',
      error_description: 'Invalid or expired token' 
    });
  }

  req.user = payload;
  next();
};

// Middleware to require developer role
// Must be used after authenticateToken middleware
const requireDeveloperRole = async (req, res, next) => {
  try {
    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        error: 'authentication_required',
        error_description: 'Authentication required'
      });
    }

    // Fetch user from database to check role
    const [users] = await pool.execute(
      'SELECT id, email, role FROM users WHERE id = ?',
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(404).json({
        error: 'user_not_found',
        error_description: 'User not found'
      });
    }

    const user = users[0];

    // Critical check: user must have developer role
    if (user.role !== 'developer') {
      return res.status(403).json({
        error: 'access_denied',
        error_description: 'Developer role required. Please register as a developer.'
      });
    }

    // Attach user object with role to request
    req.user.role = user.role;
    next();
  } catch (error) {
    console.error('requireDeveloperRole error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Internal server error'
    });
  }
};

// Middleware to check if user is authenticated (session-based for OAuth flows)
const requireAuth = (req, res, next) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ 
      error: 'authentication_required',
      error_description: 'User authentication required' 
    });
  }
  next();
};

// Middleware to validate OAuth client
const validateClient = (req, res, next) => {
  const { client_id } = req.body;
  
  if (!client_id) {
    return res.status(400).json({ 
      error: 'invalid_request',
      error_description: 'client_id is required' 
    });
  }

  // This will be implemented in the validation logic
  req.clientId = client_id;
  next();
};

module.exports = {
  authenticateToken,
  requireAuth,
  validateClient,
  requireDeveloperRole
};
