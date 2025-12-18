const express = require('express');
const { pool } = require('../config/database');
const { 
  generateAuthCode, 
  generateAccessToken, 
  generateRefreshToken, 
  generateIDToken,
  verifyPKCEChallenge,
  generateOAuthChallenge
} = require('../utils/auth');
const { getJWKSManager } = require('../utils/jwk');

const router = express.Router();
const jwksManager = getJWKSManager();

// Authorization endpoint - GET /oauth/authorize
router.get('/authorize', async (req, res) => {
  try {
    const {
      client_id,
      redirect_uri,
      response_type,
      scope,
      state,
      code_challenge,
      code_challenge_method = 'S256',
      challenge // Challenge parameter from login/register flow
    } = req.query;

    // If challenge is provided, check if it's valid and has a user_id (user completed login/register)
    // This must be checked FIRST before validating other parameters, as challenge contains all the OAuth params
    if (challenge) {
      const [challenges] = await pool.execute(
        `SELECT * FROM oauth_challenges 
         WHERE challenge = ? AND used = true AND user_id IS NOT NULL AND expires_at > NOW()`,
        [challenge]
      );

      if (challenges.length > 0) {
        const challengeData = challenges[0];
        console.log('Challenge found, continuing OAuth flow for user:', challengeData.user_id);
        
        // Use the challenge data for OAuth flow
        // Set session user_id from challenge
        if (req.session) {
          req.session.userId = challengeData.user_id;
        }
        // Use challenge parameters if not provided in query (challenge data takes precedence)
        const finalClientId = challengeData.client_id;
        const finalRedirectUri = challengeData.redirect_uri;
        const finalResponseType = challengeData.response_type;
        const finalScope = challengeData.scope;
        const finalState = challengeData.state;
        const finalCodeChallenge = challengeData.code_challenge;
        const finalCodeChallengeMethod = challengeData.code_challenge_method;

        // Validate client
        const [clients] = await pool.execute(
          'SELECT * FROM oauth_clients WHERE client_id = ?',
          [finalClientId]
        );

        if (clients.length === 0) {
          console.error('Invalid client_id from challenge:', finalClientId);
          return res.status(400).json({
            error: 'invalid_client',
            error_description: 'Invalid client_id'
          });
        }

        const client = clients[0];

        // Validate redirect_uri
        const allowedUris = client.redirect_uris.split(',').map(uri => uri.trim());
        if (!allowedUris.includes(finalRedirectUri)) {
          console.error('Redirect URI not authorized:', finalRedirectUri);
          return res.status(400).json({
            error: 'invalid_request',
            error_description: 'redirect_uri not authorized'
          });
        }

        // Generate authorization code
        const authCode = generateAuthCode();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        // Store authorization code
        await pool.execute(
          `INSERT INTO auth_codes (code, client_id, user_id, redirect_uri, scope, code_challenge, code_challenge_method, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            authCode,
            finalClientId,
            challengeData.user_id,
            finalRedirectUri,
            finalScope || null,
            finalCodeChallenge || null,
            finalCodeChallengeMethod || null,
            expiresAt
          ]
        );

        // Redirect back to client
        const redirectUrl = new URL(finalRedirectUri);
        redirectUrl.searchParams.set('code', authCode);
        if (finalState) {
          redirectUrl.searchParams.set('state', finalState);
        }

        console.log('Redirecting to client:', redirectUrl.toString());
        return res.redirect(302, redirectUrl.toString());
      } else {
        // Challenge not found or invalid - this should not happen if login/register worked correctly
        console.error('Challenge not found or invalid:', challenge);
        return res.status(400).json({
          error: 'invalid_challenge',
          error_description: 'Invalid or expired challenge. Please try logging in again.'
        });
      }
    }

    // If we reach here, no challenge was provided, so validate required parameters
    if (!client_id || !redirect_uri || !response_type) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Missing required parameters'
      });
    }

    // Check if response_type is 'code'
    if (response_type !== 'code') {
      return res.status(400).json({
        error: 'unsupported_response_type',
        error_description: 'Only authorization_code flow is supported'
      });
    }

    // Validate client
    const [clients] = await pool.execute(
      'SELECT * FROM oauth_clients WHERE client_id = ?',
      [client_id]
    );

    if (clients.length === 0) {
      return res.status(400).json({
        error: 'invalid_client',
        error_description: 'Invalid client_id'
      });
    }

    const client = clients[0];

    // Validate redirect_uri
    const allowedUris = client.redirect_uris.split(',').map(uri => uri.trim());
    if (!allowedUris.includes(redirect_uri)) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'redirect_uri not authorized'
      });
    }

    // Check if user is logged in (explicit check for undefined/null)
    if (!req.session || !req.session.userId) {
      // Generate login_challenge and register_challenge
      const loginChallenge = generateOAuthChallenge();
      const registerChallenge = generateOAuthChallenge();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      // Store login challenge
      await pool.execute(
        `INSERT INTO oauth_challenges (
          challenge, challenge_type, client_id, redirect_uri, response_type, 
          scope, state, code_challenge, code_challenge_method, expires_at
        ) VALUES (?, 'login', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          loginChallenge,
          client_id,
          redirect_uri,
          response_type,
          scope || null,
          state || null,
          code_challenge || null,
          code_challenge_method || null,
          expiresAt
        ]
      );

      // Store register challenge
      await pool.execute(
        `INSERT INTO oauth_challenges (
          challenge, challenge_type, client_id, redirect_uri, response_type, 
          scope, state, code_challenge, code_challenge_method, expires_at
        ) VALUES (?, 'register', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          registerChallenge,
          client_id,
          redirect_uri,
          response_type,
          scope || null,
          state || null,
          code_challenge || null,
          code_challenge_method || null,
          expiresAt
        ]
      );
      
      // Redirect to frontend login page with challenges
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
      const loginUrl = `${frontendUrl}/login?login_challenge=${encodeURIComponent(loginChallenge)}&register_challenge=${encodeURIComponent(registerChallenge)}`;
      
      console.log('User not logged in. Redirecting to login with challenges');
      return res.redirect(302, loginUrl);
    }

    // User is logged in, show consent screen
    // For now, we'll auto-approve (in a real app, you'd show a consent screen)
    
    // Generate authorization code
    const authCode = generateAuthCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store authorization code - convert undefined to null for SQL
    await pool.execute(
      `INSERT INTO auth_codes (code, client_id, user_id, redirect_uri, scope, code_challenge, code_challenge_method, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        authCode, 
        client_id, 
        req.session.userId, 
        redirect_uri, 
        scope || null, 
        code_challenge || null, 
        code_challenge_method || null, 
        expiresAt
      ]
    );

    // Redirect back to client
    const redirectUrl = new URL(redirect_uri);
    redirectUrl.searchParams.set('code', authCode);
    if (state) {
      redirectUrl.searchParams.set('state', state);
    }

    res.redirect(redirectUrl.toString());

  } catch (error) {
    console.error('Authorization error:', error);
    
    // Don't expose internal error details to client
    const errorMessage = error.message || 'Internal server error';
    console.error('Full error details:', {
      message: errorMessage,
      stack: error.stack,
      userId: req.session?.userId,
      clientId: req.query.client_id
    });
    
    res.status(500).json({
      error: 'server_error',
      error_description: 'An error occurred during authorization. Please try again.'
    });
  }
});

// Token endpoint - POST /oauth/token
router.post('/token', async (req, res) => {
  try {
    const {
      grant_type,
      code,
      client_id,
      client_secret,
      redirect_uri,
      code_verifier
    } = req.body;

    // Validate grant type
    if (grant_type !== 'authorization_code') {
      return res.status(400).json({
        error: 'unsupported_grant_type',
        error_description: 'Only authorization_code grant is supported'
      });
    }

    // Validate required parameters
    if (!code || !client_id || !redirect_uri) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Missing required parameters'
      });
    }

    // Validate client
    const [clients] = await pool.execute(
      'SELECT * FROM oauth_clients WHERE client_id = ?',
      [client_id]
    );

    if (clients.length === 0) {
      return res.status(400).json({
        error: 'invalid_client',
        error_description: 'Invalid client_id'
      });
    }

    const client = clients[0];

    // Verify client secret (if provided)
    if (client_secret && client.client_secret !== client_secret) {
      return res.status(400).json({
        error: 'invalid_client',
        error_description: 'Invalid client_secret'
      });
    }

    // Get authorization code
    const [authCodes] = await pool.execute(
      'SELECT * FROM auth_codes WHERE code = ? AND client_id = ?',
      [code, client_id]
    );

    if (authCodes.length === 0) {
      return res.status(400).json({
        error: 'invalid_grant',
        error_description: 'Invalid authorization code'
      });
    }

    const authCode = authCodes[0];

    // Check if code is expired
    if (new Date() > new Date(authCode.expires_at)) {
      return res.status(400).json({
        error: 'invalid_grant',
        error_description: 'Authorization code expired'
      });
    }

    // Check if code has been used
    if (authCode.used) {
      return res.status(400).json({
        error: 'invalid_grant',
        error_description: 'Authorization code already used'
      });
    }

    // Validate redirect_uri matches
    if (authCode.redirect_uri !== redirect_uri) {
      return res.status(400).json({
        error: 'invalid_grant',
        error_description: 'redirect_uri mismatch'
      });
    }

    // Verify PKCE if code_challenge was provided
    if (authCode.code_challenge) {
      if (!code_verifier) {
        return res.status(400).json({
          error: 'invalid_grant',
          error_description: 'code_verifier required for PKCE'
        });
      }

      const isValidPKCE = verifyPKCEChallenge(
        code_verifier,
        authCode.code_challenge,
        authCode.code_challenge_method
      );

      if (!isValidPKCE) {
        return res.status(400).json({
          error: 'invalid_grant',
          error_description: 'PKCE verification failed'
        });
      }
    }

    // Mark code as used
    await pool.execute(
      'UPDATE auth_codes SET used = true WHERE code = ?',
      [code]
    );

    // Get user information
    const [users] = await pool.execute(
      'SELECT * FROM users WHERE id = ?',
      [authCode.user_id]
    );

    if (users.length === 0) {
      return res.status(500).json({
        error: 'server_error',
        error_description: 'User not found'
      });
    }

    const user = users[0];
    const tokenPayload = {
      sub: user.id,
      email: user.email,
      client_id: client_id,
      scope: authCode.scope
    };

    // Generate tokens
    const accessToken = await jwksManager.signJWT(tokenPayload);
    const refreshToken = generateRefreshToken();
    const idToken = generateIDToken(user, client_id);

    // Store refresh token
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    await pool.execute(
      'INSERT INTO tokens (access_token, refresh_token, client_id, user_id, scope, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
      [accessToken, refreshToken, client_id, user.id, authCode.scope, expiresAt]
    );

    // Return tokens
    res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 7200, // 2 hours
      refresh_token: refreshToken,
      id_token: idToken,
      scope: authCode.scope
    });

  } catch (error) {
    console.error('Token error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Internal server error'
    });
  }
});

// Get challenge information - GET /oauth/challenge/:challenge
// This endpoint allows the frontend to get information about a challenge
// (e.g., which client is requesting access)
router.get('/challenge/:challenge', async (req, res) => {
  try {
    const { challenge } = req.params;

    const [challenges] = await pool.execute(
      `SELECT c.*, cl.client_name, cl.logo_url 
       FROM oauth_challenges c
       JOIN oauth_clients cl ON c.client_id = cl.client_id
       WHERE c.challenge = ? AND c.expires_at > NOW()`,
      [challenge]
    );

    if (challenges.length === 0) {
      return res.status(404).json({
        error: 'invalid_challenge',
        error_description: 'Challenge not found or expired'
      });
    }

    const challengeData = challenges[0];

    // Return challenge info (without sensitive data)
    res.json({
      challenge: challengeData.challenge,
      challenge_type: challengeData.challenge_type,
      client: {
        client_id: challengeData.client_id,
        client_name: challengeData.client_name,
        logo_url: challengeData.logo_url
      },
      scope: challengeData.scope,
      used: challengeData.used
    });

  } catch (error) {
    console.error('Challenge info error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Internal server error'
    });
  }
});

// UserInfo endpoint - GET /oauth/userinfo
router.get('/userinfo', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Access token required'
      });
    }

    const accessToken = authHeader.split(' ')[1];

    // Get token information
    const [tokens] = await pool.execute(
      'SELECT * FROM tokens WHERE access_token = ? AND revoked = false',
      [accessToken]
    );

    if (tokens.length === 0) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Invalid access token'
      });
    }

    const token = tokens[0];

    // Check if token is expired
    if (new Date() > new Date(token.expires_at)) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Access token expired'
      });
    }

    // Get user information
    const [users] = await pool.execute(
      'SELECT id, email, full_name, email_verified FROM users WHERE id = ?',
      [token.user_id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        error: 'user_not_found',
        error_description: 'User not found'
      });
    }

    const user = users[0];

    // Return user info
    res.json({
      sub: user.id,
      email: user.email,
      name: user.full_name,
      email_verified: user.email_verified
    });

  } catch (error) {
    console.error('UserInfo error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Internal server error'
    });
  }
});

module.exports = router;
