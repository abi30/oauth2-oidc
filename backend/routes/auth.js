const express = require('express');
const { pool } = require('../config/database');
const { hashPassword, comparePassword, generateJWTToken } = require('../utils/auth');
const { authenticateToken, requireDeveloperRole } = require('../middleware/auth');

const router = express.Router();

// Register new user (developer account)
router.post('/register', async (req, res) => {
  try {
    const { email, password, full_name, register_challenge } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        error: 'invalid_request',
        error_description: 'Email and password are required' 
      });
    }

    // Check if user already exists
    const [existingUsers] = await pool.execute(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({ 
        error: 'email_exists',
        error_description: 'User with this email already exists' 
      });
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user with role='user' (hardcoded for SSO/end user registration)
    const [result] = await pool.execute(
      'INSERT INTO users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)',
      [email, passwordHash, full_name || null, 'user']
    );

    // Get the newly created user
    const [newUsers] = await pool.execute(
      'SELECT id, email, full_name, role, email_verified, created_at FROM users WHERE email = ?',
      [email]
    );

    const user = newUsers[0];

    // Generate JWT token for immediate login (after we have the user ID)
    const token = generateJWTToken({ 
      userId: user.id,
      email: user.email,
      role: user.role || 'user'
    });

    // Set session
    req.session.userId = user.id;
    req.session.userEmail = user.email;

    // If register_challenge is provided, handle OAuth flow
    if (register_challenge) {
      // Validate and update challenge
      const [challenges] = await pool.execute(
        `SELECT * FROM oauth_challenges 
         WHERE challenge = ? AND challenge_type = 'register' AND used = false AND expires_at > NOW()`,
        [register_challenge]
      );

      if (challenges.length === 0) {
        return res.status(400).json({
          error: 'invalid_challenge',
          error_description: 'Invalid or expired register challenge'
        });
      }

      const challenge = challenges[0];

      // Mark challenge as used and set user_id
      await pool.execute(
        'UPDATE oauth_challenges SET used = true, user_id = ? WHERE challenge = ?',
        [user.id, register_challenge]
      );

      console.log('Register challenge validated and updated. Redirecting to OAuth authorize with challenge:', register_challenge);

      // Build OAuth authorize URL to continue the flow
      // Only pass the challenge parameter - the authorize endpoint will use challenge data
      const oauthUrl = new URL(`${req.protocol}://${req.get('host')}/oauth/authorize`);
      oauthUrl.searchParams.set('challenge', register_challenge); // Pass challenge to authorize endpoint
      // Note: We don't need to pass other params as they're stored in the challenge record

      // Redirect to OAuth authorize endpoint
      console.log('Redirecting to:', oauthUrl.toString());
      return res.redirect(302, oauthUrl.toString());
    }

    // Normal registration response (no OAuth flow)
    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role || 'user',
        email_verified: user.email_verified,
        created_at: user.created_at
      },
      token
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ 
      error: 'server_error',
      error_description: 'Failed to register user' 
    });
  }
});

// Login user
router.post('/login', async (req, res) => {
  try {
    const { email, password, login_challenge } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        error: 'invalid_request',
        error_description: 'Email and password are required' 
      });
    }

    // Find user
    const [users] = await pool.execute(
      'SELECT id, email, password_hash, full_name, role, email_verified, created_at FROM users WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ 
        error: 'invalid_credentials',
        error_description: 'Invalid email or password' 
      });
    }

    const user = users[0];

    // Verify password
    const isValidPassword = await comparePassword(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ 
        error: 'invalid_credentials',
        error_description: 'Invalid email or password' 
      });
    }

    // Generate JWT token
    const token = generateJWTToken({ 
      userId: user.id,
      email: user.email,
      role: user.role || 'user'
    });

    // Set session
    req.session.userId = user.id;
    req.session.userEmail = user.email;

    // If login_challenge is provided, handle OAuth flow
    if (login_challenge) {
      // Validate and update challenge
      const [challenges] = await pool.execute(
        `SELECT * FROM oauth_challenges 
         WHERE challenge = ? AND challenge_type = 'login' AND used = false AND expires_at > NOW()`,
        [login_challenge]
      );

      if (challenges.length === 0) {
        return res.status(400).json({
          error: 'invalid_challenge',
          error_description: 'Invalid or expired login challenge'
        });
      }

      const challenge = challenges[0];

      // Mark challenge as used and set user_id
      await pool.execute(
        'UPDATE oauth_challenges SET used = true, user_id = ? WHERE challenge = ?',
        [user.id, login_challenge]
      );

      console.log('Login challenge validated and updated. Redirecting to OAuth authorize with challenge:', login_challenge);

      // Build OAuth authorize URL to continue the flow
      // Only pass the challenge parameter - the authorize endpoint will use challenge data
      const oauthUrl = new URL(`${req.protocol}://${req.get('host')}/oauth/authorize`);
      oauthUrl.searchParams.set('challenge', login_challenge); // Pass challenge to authorize endpoint
      // Note: We don't need to pass other params as they're stored in the challenge record

      // Redirect to OAuth authorize endpoint
      console.log('Redirecting to:', oauthUrl.toString());
      return res.redirect(302, oauthUrl.toString());
    }

    // Normal login response (no OAuth flow)
    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role || 'user',
        email_verified: user.email_verified,
        created_at: user.created_at
      },
      token
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      error: 'server_error',
      error_description: 'Failed to login' 
    });
  }
});

// Logout user - POST endpoint (for API calls)
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ 
        error: 'server_error',
        error_description: 'Failed to logout' 
      });
    }
    res.json({ message: 'Logout successful' });
  });
});

// Logout user - GET endpoint (for browser redirects from client applications)
router.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      // Even if session destroy fails, redirect to prevent hanging
      return res.redirect(req.query.redirect_uri || '/');
    }
    
    // If redirect_uri is provided, redirect there, otherwise return success JSON
    if (req.query.redirect_uri) {
      res.redirect(req.query.redirect_uri);
    } else {
      res.json({ message: 'Logout successful' });
    }
  });
});

// Get current user info
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const [users] = await pool.execute(
      'SELECT id, email, full_name, role, email_verified, created_at FROM users WHERE id = ?',
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ 
        error: 'user_not_found',
        error_description: 'User not found' 
      });
    }

    res.json({ user: users[0] });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ 
      error: 'server_error',
      error_description: 'Failed to get user information' 
    });
  }
});

// Check session status
router.get('/session', (req, res) => {
  if (req.session.userId) {
    res.json({
      authenticated: true,
      userId: req.session.userId,
      userEmail: req.session.userEmail
    });
  } else {
    res.json({ authenticated: false });
  }
});

// ============================================
// Developer Portal Endpoints (Restricted)
// ============================================

// Register as developer
router.post('/dashboard/register', async (req, res) => {
  try {
    const { email, password, full_name } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        error: 'invalid_request',
        error_description: 'Email and password are required' 
      });
    }

    // Check if user already exists
    const [existingUsers] = await pool.execute(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({ 
        error: 'email_exists',
        error_description: 'User with this email already exists' 
      });
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user with role='developer' (hardcoded, ignores any input)
    const [result] = await pool.execute(
      'INSERT INTO users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)',
      [email, passwordHash, full_name || null, 'developer']
    );

    // Get the newly created user
    const [newUsers] = await pool.execute(
      'SELECT id, email, full_name, role, email_verified, created_at FROM users WHERE email = ?',
      [email]
    );

    const user = newUsers[0];

    // Generate JWT token for dashboard access
    const token = generateJWTToken({ 
      userId: user.id,
      email: user.email,
      role: user.role
    });

    // Set session
    req.session.userId = user.id;
    req.session.userEmail = user.email;

    res.status(201).json({
      message: 'Developer registered successfully',
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        email_verified: user.email_verified,
        created_at: user.created_at
      },
      token,
      dashboard_access: true
    });

  } catch (error) {
    console.error('Developer registration error:', error);
    res.status(500).json({ 
      error: 'server_error',
      error_description: 'Failed to register developer' 
    });
  }
});

// Login as developer
router.post('/dashboard/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        error: 'invalid_request',
        error_description: 'Email and password are required' 
      });
    }

    // Find user
    const [users] = await pool.execute(
      'SELECT id, email, password_hash, full_name, role, email_verified, created_at FROM users WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ 
        error: 'invalid_credentials',
        error_description: 'Invalid email or password' 
      });
    }

    const user = users[0];

    // Verify password
    const isValidPassword = await comparePassword(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ 
        error: 'invalid_credentials',
        error_description: 'Invalid email or password' 
      });
    }

    // CRITICAL CHECK: User must have developer role
    if (user.role !== 'developer') {
      return res.status(403).json({
        error: 'access_denied',
        error_description: 'Developer role required. Please register as a developer.'
      });
    }

    // Generate JWT token for dashboard access
    const token = generateJWTToken({ 
      userId: user.id,
      email: user.email,
      role: user.role
    });

    // Set session
    req.session.userId = user.id;
    req.session.userEmail = user.email;

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        email_verified: user.email_verified,
        created_at: user.created_at
      },
      token,
      dashboard_access: true
    });

  } catch (error) {
    console.error('Developer login error:', error);
    res.status(500).json({ 
      error: 'server_error',
      error_description: 'Failed to login' 
    });
  }
});

// Get current developer info
router.get('/dashboard/me', authenticateToken, requireDeveloperRole, async (req, res) => {
  try {
    const [users] = await pool.execute(
      'SELECT id, email, full_name, role, email_verified, created_at FROM users WHERE id = ?',
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ 
        error: 'user_not_found',
        error_description: 'User not found' 
      });
    }

    res.json({ user: users[0] });
  } catch (error) {
    console.error('Get developer error:', error);
    res.status(500).json({ 
      error: 'server_error',
      error_description: 'Failed to get developer information' 
    });
  }
});

module.exports = router;
