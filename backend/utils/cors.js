const { pool } = require('../config/database');

// Dynamic CORS origins - loaded from database (all client redirect_uris)
let allowedOrigins = new Set([
  process.env.FRONTEND_URL || 'http://localhost:3000', // Main OAuth frontend
  ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()) : [])
].filter(Boolean));

// Function to load allowed origins from database (from all client redirect_uris)
const loadAllowedOriginsFromDB = async () => {
  try {
    const [clients] = await pool.execute('SELECT redirect_uris FROM oauth_clients');
    
    const origins = new Set([
      process.env.FRONTEND_URL || 'http://localhost:3000', // Always include main frontend
      ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()) : [])
    ].filter(Boolean));
    
    // Extract origins from all redirect URIs
    clients.forEach(client => {
      if (client.redirect_uris) {
        const uris = client.redirect_uris.split(',').map(uri => uri.trim());
        uris.forEach(uri => {
          try {
            const url = new URL(uri);
            // Extract origin (protocol + host + port)
            origins.add(url.origin);
          } catch (e) {
            // Invalid URL, skip it
            console.warn(`Invalid redirect URI in database: ${uri}`);
          }
        });
      }
    });
    
    allowedOrigins = origins;
    console.log(`✅ Loaded ${allowedOrigins.size} allowed CORS origins from database`);
    console.log(`   Origins: ${Array.from(allowedOrigins).join(', ')}`);
    return allowedOrigins;
  } catch (error) {
    console.error('Error loading CORS origins from database:', error);
    // Continue with default origins if DB query fails
    return allowedOrigins;
  }
};

// Get current allowed origins
const getAllowedOrigins = () => {
  return allowedOrigins;
};

// CORS middleware factory
const createCORSMiddleware = () => {
  return (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    // In development, allow all origins for easier testing
    if (process.env.NODE_ENV === 'development') {
      return callback(null, true);
    }
    
    // Check against dynamically loaded origins from database
    if (allowedOrigins.has(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked origin: ${origin} (not in allowed list)`);
      callback(new Error('Not allowed by CORS'));
    }
  };
};

module.exports = {
  loadAllowedOriginsFromDB,
  getAllowedOrigins,
  createCORSMiddleware
};

