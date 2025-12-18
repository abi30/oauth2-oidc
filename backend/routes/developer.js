const express = require('express');
const { pool } = require('../config/database');
const { generateSecureRandom } = require('../utils/auth');
const { authenticateToken, requireDeveloperRole } = require('../middleware/auth');

const router = express.Router();

// Create new OAuth client
router.post('/clients', authenticateToken, requireDeveloperRole, async (req, res) => {
  try {
    // Ensure userId exists
    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Token missing user ID'
      });
    }

    const { client_name, redirect_uris, logo_url } = req.body;

    if (!client_name || !redirect_uris) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'client_name and redirect_uris are required'
      });
    }

    // Check if redirect_uris is empty array
    if (Array.isArray(redirect_uris) && redirect_uris.length === 0) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'At least one redirect URI is required'
      });
    }

    // Validate redirect_uris format (should be array or comma-separated string)
    let urisArray;
    if (Array.isArray(redirect_uris)) {
      urisArray = redirect_uris;
    } else if (typeof redirect_uris === 'string') {
      urisArray = redirect_uris.split(',').map(uri => uri.trim());
    } else {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'redirect_uris must be an array or comma-separated string'
      });
    }

    // Validate each URI
    for (const uri of urisArray) {
      try {
        new URL(uri);
      } catch {
        return res.status(400).json({
          error: 'invalid_request',
          error_description: `Invalid redirect URI: ${uri}`
        });
      }
    }

    const redirectUrisString = urisArray.join(',');
    const clientId = generateSecureRandom(32);
    const clientSecret = generateSecureRandom(64);

    // Create client
    await pool.execute(
      'INSERT INTO oauth_clients (client_id, client_secret, client_name, owner_user_id, redirect_uris, logo_url) VALUES (?, ?, ?, ?, ?, ?)',
      [clientId, clientSecret, client_name, req.user.userId, redirectUrisString, logo_url || null]
    );

    // Refresh CORS origins after creating new client
    try {
      const { loadAllowedOriginsFromDB } = require('../utils/cors');
      await loadAllowedOriginsFromDB();
    } catch (error) {
      console.warn('Failed to refresh CORS origins:', error);
      // Don't fail the request if CORS refresh fails
    }

    res.status(201).json({
      message: 'Client created successfully',
      client: {
        client_id: clientId,
        client_name: client_name,
        redirect_uris: urisArray,
        logo_url: logo_url || null,
        created_at: new Date()
      },
      client_secret: clientSecret // Only shown once!
    });

  } catch (error) {
    console.error('Create client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to create client'
    });
  }
});

// Get user's clients
router.get('/clients', authenticateToken, requireDeveloperRole, async (req, res) => {
  try {
    // Ensure userId exists
    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Token missing user ID'
      });
    }

    const [clients] = await pool.execute(
      'SELECT client_id, client_name, redirect_uris, logo_url, created_at FROM oauth_clients WHERE owner_user_id = ? ORDER BY created_at DESC',
      [req.user.userId]
    );

    // Parse redirect_uris back to array
    const formattedClients = clients.map(client => ({
      ...client,
      redirect_uris: client.redirect_uris.split(',')
    }));

    res.json({
      clients: formattedClients,
      total: formattedClients.length
    });

  } catch (error) {
    console.error('Get clients error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to get clients'
    });
  }
});

// Get specific client details
router.get('/clients/:clientId', authenticateToken, requireDeveloperRole, async (req, res) => {
  try {
    const { clientId } = req.params;

    const [clients] = await pool.execute(
      'SELECT client_id, client_name, redirect_uris, logo_url, created_at FROM oauth_clients WHERE client_id = ? AND owner_user_id = ?',
      [clientId, req.user.userId]
    );

    if (clients.length === 0) {
      return res.status(404).json({
        error: 'client_not_found',
        error_description: 'Client not found or access denied'
      });
    }

    const client = clients[0];
    client.redirect_uris = client.redirect_uris.split(',');

    res.json({ client });

  } catch (error) {
    console.error('Get client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to get client'
    });
  }
});

// Update client redirect URIs
router.put('/clients/:clientId', authenticateToken, requireDeveloperRole, async (req, res) => {
  try {
    const { clientId } = req.params;
    const { redirect_uris, client_name, logo_url } = req.body;

    // Verify ownership
    const [clients] = await pool.execute(
      'SELECT client_id FROM oauth_clients WHERE client_id = ? AND owner_user_id = ?',
      [clientId, req.user.userId]
    );

    if (clients.length === 0) {
      return res.status(404).json({
        error: 'client_not_found',
        error_description: 'Client not found or access denied'
      });
    }

    // Validate redirect_uris if provided
    if (redirect_uris) {
      let urisArray;
      if (Array.isArray(redirect_uris)) {
        urisArray = redirect_uris;
      } else if (typeof redirect_uris === 'string') {
        urisArray = redirect_uris.split(',').map(uri => uri.trim());
      } else {
        return res.status(400).json({
          error: 'invalid_request',
          error_description: 'redirect_uris must be an array or comma-separated string'
        });
      }

      // Validate each URI
      for (const uri of urisArray) {
        try {
          new URL(uri);
        } catch {
          return res.status(400).json({
            error: 'invalid_request',
            error_description: `Invalid redirect URI: ${uri}`
          });
        }
      }
    }

    // Build update query
    const updates = [];
    const values = [];

    if (client_name) {
      updates.push('client_name = ?');
      values.push(client_name);
    }

    if (redirect_uris) {
      updates.push('redirect_uris = ?');
      values.push(Array.isArray(redirect_uris) ? redirect_uris.join(',') : redirect_uris);
    }

    if (logo_url !== undefined) {
      updates.push('logo_url = ?');
      values.push(logo_url);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'No fields to update'
      });
    }

    values.push(clientId);

    await pool.execute(
      `UPDATE oauth_clients SET ${updates.join(', ')} WHERE client_id = ?`,
      values
    );

    // Refresh CORS origins after updating client redirect URIs
    if (redirect_uris) {
      try {
        const { loadAllowedOriginsFromDB } = require('../utils/cors');
        await loadAllowedOriginsFromDB();
      } catch (error) {
        console.warn('Failed to refresh CORS origins:', error);
        // Don't fail the request if CORS refresh fails
      }
    }

    // Get updated client
    const [updatedClients] = await pool.execute(
      'SELECT client_id, client_name, redirect_uris, logo_url, created_at FROM oauth_clients WHERE client_id = ?',
      [clientId]
    );

    const client = updatedClients[0];
    client.redirect_uris = client.redirect_uris.split(',');

    res.json({
      message: 'Client updated successfully',
      client
    });

  } catch (error) {
    console.error('Update client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to update client'
    });
  }
});

// Delete client
router.delete('/clients/:clientId', authenticateToken, requireDeveloperRole, async (req, res) => {
  try {
    const { clientId } = req.params;

    // Verify ownership
    const [clients] = await pool.execute(
      'SELECT client_id FROM oauth_clients WHERE client_id = ? AND owner_user_id = ?',
      [clientId, req.user.userId]
    );

    if (clients.length === 0) {
      return res.status(404).json({
        error: 'client_not_found',
        error_description: 'Client not found or access denied'
      });
    }

    // Delete client (cascade will handle related data)
    await pool.execute(
      'DELETE FROM oauth_clients WHERE client_id = ?',
      [clientId]
    );

    res.json({ message: 'Client deleted successfully' });

  } catch (error) {
    console.error('Delete client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to delete client'
    });
  }
});

// Generate new client secret
router.post('/clients/:clientId/rotate-secret', authenticateToken, requireDeveloperRole, async (req, res) => {
  try {
    const { clientId } = req.params;

    // Verify ownership
    const [clients] = await pool.execute(
      'SELECT client_id FROM oauth_clients WHERE client_id = ? AND owner_user_id = ?',
      [clientId, req.user.userId]
    );

    if (clients.length === 0) {
      return res.status(404).json({
        error: 'client_not_found',
        error_description: 'Client not found or access denied'
      });
    }

    const newClientSecret = generateSecureRandom(64);

    // Update client secret
    await pool.execute(
      'UPDATE oauth_clients SET client_secret = ? WHERE client_id = ?',
      [newClientSecret, clientId]
    );

    res.json({
      message: 'Client secret rotated successfully',
      client_secret: newClientSecret // Only shown once!
    });

  } catch (error) {
    console.error('Rotate client secret error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to rotate client secret'
    });
  }
});

module.exports = router;
