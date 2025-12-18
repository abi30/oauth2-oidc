const { generateKeyPair, exportJWK } = require('jose');
const crypto = require('crypto');

class JWKSManager {
  constructor() {
    this.keys = [];
    this.currentKey = null;
    this.initializeKeys();
  }

  async initializeKeys() {
    try {
      // Generate RSA key pair for signing
      const { publicKey, privateKey } = await generateKeyPair('RS256', {
        modulusLength: 2048,
        extractable: true
      });

      this.currentKey = {
        kid: crypto.randomBytes(16).toString('hex'),
        alg: 'RS256',
        use: 'sig',
        kty: 'RSA',
        privateKey: privateKey,
        publicKey: publicKey,
        created: new Date()
      };

      // Convert to JWK format using jose's exportJWK
      const publicKeyJwk = await exportJWK(publicKey);
      this.keys.push({
        ...publicKeyJwk,
        kid: this.currentKey.kid,
        alg: 'RS256',
        use: 'sig'
      });

      console.log('JWKS initialized successfully');
    } catch (error) {
      console.error('JWKS initialization error:', error);
      throw error;
    }
  }

  getCurrentKey() {
    return this.currentKey;
  }

  getJWKS() {
    return {
      keys: this.keys
    };
  }

  async signJWT(payload) {
    if (!this.currentKey) {
      throw new Error('No signing key available');
    }

    const { SignJWT } = require('jose');
    const jwt = await new SignJWT(payload)
      .setProtectedHeader({ alg: 'RS256', kid: this.currentKey.kid })
      .setIssuedAt()
      .setExpirationTime('2h')
      .sign(this.currentKey.privateKey);

    return jwt;
  }

  async getPublicKey(kid) {
    const key = this.keys.find(k => k.kid === kid);
    if (!key) {
      throw new Error(`Key with kid ${kid} not found`);
    }
    return key;
  }

  rotateKey() {
    // Future implementation for key rotation
    console.log('Key rotation requested - not implemented yet');
  }
}

// Singleton instance
let jwksManager = null;

const getJWKSManager = () => {
  if (!jwksManager) {
    jwksManager = new JWKSManager();
  }
  return jwksManager;
};

module.exports = { getJWKSManager };
