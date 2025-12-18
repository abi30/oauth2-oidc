# Database Migration Guide

This guide explains how to migrate your database schema to the MySQL server running in Docker.

## Prerequisites

1. **Docker Compose services running:**
   ```bash
   docker-compose up -d
   ```

2. **Verify MySQL is running:**
   ```bash
   docker-compose ps
   ```

3. **Check MySQL logs (if needed):**
   ```bash
   docker-compose logs mysql
   ```

## Step 1: Configure Environment Variables

Create a `.env` file in the `backend` directory with the following configuration:

```env
# Database Configuration (for Docker MySQL)
DB_HOST=localhost
DB_USER=oauth2_user
DB_PASSWORD=oauth2_password
DB_NAME=oauth2_oidc

# Server Configuration
PORT=3001
NODE_ENV=development

# Frontend URL
FRONTEND_URL=http://localhost:3000

# Session Secret
SESSION_SECRET=your-session-secret-change-in-production

# OAuth2/OIDC Configuration
ISSUER=http://localhost:3001
```

**Note:** If your backend is also running in Docker, use `DB_HOST=mysql` instead of `localhost`.

## Step 2: Install Dependencies

Make sure all backend dependencies are installed:

```bash
cd backend
npm install
```

## Step 3: Run Migration

You have **three options** to migrate the database:

### Option 1: Using the Migration Script (Recommended)

Run the standalone migration script:

```bash
cd backend
npm run migrate
```

Or directly:

```bash
cd backend
node migrate.js
```

### Option 2: Start the Backend Server

The backend server automatically runs migrations on startup:

```bash
cd backend
npm start
```

The server will:
1. Connect to the database
2. Create the database if it doesn't exist
3. Create all tables
4. Start the server

### Option 3: Manual Migration via MySQL CLI

Connect to MySQL and run the SQL commands manually:

```bash
# Connect to MySQL container
docker-compose exec mysql mysql -u root -prootpassword oauth2_oidc
```

Then you can manually create tables or import SQL files.

## Step 4: Verify Migration

### Check via phpMyAdmin

1. Open http://localhost:8080 in your browser
2. Login with:
   - **Username:** `root`
   - **Password:** `rootpassword`
3. Select the `oauth2_oidc` database
4. You should see these tables:
   - `users`
   - `oauth_clients`
   - `auth_codes`
   - `tokens`

### Check via MySQL CLI

```bash
docker-compose exec mysql mysql -u root -prootpassword -e "USE oauth2_oidc; SHOW TABLES;"
```

Expected output:
```
+----------------------+
| Tables_in_oauth2_oidc|
+----------------------+
| auth_codes          |
| oauth_clients       |
| tokens              |
| users               |
+----------------------+
```

## Troubleshooting

### Error: "ECONNREFUSED" or "Can't connect to MySQL server"

**Solution:**
1. Make sure Docker containers are running:
   ```bash
   docker-compose ps
   ```
2. Check if MySQL is healthy:
   ```bash
   docker-compose logs mysql
   ```
3. Wait a few seconds for MySQL to fully start
4. Verify the port isn't blocked:
   ```bash
   # On Windows
   netstat -an | findstr 3306
   
   # On Linux/Mac
   netstat -an | grep 3306
   ```

### Error: "Access denied for user"

**Solution:**
1. Check your `.env` file has correct credentials:
   - `DB_USER=oauth2_user`
   - `DB_PASSWORD=oauth2_password`
2. Verify the user exists in MySQL:
   ```bash
   docker-compose exec mysql mysql -u root -prootpassword -e "SELECT User FROM mysql.user;"
   ```

### Error: "Unknown database"

**Solution:**
The migration script should create the database automatically. If it doesn't:
1. Manually create the database:
   ```bash
   docker-compose exec mysql mysql -u root -prootpassword -e "CREATE DATABASE IF NOT EXISTS oauth2_oidc;"
   ```
2. Run the migration again

### Tables already exist

If you see "Table already exists" errors, that's normal! The migration uses `CREATE TABLE IF NOT EXISTS`, so it's safe to run multiple times.

## Re-running Migrations

The migration script is **idempotent** - you can run it multiple times safely. It uses `CREATE TABLE IF NOT EXISTS`, so:
- Existing tables won't be affected
- Missing tables will be created
- No data will be lost

## Resetting the Database

⚠️ **WARNING:** This will delete all data!

If you need to start fresh:

```bash
# Stop containers and remove volumes
docker-compose down -v

# Start containers again
docker-compose up -d

# Wait for MySQL to start, then run migration
cd backend
npm run migrate
```

## Database Schema

The migration creates the following tables:

### `users`
- Stores user accounts (email, password hash, profile info)

### `oauth_clients`
- Stores OAuth2 client applications
- Links to users via `owner_user_id`

### `auth_codes`
- Stores authorization codes for OAuth2 flow
- Supports PKCE (code challenge)

### `tokens`
- Stores access tokens and refresh tokens
- Tracks token expiration and revocation

## Next Steps

After successful migration:

1. **Start your backend server:**
   ```bash
   cd backend
   npm start
   ```

2. **Verify the API is working:**
   ```bash
   curl http://localhost:3001/health
   ```

3. **Test registration:**
   - Open your frontend
   - Register a new account
   - Check phpMyAdmin to see the user in the database

## Additional Resources

- [Docker Compose Documentation](https://docs.docker.com/compose/)
- [MySQL Documentation](https://dev.mysql.com/doc/)
- [phpMyAdmin Documentation](https://www.phpmyadmin.net/docs/)

