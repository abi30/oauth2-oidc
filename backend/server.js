const express = require('express');
const cors = require('cors');
const session = require('express-session');
require('dotenv').config();
const { pool, initializeDatabase } = require('./config/database');
const { hashPassword, comparePassword, generateJWTToken } = require('./utils/auth');
const { getJWKSManager } = require('./utils/jwk');
const { authenticateToken } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize JWKS Manager
const jwksManager = getJWKSManager();

// CORS configuration - dynamically loaded from database
const { loadAllowedOriginsFromDB, createCORSMiddleware } = require('./utils/cors');

app.use(cors({
  origin: createCORSMiddleware(),
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure session middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-session-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Import routes
const authRoutes = require('./routes/auth');
const oauthRoutes = require('./routes/oauth');
const developerRoutes = require('./routes/developer');

// Use routes
app.use('/api', authRoutes);
app.use('/oauth', oauthRoutes);
app.use('/api', developerRoutes);

// OIDC Discovery endpoint
app.get('/.well-known/openid-configuration', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  
  res.json({
    issuer: process.env.ISSUER || baseUrl,
    authorization_endpoint: `${baseUrl}/oauth/authorize`,
    token_endpoint: `${baseUrl}/oauth/token`,
    userinfo_endpoint: `${baseUrl}/oauth/userinfo`,
    jwks_uri: `${baseUrl}/.well-known/jwks.json`,
    scopes_supported: ['openid', 'profile', 'email'],
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    claims_supported: ['sub', 'email', 'name', 'email_verified']
  });
});

// JWKS endpoint
app.get('/.well-known/jwks.json', async (req, res) => {
  try {
    const jwks = jwksManager.getJWKS();
    res.json(jwks);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'internal_server_error',
    error_description: 'Something went wrong!' 
  });
});

// 404 handler - must be last middleware
app.use((req, res) => {
  res.status(404).json({ 
    error: 'not_found',
    error_description: 'Endpoint not found' 
  });
});

// Initialize database and start server
const startServer = async () => {
  try {
    await initializeDatabase();
    console.log('Database initialized');
    
    // Load CORS origins from database (all client redirect_uris)
    await loadAllowedOriginsFromDB();
    
    app.listen(PORT, () => {
      console.log(`🚀 OAuth2 & OIDC Provider running on port ${PORT}`);
      console.log(`📖 OpenID Configuration: http://localhost:${PORT}/.well-known/openid-configuration`);
      console.log(`🔑 JWKS Endpoint: http://localhost:${PORT}/.well-known/jwks.json`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;
