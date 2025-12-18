#!/usr/bin/env node

/**
 * Database Migration Script
 * 
 * This script initializes the database schema by creating all necessary tables.
 * Run this script to migrate your database schema to the MySQL server.
 * 
 * Usage:
 *   node migrate.js
 *   or
 *   npm run migrate
 */

require('dotenv').config();
const { initializeDatabase } = require('./config/database');

async function migrate() {
  console.log('🔄 Starting database migration...');
  console.log(`📊 Connecting to database: ${process.env.DB_NAME || 'oauth2_oidc'}`);
  console.log(`🔗 Host: ${process.env.DB_HOST || 'localhost'}`);
  console.log(`👤 User: ${process.env.DB_USER || 'root'}`);
  console.log('');

  try {
    await initializeDatabase();
    console.log('');
    console.log('✅ Database migration completed successfully!');
    console.log('');
    console.log('📋 Created tables:');
    console.log('   - users');
    console.log('   - oauth_clients');
    console.log('   - auth_codes');
    console.log('   - tokens');
    console.log('   - oauth_challenges (login_challenge & register_challenge)');
    console.log('');
    process.exit(0);
  } catch (error) {
    console.error('');
    console.error('❌ Database migration failed!');
    console.error('');
    console.error('Error details:', error.message);
    console.error('');
    console.error('💡 Troubleshooting:');
    console.error('   1. Make sure MySQL server is running');
    console.error('   2. Check your .env file has correct database credentials');
    console.error('   3. Verify Docker containers are running: docker-compose ps');
    console.error('   4. Check database connection: docker-compose logs mysql');
    console.error('');
    process.exit(1);
  }
}

// Run migration
migrate();

