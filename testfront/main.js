// OAuth2 Configuration
const OAUTH_SERVER = 'http://localhost:3001';
const CLIENT_ID = '780f33ff00cd0bd66b6ec50dafa43a972f6a014679a6082ab0ed0dbca409f873';
const CLIENT_SECRET = '7465de7cc8b3605bd89b5620339178c810264d318fe8cfd416b8be6d152b07ffd7c05c4bd9e5aadb4c140f0a7d90768903cb05c005f504654701689ae1d351e4';
const REDIRECT_URI = 'http://localhost:5000/callback';
const SCOPE = 'openid profile email';

// State management
let accessToken = null;
let userInfo = null;
let tokens = null;

// Check if we're on the callback page
const urlParams = new URLSearchParams(window.location.search);
const path = window.location.pathname;

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  if (path === '/callback') {
    handleCallback();
  } else {
    checkAuthStatus();
  }
});

// Check if user is already authenticated
async function checkAuthStatus() {
  const storedToken = localStorage.getItem('access_token');
  const storedUserInfo = localStorage.getItem('user_info');
  
  if (storedToken && storedUserInfo) {
    accessToken = storedToken;
    userInfo = JSON.parse(storedUserInfo);
    showDashboard();
  } else {
    showLogin();
  }
}

// Show login page
function showLogin() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <h1>OAuth2 Test Client</h1>
    <p class="subtitle">Click the button below to authenticate with the OAuth2 server</p>
    <button class="btn" onclick="startOAuthFlow()">Login with OAuth2</button>
  `;
}

// Start OAuth2 authorization flow
window.startOAuthFlow = function() {
  // Generate state for CSRF protection
  const state = generateRandomString(32);
  sessionStorage.setItem('oauth_state', state);
  
  // Build authorization URL
  const authUrl = new URL(`${OAUTH_SERVER}/oauth/authorize`);
  authUrl.searchParams.set('client_id', CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', SCOPE);
  authUrl.searchParams.set('state', state);
  
  // Redirect to authorization server
  window.location.href = authUrl.toString();
};

// Handle OAuth2 callback
async function handleCallback() {
  const app = document.getElementById('app');
  
  // Show loading state
  app.innerHTML = `
    <h1>Processing...</h1>
    <div class="spinner"></div>
    <p class="loading">Completing authentication...</p>
  `;
  
  // Get authorization code from URL
  const code = urlParams.get('code');
  const state = urlParams.get('state');
  const error = urlParams.get('error');
  const errorDescription = urlParams.get('error_description');
  
  // Check for errors
  if (error) {
    // If error is login_required or user not found, redirect to registration
    if (error === 'login_required' || error === 'user_not_found') {
      showRegistration();
      return;
    }
    showError(error, errorDescription);
    return;
  }
  
  // Validate state
  const storedState = sessionStorage.getItem('oauth_state');
  if (!state || state !== storedState) {
    showError('invalid_state', 'State parameter mismatch. Possible CSRF attack.');
    return;
  }
  
  sessionStorage.removeItem('oauth_state');
  
  if (!code) {
    showError('missing_code', 'Authorization code not found in callback URL.');
    return;
  }
  
  try {
    // Exchange authorization code for tokens
    const tokenResponse = await fetch(`${OAUTH_SERVER}/oauth/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT_URI
      })
    });
    
    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      // If user not found, show registration
      if (errorData.error === 'user_not_found' || errorData.error_description?.includes('not found')) {
        showRegistration();
        return;
      }
      throw new Error(errorData.error_description || errorData.error || 'Token exchange failed');
    }
    
    tokens = await tokenResponse.json();
    accessToken = tokens.access_token;
    
    // Store token
    localStorage.setItem('access_token', accessToken);
    if (tokens.refresh_token) {
      localStorage.setItem('refresh_token', tokens.refresh_token);
    }
    
    // Get user info
    try {
      const userResponse = await fetch(`${OAUTH_SERVER}/oauth/userinfo`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });
      
      if (userResponse.ok) {
        userInfo = await userResponse.json();
        localStorage.setItem('user_info', JSON.stringify(userInfo));
      } else if (userResponse.status === 401 || userResponse.status === 404) {
        // User not registered - show registration form
        showRegistration();
        return;
      } else {
        throw new Error('Failed to fetch user info');
      }
    } catch (userError) {
      console.error('User info error:', userError);
      // If user info fails but we have tokens, still show dashboard
      userInfo = { sub: 'unknown', email: 'unknown' };
    }
    
    // Redirect to main page to show dashboard
    window.location.href = '/';
    
  } catch (error) {
    console.error('Token exchange error:', error);
    console.error('Full error:', error);
    
    // Check if it's a network/CORS error
    if (error.message === 'Failed to fetch' || error.name === 'TypeError') {
      showError(
        'token_exchange_failed', 
        'Unable to connect to OAuth server. Please check:\n' +
        '1. OAuth server is running on http://localhost:3001\n' +
        '2. CORS is properly configured\n' +
        '3. Network connection is working'
      );
      return;
    }
    
    // Check if error indicates user not registered
    if (error.message.includes('not found') || error.message.includes('user_not_found')) {
      showRegistration();
    } else {
      showError('token_exchange_failed', error.message || 'Failed to exchange authorization code for tokens');
    }
  }
}

// Show dashboard
function showDashboard() {
  const app = document.getElementById('app');
  
  app.innerHTML = `
    <div class="dashboard">
      <h2>Hello Dashboard</h2>
      
      <div class="user-info">
        <h3 style="margin-bottom: 12px; color: #333;">User Information</h3>
        <p><strong>User ID:</strong> ${userInfo?.sub || 'N/A'}</p>
        <p><strong>Email:</strong> ${userInfo?.email || 'N/A'}</p>
        <p><strong>Name:</strong> ${userInfo?.name || 'N/A'}</p>
        <p><strong>Email Verified:</strong> ${userInfo?.email_verified ? 'Yes' : 'No'}</p>
      </div>
      
      <div class="token-info">
        <h3>Access Token</h3>
        <pre>${accessToken ? accessToken.substring(0, 100) + '...' : 'N/A'}</pre>
      </div>
      
      <button class="btn" onclick="logout()" style="background: #dc2626;">Logout</button>
    </div>
  `;
}

// Logout
window.logout = async function() {
  try {
    // Call backend logout to clear server-side session
    await fetch(`${OAUTH_SERVER}/api/logout`, {
      method: 'POST',
      credentials: 'include' // Include cookies for session
    });
  } catch (error) {
    console.error('Logout API call failed:', error);
    // Continue with client-side cleanup even if API call fails
  }
  
  // Clear client-side storage
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user_info');
  accessToken = null;
  userInfo = null;
  tokens = null;
  
  // Redirect to home page
  window.location.href = '/';
};

// Show registration form
function showRegistration() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <h1>Registration Required</h1>
    <p class="subtitle">Please create an account to continue</p>
    <div id="registrationForm" style="text-align: left; max-width: 400px; margin: 0 auto;">
      <div style="margin-bottom: 16px;">
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #333;">Email</label>
        <input type="email" id="regEmail" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;" required>
      </div>
      <div style="margin-bottom: 16px;">
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #333;">Full Name</label>
        <input type="text" id="regName" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;">
      </div>
      <div style="margin-bottom: 24px;">
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #333;">Password</label>
        <input type="password" id="regPassword" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;" required>
      </div>
      <div id="regError" style="display: none; background: #fee2e2; color: #991b1b; padding: 12px; border-radius: 4px; margin-bottom: 16px;"></div>
      <button class="btn" onclick="handleRegistration()" style="width: 100%;">Register</button>
      <p style="text-align: center; margin-top: 16px; color: #666; font-size: 14px;">
        Already have an account? <a href="#" onclick="window.location.href='${OAUTH_SERVER}/login?next=' + encodeURIComponent(window.location.href); return false;" style="color: #2563eb;">Login</a>
      </p>
    </div>
  `;
}

// Handle registration
window.handleRegistration = async function() {
  const email = document.getElementById('regEmail').value;
  const fullName = document.getElementById('regName').value;
  const password = document.getElementById('regPassword').value;
  const errorDiv = document.getElementById('regError');
  
  if (!email || !password) {
    errorDiv.textContent = 'Email and password are required';
    errorDiv.style.display = 'block';
    return;
  }
  
  errorDiv.style.display = 'none';
  
  try {
    const response = await fetch(`${OAUTH_SERVER}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
        full_name: fullName || null
      })
    });
    
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error_description || errorData.error || 'Registration failed');
    }
    
    const data = await response.json();
    
    // After successful registration, redirect to login to set session
    // Then continue OAuth flow
    const state = sessionStorage.getItem('oauth_state') || generateRandomString(32);
    sessionStorage.setItem('oauth_state', state);
    
    // Build OAuth authorization URL
    const authUrl = new URL(`${OAUTH_SERVER}/oauth/authorize`);
    authUrl.searchParams.set('client_id', CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', SCOPE);
    authUrl.searchParams.set('state', state);
    
    // Redirect to login with the OAuth URL as next parameter
    // The login page will handle setting the session and then redirect to OAuth
    window.location.href = `${OAUTH_SERVER}/login?next=${encodeURIComponent(authUrl.toString())}`;
    
  } catch (error) {
    console.error('Registration error:', error);
    errorDiv.textContent = error.message;
    errorDiv.style.display = 'block';
  }
};

// Show error
function showError(error, description) {
  const app = document.getElementById('app');
  app.innerHTML = `
    <h1>Authentication Error</h1>
    <div class="error">
      <strong>Error:</strong> ${error}<br>
      ${description ? `<strong>Description:</strong> ${description}` : ''}
    </div>
    <button class="btn" onclick="window.location.href='/'">Go Back</button>
  `;
}

// Generate random string for state
function generateRandomString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
