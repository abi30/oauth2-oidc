# OAuth2 Test Client

A simple test frontend application that demonstrates OAuth2 authorization code flow with the OAuth2/OIDC server.

## Configuration

- **Port**: 5000
- **OAuth Server**: http://localhost:3001
- **Callback URL**: http://localhost:5000/callback
- **Client ID**: `780f33ff00cd0bd66b6ec50dafa43a972f6a014679a6082ab0ed0dbca409f873`
- **Client Secret**: `7465de7cc8b3605bd89b5620339178c810264d318fe8cfd416b8be6d152b07ffd7c05c4bd9e5aadb4c140f0a7d90768903cb05c005f504654701689ae1d351e4`

## Setup

1. Make sure the OAuth2 server is running on port 3001
2. Ensure the client is registered in the OAuth2 server with the callback URL: `http://localhost:5000/callback`
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

## Usage

1. Open http://localhost:5000 in your browser
2. Click "Login with OAuth2" button
3. You will be redirected to the OAuth2 server login page
4. If you don't have an account, you can register from the testfront (it will show a registration form if needed)
5. After successful authentication, you'll see the "Hello Dashboard" with your user information

## Features

- OAuth2 Authorization Code Flow
- Automatic token exchange
- User info display
- Registration form (if user not registered)
- Token storage in localStorage
- Logout functionality

## Flow

1. User clicks "Login with OAuth2"
2. Redirects to OAuth server `/oauth/authorize`
3. If not logged in, redirects to login page
4. After login, redirects back to `/callback` with authorization code
5. Exchanges code for access token
6. Fetches user info
7. Displays dashboard
