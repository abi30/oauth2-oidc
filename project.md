# Project Specification: Node.js OAuth2 & OIDC Provider (MVP)

## 1. Project Overview

**Objective:** Build a production-ready MVP of an OAuth2.0 and OpenID Connect (OIDC) Identity Provider (IdP) with strict role-based access control.

### Core Functionality:

1. **Identity Provider (IdP):** Centralized user management with strict role separation between Developers and End Users.
2. **Developer Portal:** A restricted dashboard where only users with the `developer` role can register OAuth Clients, manage secrets, and view analytics.
3. **SSO (Single Sign-On):** End users can register/login into client apps via OAuth2 SSO flow using `login_challenge` and `register_challenge`. Standard users are strictly blocked from accessing the Developer Dashboard.

### User Types:

1. **Developers:** Users who create and manage OAuth clients (client_id/client_secret)
   - Register via: `/developer/register`
   - Login via: `/developer/login`
   - Access: Developer Dashboard (`/developer/dashboard`)
   - Role: `'developer'`

2. **End Users:** Users who register/login into client applications via OAuth2 SSO
   - Register via: `/register` (with `register_challenge` during OAuth flow)
   - Login via: `/login` (with `login_challenge` during OAuth flow)
   - Access: Client applications (via OAuth tokens)
   - Role: `'user'`

---

## 2. Tech Stack

- **Backend:** Node.js, Express.js
- **Database:** MySQL (using mysql2)
- **Security:** bcrypt (password hashing), jsonwebtoken (JWTs), crypto (PKCE/Opaque tokens)
- **Frontend:** React (Vite) + Tailwind CSS
- **Key Management:** node-jose (for managing JWKS and signing)

---

## 3. Database Schema (MySQL)

### A. users (Resource Owners & Developers)

Stores all accounts. The `role` column dictates access level.

```sql
CREATE TABLE users (
   id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
   email VARCHAR(255) UNIQUE NOT NULL,
   password_hash VARCHAR(255) NOT NULL,
   full_name VARCHAR(100),
   role ENUM('developer', 'user') DEFAULT 'user', -- CRITICAL: Segregates access
   email_verified BOOLEAN DEFAULT FALSE,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Role Values:**
- `'user'`: Default role for end users registering via OAuth flow
- `'developer'`: Explicit role for developers who create OAuth clients

### B. oauth_clients (The Registered Apps)

Stores the applications allowed to ask for tokens. Must be created by a user with `role='developer'`.

```sql
CREATE TABLE oauth_clients (
   client_id VARCHAR(64) PRIMARY KEY,
   client_secret VARCHAR(255) NOT NULL, -- Hashed in production!
   client_name VARCHAR(100) NOT NULL,
   owner_user_id CHAR(36) NOT NULL, -- Must link to a user with role='developer'
   redirect_uris TEXT NOT NULL, -- Comma-separated list of allowed callbacks
   logo_url VARCHAR(255),
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   FOREIGN KEY (owner_user_id) REFERENCES users(id)
);
```

### C. auth_codes (Temporary Artifacts)

Stores the short-lived codes generated during the `/oauth/authorize` step.

```sql
CREATE TABLE auth_codes (
   code VARCHAR(255) PRIMARY KEY,
   client_id VARCHAR(64) NOT NULL,
   user_id CHAR(36) NOT NULL,
   redirect_uri VARCHAR(255) NOT NULL,
   scope VARCHAR(255),
   code_challenge VARCHAR(255), -- For PKCE
   code_challenge_method VARCHAR(10) DEFAULT 'S256',
   expires_at TIMESTAMP NOT NULL,
   used BOOLEAN DEFAULT FALSE,
   FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id),
   FOREIGN KEY (user_id) REFERENCES users(id)
);
```

### D. tokens (Access & Refresh Tokens)

Stores the active sessions for APIs.

```sql
CREATE TABLE tokens (
   id INT AUTO_INCREMENT PRIMARY KEY,
   access_token VARCHAR(1024) NOT NULL, -- Large size for JWT
   refresh_token VARCHAR(255) UNIQUE,
   client_id VARCHAR(64) NOT NULL,
   user_id CHAR(36) NOT NULL,
   scope VARCHAR(255),
   expires_at TIMESTAMP NOT NULL,
   revoked BOOLEAN DEFAULT FALSE,
   FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id),
   FOREIGN KEY (user_id) REFERENCES users(id)
);
```

### E. oauth_challenges (Login & Register Challenges)

Stores temporary challenges for OAuth flow state management. Used for `login_challenge` and `register_challenge`.

```sql
CREATE TABLE oauth_challenges (
   challenge VARCHAR(512) PRIMARY KEY,
   challenge_type ENUM('login', 'register') NOT NULL,
   client_id VARCHAR(64) NOT NULL,
   redirect_uri VARCHAR(255) NOT NULL,
   response_type VARCHAR(20) NOT NULL,
   scope VARCHAR(255),
   state VARCHAR(255),
   code_challenge VARCHAR(255),
   code_challenge_method VARCHAR(10) DEFAULT 'S256',
   expires_at TIMESTAMP NOT NULL,
   used BOOLEAN DEFAULT FALSE,
   user_id CHAR(36), -- Set after login/register
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id),
   FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
```

**Purpose:** Links login/register actions to original OAuth authorization requests, enabling stateless OAuth flow continuation.

---

## 4. API Endpoints Specification

### Group 1: The Developer Portal API (Restricted)

**Strictly for users where `role === 'developer'`.** Middleware `requireDeveloperRole` must be applied.

#### POST /api/dashboard/register
- **Purpose:** Register as a developer to create OAuth clients
- **Input:** `{ email, password, full_name }`
- **Logic:**
  - Create user with `role = 'developer'` (hardcoded, ignores any input)
  - Generate JWT token for dashboard access
  - Set session
- **Response (200 OK):**
  ```json
  {
    "message": "Developer registered successfully",
    "user": {
      "id": "...",
      "email": "...",
      "full_name": "...",
      "role": "developer",
      "email_verified": false,
      "created_at": "..."
    },
    "token": "...",
    "dashboard_access": true
  }
  ```
- **Note:** No challenge support (not part of OAuth flow)

#### POST /api/dashboard/login
- **Purpose:** Login to developer dashboard
- **Input:** `{ email, password }`
- **Logic:**
  - Authenticate password
  - **Critical Check:** `if (user.role !== 'developer') return 403 Forbidden`
  - Generate JWT token for dashboard access
  - Set session
- **Response (200 OK):**
  ```json
  {
    "message": "Login successful",
    "user": {
      "id": "...",
      "email": "...",
      "full_name": "...",
      "role": "developer",
      "email_verified": true,
      "created_at": "..."
    },
    "token": "...",
    "dashboard_access": true
  }
  ```
- **Response (403 Forbidden):**
  ```json
  {
    "error": "access_denied",
    "error_description": "Developer role required. Please register as a developer."
  }
  ```
- **Note:** No challenge support (not part of OAuth flow)

#### GET /api/dashboard/me
- **Purpose:** Get current developer info
- **Middleware:** `authenticateToken` + `requireDeveloperRole`
- **Response:** Developer user object with role

#### POST /api/clients
- **Purpose:** Create a new OAuth Client
- **Middleware:** `authenticateToken` + `requireDeveloperRole`
- **Input:** `{ client_name, redirect_uris, logo_url }`
- **Logic:** Generate `client_id` and `client_secret`, link to developer

#### GET /api/clients
- **Purpose:** List apps owned by this developer
- **Middleware:** `authenticateToken` + `requireDeveloperRole`
- **Response:** Array of client objects

#### PUT /api/clients/:id
- **Purpose:** Update client (redirect URIs, etc.)
- **Middleware:** `authenticateToken` + `requireDeveloperRole`

#### DELETE /api/clients/:id
- **Purpose:** Delete client
- **Middleware:** `authenticateToken` + `requireDeveloperRole`

---

### Group 2: The OAuth2 / OIDC Endpoints (Public/User Facing)

Used by Client Apps and Standard Users during OAuth SSO flow.

#### User Authentication (Standard Users)

##### POST /api/register
- **Purpose:** Registration for end-users coming from client apps (OAuth flow)
- **Input:** `{ email, password, full_name, register_challenge }`
- **Logic:**
  - Create user with `role = 'user'` (hardcoded, ignores any input)
  - **If `register_challenge` provided:**
    - Validate challenge (not expired, not used)
    - Mark challenge as used and set `user_id`
    - Redirect to `/oauth/authorize?challenge=...` (HTTP 302)
    - OAuth flow continues automatically
  - **If no challenge:** Return JSON response (normal registration)
- **Response (with challenge):** HTTP 302 Redirect (no JSON)
- **Response (without challenge - 201 Created):**
  ```json
  {
    "message": "User registered successfully",
    "user": {
      "id": "...",
      "email": "...",
      "full_name": "...",
      "role": "user",
      "email_verified": false,
      "created_at": "..."
    },
    "token": "..."
  }
  ```

##### POST /api/login
- **Purpose:** Login for SSO (OAuth flow) or normal login
- **Input:** `{ email, password, login_challenge }`
- **Logic:**
  - Authenticate password
  - Works for both roles (developer and user) for SSO purposes
  - **If `login_challenge` provided:**
    - Validate challenge (not expired, not used)
    - Mark challenge as used and set `user_id`
    - Redirect to `/oauth/authorize?challenge=...` (HTTP 302)
    - OAuth flow continues automatically
  - **If no challenge:** Return JSON response (normal login)
- **Response (with challenge):** HTTP 302 Redirect (no JSON)
- **Response (without challenge - 200 OK):**
  ```json
  {
    "message": "Login successful",
    "user": {
      "id": "...",
      "email": "...",
      "full_name": "...",
      "role": "user" or "developer",
      "email_verified": true,
      "created_at": "..."
    },
    "token": "..."
  }
  ```

##### GET /api/me
- **Purpose:** Get current user info (works for both roles)
- **Middleware:** `authenticateToken`
- **Response:** User object with role

##### GET /api/session
- **Purpose:** Check session status
- **Response:** `{ authenticated: true/false, userId, userEmail }`

---

#### OAuth2/OIDC Endpoints

##### GET /oauth/authorize
- **Purpose:** Authorization endpoint for OAuth2 flow
- **Input (Query Params):**
  - `client_id` (required, unless challenge provided)
  - `redirect_uri` (required, unless challenge provided)
  - `response_type=code` (required, unless challenge provided)
  - `scope` (optional)
  - `state` (optional, for CSRF protection)
  - `code_challenge` (optional, for PKCE)
  - `code_challenge_method=S256` (optional, default S256)
  - `challenge` (optional, from login/register flow)

**Flow Logic:**

1. **If `challenge` parameter provided:**
   - Look up challenge in `oauth_challenges` table
   - Verify: `used = true`, `user_id IS NOT NULL`, `expires_at > NOW()`
   - Use challenge data for all OAuth parameters
   - Set session `userId` from challenge
   - Generate authorization code
   - Redirect to `redirect_uri` with `code` and `state`

2. **If no challenge and user not logged in:**
   - Generate `login_challenge` and `register_challenge`
   - Store both in `oauth_challenges` table with OAuth request parameters
   - Redirect to frontend login page: `/login?login_challenge=...&register_challenge=...`

3. **If no challenge and user logged in:**
   - Validate OAuth parameters
   - Generate authorization code
   - Redirect to `redirect_uri` with `code` and `state`

**Response:** HTTP 302 Redirect (to client app or login page)

##### POST /oauth/token
- **Purpose:** Exchange authorization code for tokens
- **Input:** `{ grant_type='authorization_code', code, client_id, client_secret, redirect_uri, code_verifier }`
- **Logic:**
  - Verify authorization code (not expired, not used)
  - Verify `client_secret` and `redirect_uri`
  - Verify PKCE if `code_challenge` was provided
  - Mark code as used
  - Generate Access Token (JWT with `aud` claim)
  - Generate ID Token (JWT with user profile)
  - Generate Refresh Token (opaque string)
  - Store tokens in database
- **Response (200 OK):**
  ```json
  {
    "access_token": "...",
    "token_type": "Bearer",
    "expires_in": 7200,
    "refresh_token": "...",
    "id_token": "...",
    "scope": "openid profile email"
  }
  ```

##### GET /oauth/userinfo
- **Purpose:** Get user information using access token
- **Input:** Header `Authorization: Bearer <access_token>`
- **Logic:**
  - Verify access token (JWT signature, expiration)
  - Extract `user_id` from token
  - Return user profile
- **Response (200 OK):**
  ```json
  {
    "sub": "user_id",
    "email": "user@example.com",
    "name": "Full Name",
    "email_verified": true
  }
  ```

##### GET /oauth/challenge/:challenge
- **Purpose:** Get challenge information (for frontend to display client name)
- **Input:** Challenge string in URL
- **Response (200 OK):**
  ```json
  {
    "challenge": "...",
    "challenge_type": "login" or "register",
    "client": {
      "client_id": "...",
      "client_name": "My App",
      "logo_url": "..."
    },
    "scope": "openid profile email",
    "used": false
  }
  ```

##### GET /.well-known/jwks.json
- **Purpose:** JWKS endpoint for token validation
- **Response:** JSON Web Key Set (public keys)

##### GET /.well-known/openid-configuration
- **Purpose:** OIDC Discovery endpoint
- **Response:** OIDC configuration metadata

---

## 5. Frontend Structure (React)

The frontend handles two distinct responsibilities with separate routes.

### A. Developer Portal (The "Admin" Side)

**Routes:** `/developer/*`  
**Target Audience:** People building apps on your platform (developers)

#### 1. DeveloperRegisterPage.jsx
- **Route:** `/developer/register`
- **Action:** Calls `POST /api/dashboard/register`
- **Result:** Creates user with `role: 'developer'`
- **Redirect:** `/developer/dashboard` on success
- **Note:** No challenge support (not part of OAuth flow)

#### 2. DeveloperLoginPage.jsx
- **Route:** `/developer/login`
- **Action:** Calls `POST /api/dashboard/login`
- **Result:** Redirects to `/developer/dashboard` on success
- **Error Handling:** Shows 403 error if user is not a developer
- **Note:** No challenge support (not part of OAuth flow)

#### 3. DeveloperDashboard.jsx
- **Route:** `/developer/dashboard`
- **Guard:** Checks for developer role and valid token
- **Content:**
  - List of registered clients
  - Create new client modal
  - Client details view (show/hide secrets, edit redirect URIs)
  - Client management (update, delete)

---

### B. SSO Identity Provider (The "User" Side)

**Routes:** `/login`, `/register`, `/consent`  
**Target Audience:** End users of Client Apps (via OAuth2 SSO flow)

#### 1. LoginPage.jsx
- **Route:** `/login`
- **Context:** 
  - Redirected here when user tries to access a Client App (OAuth flow)
  - URL includes: `?login_challenge=...&register_challenge=...`
- **Action:** 
  - If `login_challenge` present: Uses form submission (not axios) to allow server-side redirect
  - Calls `POST /api/login` with `login_challenge`
  - Backend redirects to OAuth flow automatically
- **Result:** User logs in and continues OAuth flow → Gets access to Client App

#### 2. RegisterPage.jsx
- **Route:** `/register`
- **Context:**
  - Usually reached via "Create Account" link on the SSO Login page
  - URL includes: `?login_challenge=...&register_challenge=...`
- **Action:**
  - If `register_challenge` present: Uses form submission (not axios) to allow server-side redirect
  - Calls `POST /api/register` with `register_challenge`
  - Backend redirects to OAuth flow automatically
- **Result:** User registers (role='user') and continues OAuth flow → Gets access to Client App

#### 3. ConsentScreen.jsx
- **Route:** `/consent`
- **Context:** Shown after login if the user hasn't approved the app yet
- **Content:** "Authorize [AppName]?" with Allow/Deny buttons

---

## 6. Security Implementation Notes

### 1. Role Enforcement
- **Critical Check:** `POST /api/dashboard/login` must reject login if `role !== 'developer'`
- **Middleware:** `requireDeveloperRole` middleware on all `/api/dashboard/*` and `/api/clients/*` endpoints
- **Frontend:** Developer routes should check role before rendering

### 2. Challenge Security
- Challenges are cryptographically secure (256 bits, base64url encoded)
- Challenges expire after 10 minutes
- Challenges are single-use (marked as `used = true` after use)
- Challenges link login/register to original OAuth request

### 3. Audience (aud) Isolation
- Access Tokens MUST contain an `aud` claim matching the Client ID
- Prevents token issued for "Client A" from being accepted by "Client B's" API

### 4. Client Secrets
- Stored as hash (bcrypt) in production
- Shown once during client creation
- Never returned in API responses after initial creation

### 5. PKCE (Proof Key for Code Exchange)
- Mandatory for public clients (SPA/Mobile)
- Uses `code_challenge` and `code_verifier`
- Method: S256 (SHA256)

### 6. Strict Redirect URI Matching
- Exact string matching only
- No wildcards allowed in database
- Validated against stored `redirect_uris` for each client

### 7. Key Rotation (JWKS)
- Use `node-jose` to generate Key Store
- Do not hardcode private key
- Load from secure environment or key management system

---

## 7. Flow Examples

### Developer Registration Flow:
```
User → /developer/register 
→ POST /api/dashboard/register 
→ Creates user with role='developer' 
→ Returns JSON with token
→ Frontend redirects to /developer/dashboard
→ Developer can create/manage OAuth clients
```

### End User OAuth Registration Flow (into client app):
```
User tries to access Client App 
→ Client App redirects to /oauth/authorize?client_id=...&redirect_uri=... 
→ User not logged in 
→ Server generates login_challenge & register_challenge 
→ Redirects to /register?register_challenge=...&login_challenge=... 
→ User registers → POST /api/register (with register_challenge, role='user') 
→ Backend redirects to /oauth/authorize?challenge=... 
→ OAuth flow continues → Generates auth code 
→ Redirects to client app: http://localhost:5000/callback?code=...&state=... 
→ User gets access to Client App
```

### End User OAuth Login Flow (into client app):
```
User tries to access Client App 
→ Client App redirects to /oauth/authorize?client_id=...&redirect_uri=... 
→ User not logged in 
→ Server generates login_challenge & register_challenge 
→ Redirects to /login?login_challenge=...&register_challenge=... 
→ User logs in → POST /api/login (with login_challenge) 
→ Backend redirects to /oauth/authorize?challenge=... 
→ OAuth flow continues → Generates auth code 
→ Redirects to client app: http://localhost:5000/callback?code=...&state=... 
→ User gets access to Client App
```

### Developer Login Flow (separate from OAuth):
```
Developer → /developer/login 
→ POST /api/dashboard/login 
→ Validates credentials and checks role='developer' 
→ Returns JSON with token and dashboard_access: true
→ Frontend redirects to /developer/dashboard
→ Developer can manage OAuth clients
```

---

## 8. Response Examples

### Developer Login Response:
```json
{
  "message": "Login successful",
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "developer@example.com",
    "full_name": "John Developer",
    "role": "developer",
    "email_verified": true,
    "created_at": "2024-01-15T10:30:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "dashboard_access": true
}
```

### End User Login Response (Normal - no challenge):
```json
{
  "message": "Login successful",
  "user": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "email": "user@example.com",
    "full_name": "Jane User",
    "role": "user",
    "email_verified": false,
    "created_at": "2024-01-20T14:20:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### End User Login Response (OAuth Flow - with challenge):
- **No JSON response**
- **HTTP 302 Redirect** to `/oauth/authorize?challenge=...`
- Browser automatically follows redirects
- Final destination: Client app callback URL with authorization code

---

## 9. Migration Notes

1. **Add `role` column to `users` table:**
   ```sql
   ALTER TABLE users ADD COLUMN role ENUM('developer', 'user') DEFAULT 'user';
   ```
   - Existing users will have `role = 'user'` (default)
   - New developers must register via `/api/dashboard/register`

2. **Add `oauth_challenges` table:**
   - Already implemented for `login_challenge` and `register_challenge`
   - No migration needed if already created

3. **Backward Compatibility:**
   - Existing OAuth flows continue to work
   - Existing users can still use OAuth SSO
   - New developer registration is separate flow

---

## 10. Key Differences Summary

| Feature | Developer Portal | SSO/User Auth |
|---------|-----------------|---------------|
| **Registration** | `/developer/register` | `/register` (with challenge) |
| **Login** | `/developer/login` | `/login` (with challenge) |
| **Challenge Support** | ❌ No | ✅ Yes |
| **Role** | `'developer'` | `'user'` |
| **Access** | Developer Dashboard | Client Apps (via OAuth) |
| **Response Type** | JSON | Redirect (OAuth) or JSON (normal) |
| **Purpose** | Create/manage OAuth clients | Access client applications |

---

**Note:** This specification maintains the `login_challenge` and `register_challenge` functionality for OAuth SSO flows while adding role-based separation for developers and end users.
