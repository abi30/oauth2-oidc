const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

// Hash password
const hashPassword = async (password) => {
  const saltRounds = 12;
  return await bcrypt.hash(password, saltRounds);
};

// Compare password
const comparePassword = async (password, hash) => {
  return await bcrypt.compare(password, hash);
};

// Generate JWT token
const generateJWTToken = (payload) => {
  return jwt.sign(payload, JWT_SECRET, { 
    expiresIn: JWT_EXPIRES_IN,
    issuer: process.env.ISSUER || 'oauth2-oidc-provider'
  });
};

// Verify JWT token
const verifyJWTToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
};

// Generate secure random string
const generateSecureRandom = (length = 32) => {
  return crypto.randomBytes(length).toString('hex');
};

// Generate PKCE verifier
const generatePKCEVerifier = () => {
  return generateSecureRandom(32);
};

// Generate PKCE challenge from verifier
const generatePKCEChallenge = (verifier) => {
  return crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');
};

// Verify PKCE challenge
const verifyPKCEChallenge = (verifier, challenge, method = 'S256') => {
  if (method === 'S256') {
    const computedChallenge = generatePKCEChallenge(verifier);
    return computedChallenge === challenge;
  } else if (method === 'plain') {
    return verifier === challenge;
  }
  return false;
};

// Generate authorization code
const generateAuthCode = () => {
  return generateSecureRandom(32);
};

// Generate access token
const generateAccessToken = (payload) => {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m',
    issuer: process.env.ISSUER || 'oauth2-oidc-provider'
  });
};

// Generate refresh token
const generateRefreshToken = () => {
  return generateSecureRandom(64);
};

// Generate ID token for OIDC
const generateIDToken = (user, clientId) => {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.full_name,
    email_verified: user.email_verified,
    aud: clientId,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (60 * 60), // 1 hour
    iss: process.env.ISSUER || 'oauth2-oidc-provider'
  };
  
  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS256'
  });
};

// Generate OAuth challenge (login_challenge or register_challenge)
// Returns a base64url-encoded secure random string
const generateOAuthChallenge = () => {
  // Generate 256 bits (32 bytes) of random data
  const randomBytes = crypto.randomBytes(32);
  // Convert to base64url encoding (URL-safe base64)
  return randomBytes.toString('base64url');
};

module.exports = {
  hashPassword,
  comparePassword,
  generateJWTToken,
  verifyJWTToken,
  generateSecureRandom,
  generatePKCEVerifier,
  generatePKCEChallenge,
  verifyPKCEChallenge,
  generateAuthCode,
  generateAccessToken,
  generateRefreshToken,
  generateIDToken,
  generateOAuthChallenge
};
