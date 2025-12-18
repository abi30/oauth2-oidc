const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'oauth2_oidc',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Initialize database schema
const initializeDatabase = async () => {
  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || ''
    });

    // Create database if it doesn't exist
    await connection.execute(`CREATE DATABASE IF NOT EXISTS ${process.env.DB_NAME || 'oauth2_oidc'}`);
    await connection.end();

    const db = await pool.getConnection();
    
    // Create users table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(100),
        role ENUM('developer', 'user') DEFAULT 'user',
        email_verified BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add role column if it doesn't exist (for existing databases)
    try {
      await db.execute(`
        ALTER TABLE users 
        ADD COLUMN role ENUM('developer', 'user') DEFAULT 'user'
      `);
    } catch (error) {
      // Column already exists, ignore error
      if (!error.message.includes('Duplicate column name')) {
        console.warn('Could not add role column (may already exist):', error.message);
      }
    }

    // Create oauth_clients table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS oauth_clients (
        client_id VARCHAR(64) PRIMARY KEY,
        client_secret VARCHAR(255) NOT NULL,
        client_name VARCHAR(100) NOT NULL,
        owner_user_id CHAR(36) NOT NULL,
        redirect_uris TEXT NOT NULL,
        logo_url VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (owner_user_id) REFERENCES users(id)
      )
    `);

    // Create auth_codes table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS auth_codes (
        code VARCHAR(255) PRIMARY KEY,
        client_id VARCHAR(64) NOT NULL,
        user_id CHAR(36) NOT NULL,
        redirect_uri VARCHAR(255) NOT NULL,
        scope VARCHAR(255),
        code_challenge VARCHAR(255),
        code_challenge_method VARCHAR(10) DEFAULT 'S256',
        expires_at TIMESTAMP NOT NULL,
        used BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    // Create tokens table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        access_token VARCHAR(1024) NOT NULL,
        refresh_token VARCHAR(255) UNIQUE,
        client_id VARCHAR(64) NOT NULL,
        user_id CHAR(36) NOT NULL,
        scope VARCHAR(255),
        expires_at TIMESTAMP NOT NULL,
        revoked BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    // Create oauth_challenges table for login_challenge and register_challenge
    await db.execute(`
      CREATE TABLE IF NOT EXISTS oauth_challenges (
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
        user_id CHAR(36),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    db.release();
    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Database initialization error:', error);
    throw error;
  }
};

module.exports = { pool, initializeDatabase };
