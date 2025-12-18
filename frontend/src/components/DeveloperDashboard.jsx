import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { developerAPI } from '../services/api';

const DeveloperDashboard = ({ user, onLogout }) => {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSecretModal, setShowSecretModal] = useState(false);
  const [newSecret, setNewSecret] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    // Check if user is a developer
    if (user && user.role !== 'developer') {
      navigate('/developer/login', { replace: true });
      return;
    }
    loadClients();
  }, [user, navigate]);

  const loadClients = async () => {
    try {
      const response = await developerAPI.getClients();
      setClients(response.data.clients);
    } catch (error) {
      console.error('Failed to load clients:', error);
      setError('Failed to load OAuth clients');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClient = async (clientData) => {
    try {
      const response = await developerAPI.createClient(clientData);
      
      // Add the new client to the list with proper formatting
      const newClient = {
        ...response.data.client,
        redirect_uris: Array.isArray(response.data.client.redirect_uris) 
          ? response.data.client.redirect_uris 
          : response.data.client.redirect_uris.split(',')
      };
      
      setClients([...clients, newClient]);
      setShowCreateModal(false);
      setNewSecret(response.data.client_secret);
      setShowSecretModal(true);
      setError(''); // Clear any previous errors
    } catch (error) {
      console.error('Failed to create client:', error);
      // Re-throw error so modal can handle it
      throw error;
    }
  };

  const handleDeleteClient = async (clientId) => {
    if (window.confirm('Are you sure you want to delete this client? This action cannot be undone.')) {
      try {
        await developerAPI.deleteClient(clientId);
        setClients(clients.filter(client => client.client_id !== clientId));
      } catch (error) {
        console.error('Failed to delete client:', error);
        setError('Failed to delete OAuth client');
      }
    }
  };

  const handleRotateSecret = async (clientId) => {
    if (window.confirm('Are you sure you want to rotate the client secret? The old secret will stop working immediately.')) {
      try {
        const response = await developerAPI.rotateClientSecret(clientId);
        setNewSecret(response.data.client_secret);
        setShowSecretModal(true);
      } catch (error) {
        console.error('Failed to rotate secret:', error);
        setError('Failed to rotate client secret');
      }
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: '#2563eb' }}></div>
          <p className="mt-4 text-gray-600">Loading clients...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div className="flex items-center">
              <div className="h-10 w-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#2563eb' }}>
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#ffffff' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h1 className="ml-3 text-2xl font-bold text-gray-900">OAuth2 & OIDC Provider</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-gray-700">{user.email}</span>
              <button
                onClick={onLogout}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                style={{
                  color: '#1d4ed8',
                  backgroundColor: '#dbeafe',
                }}
                onMouseEnter={(e) => {
                  e.target.style.backgroundColor = '#bfdbfe';
                }}
                onMouseLeave={(e) => {
                  e.target.style.backgroundColor = '#dbeafe';
                }}
              >
                <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#1d4ed8' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 rounded-md p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg leading-6 font-medium text-gray-900">
                    OAuth Applications
                  </h3>
                  <p className="mt-1 max-w-2xl text-sm text-gray-500">
                    Manage your OAuth2/OIDC applications and their credentials.
                  </p>
                </div>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  style={{
                    backgroundColor: '#2563eb',
                  }}
                  onMouseEnter={(e) => (e.target.style.backgroundColor = '#1d4ed8')}
                  onMouseLeave={(e) => (e.target.style.backgroundColor = '#2563eb')}
                >
                  <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#ffffff' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Create New App
                </button>
              </div>

              {clients.length === 0 ? (
                <div className="text-center py-12">
                  <svg className="mx-auto h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#9ca3af' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No applications</h3>
                  <p className="mt-1 text-sm text-gray-500">Get started by creating a new OAuth application.</p>
                  <button
                    onClick={() => setShowCreateModal(true)}
                    className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                    style={{
                      backgroundColor: '#2563eb',
                    }}
                    onMouseEnter={(e) => (e.target.style.backgroundColor = '#1d4ed8')}
                    onMouseLeave={(e) => (e.target.style.backgroundColor = '#2563eb')}
                  >
                    Create Application
                  </button>
                </div>
              ) : (
                <dl className="space-y-4">
                  {clients.map((client) => (
                    <div key={client.client_id} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <dt className="text-lg font-medium text-gray-900">{client.client_name}</dt>
                          <dd className="mt-1 text-sm text-gray-500">
                            <p>Client ID: <code className="bg-gray-100 px-2 py-1 rounded">{client.client_id}</code></p>
                            <p className="mt-1">Created: {new Date(client.created_at).toLocaleDateString()}</p>
                          </dd>
                        </div>
                        <div className="flex space-x-2">
                          <button
                            onClick={() => handleRotateSecret(client.client_id)}
                            className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                          >
                            <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#374151' }}>
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                            Rotate Secret
                          </button>
                          <button
                            onClick={() => handleDeleteClient(client.client_id)}
                            className="inline-flex items-center px-3 py-2 border border-red-300 shadow-sm text-sm leading-4 font-medium rounded-md text-red-700 bg-white hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                          >
                            <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#dc2626' }}>
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                            Delete
                          </button>
                        </div>
                      </div>
                      <div className="mt-3">
                        <p className="text-sm font-medium text-gray-700">Redirect URIs:</p>
                        <ul className="mt-1 list-disc list-inside text-sm text-gray-600">
                          {client.redirect_uris.map((uri, index) => (
                            <li key={index}>{uri}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Create Client Modal */}
      {showCreateModal && <CreateClientModal onClose={() => setShowCreateModal(false)} onCreate={handleCreateClient} />}

      {/* Show Secret Modal */}
      {showSecretModal && <ShowSecretModal secret={newSecret} onClose={() => setShowSecretModal(false)} />}
    </div>
  );
};

// Create Client Modal Component
const CreateClientModal = ({ onClose, onCreate }) => {
  const [formData, setFormData] = useState({
    client_name: '',
    redirect_uris: '',
    logo_url: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const uris = formData.redirect_uris.split('\n').filter(uri => uri.trim());
      
      if (uris.length === 0) {
        setError('At least one redirect URI is required');
        setLoading(false);
        return;
      }

      // Validate URIs before sending
      for (const uri of uris) {
        try {
          new URL(uri);
        } catch {
          setError(`Invalid redirect URI: ${uri}`);
          setLoading(false);
          return;
        }
      }

      await onCreate({
        client_name: formData.client_name,
        redirect_uris: uris,
        logo_url: formData.logo_url || null
      });
    } catch (error) {
      console.error('Create client error:', error);
      const errorMessage = 
        error.response?.data?.error_description || 
        error.response?.data?.message || 
        'Failed to create client. Please try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" style={{ zIndex: 9999 }}>
      {/* Backdrop - Liquid Glass Effect */}
      <div 
        className="fixed inset-0 transition-opacity backdrop-blur-sm" 
        onClick={onClose}
        style={{ 
          zIndex: 9998,
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)'
        }}
      ></div>
      
      {/* Modal Container */}
      <div className="flex items-center justify-center min-h-screen px-4 py-4">
        {/* Modal Content - Glass Effect */}
        <div 
          className="relative rounded-lg shadow-xl w-full max-w-lg p-6"
          style={{ 
            zIndex: 9999,
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.37)'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-full">
            <h3 className="text-lg leading-6 font-medium text-gray-900 mb-6">
              Create OAuth Application
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="bg-red-50 border-2 border-red-300 rounded-md p-4 animate-fade-in">
                    <div className="flex items-start">
                      <div className="shrink-0">
                        <svg className="h-5 w-5 text-red-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                        </svg>
                      </div>
                      <div className="ml-3 flex-1">
                        <p className="text-sm font-medium text-red-800">{error}</p>
                      </div>
                      <div className="ml-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => setError('')}
                          className="inline-flex text-red-600 hover:text-red-800 focus:outline-none"
                        >
                          <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor="client_name" className="block text-sm font-medium text-gray-700">
                    Application Name *
                  </label>
                  <input
                    type="text"
                    name="client_name"
                    id="client_name"
                    required
                    value={formData.client_name}
                    onChange={handleChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none sm:text-sm"
                    style={{ borderColor: '#d1d5db' }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#2563eb';
                      e.target.style.boxShadow = '0 0 0 1px #2563eb';
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#d1d5db';
                      e.target.style.boxShadow = 'none';
                    }}
                    placeholder="My Awesome App"
                  />
                </div>
                <div>
                  <label htmlFor="redirect_uris" className="block text-sm font-medium text-gray-700">
                    Redirect URIs * (one per line)
                  </label>
                  <textarea
                    id="redirect_uris"
                    name="redirect_uris"
                    rows={3}
                    required
                    value={formData.redirect_uris}
                    onChange={handleChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none sm:text-sm"
                    style={{ borderColor: '#d1d5db' }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#2563eb';
                      e.target.style.boxShadow = '0 0 0 1px #2563eb';
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#d1d5db';
                      e.target.style.boxShadow = 'none';
                    }}
                    placeholder="http://localhost:3000/callback&#10;https://myapp.com/callback"
                  />
                </div>
                <div>
                  <label htmlFor="logo_url" className="block text-sm font-medium text-gray-700">
                    Logo URL (optional)
                  </label>
                  <input
                    type="url"
                    name="logo_url"
                    id="logo_url"
                    value={formData.logo_url}
                    onChange={handleChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none sm:text-sm"
                    style={{ borderColor: '#d1d5db' }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#2563eb';
                      e.target.style.boxShadow = '0 0 0 1px #2563eb';
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#d1d5db';
                      e.target.style.boxShadow = 'none';
                    }}
                    placeholder="https://example.com/logo.png"
                  />
                </div>
                <div className="flex justify-end space-x-3 mt-6">
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex justify-center px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex justify-center items-center px-4 py-2 text-sm font-medium text-white border border-transparent rounded-md disabled:opacity-50"
                    style={{
                      backgroundColor: '#2563eb',
                    }}
                    onMouseEnter={(e) => !loading && (e.target.style.backgroundColor = '#1d4ed8')}
                    onMouseLeave={(e) => !loading && (e.target.style.backgroundColor = '#2563eb')}
                  >
                    {loading ? (
                      <>
                        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Creating...
                      </>
                    ) : (
                      <>
                        <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#ffffff' }}>
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Create Application
                      </>
                    )}
                  </button>
                </div>
              </form>
          </div>
        </div>
      </div>
    </div>
  );
};

// Show Secret Modal Component
const ShowSecretModal = ({ secret, onClose }) => {
  const copyToClipboard = () => {
    navigator.clipboard.writeText(secret);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" style={{ zIndex: 9999 }}>
      {/* Backdrop - Liquid Glass Effect */}
      <div 
        className="fixed inset-0 transition-opacity backdrop-blur-sm" 
        onClick={onClose}
        style={{ 
          zIndex: 9998,
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)'
        }}
      ></div>
      
      {/* Modal Container */}
      <div className="flex items-center justify-center min-h-screen px-4 py-4">
        {/* Modal Content - Glass Effect */}
        <div 
          className="relative rounded-lg shadow-xl w-full max-w-lg p-6"
          style={{ 
            zIndex: 9999,
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.37)'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-full">
            <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
              Client Secret Generated
            </h3>
              <div className="mt-4">
                <p className="text-sm text-gray-500">
                  This client secret will only be shown once. Please copy it now and store it securely.
                </p>
                <div className="mt-4">
                  <label htmlFor="client_secret" className="block text-sm font-medium text-gray-700">
                    Client Secret
                  </label>
                  <div className="mt-1 flex">
                    <input
                      type="text"
                      id="client_secret"
                      value={secret}
                      readOnly
                      className="flex-1 min-w-0 block w-full px-3 py-2 rounded-none rounded-l-md border-gray-300 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={copyToClipboard}
                      className="inline-flex items-center px-3 py-2 border border-l-0 border-gray-300 rounded-r-md text-sm bg-gray-50 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#374151' }}>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                      Copy
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex justify-end mt-6">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex justify-center items-center px-4 py-2 text-sm font-medium text-white border border-transparent rounded-md"
                  style={{
                    backgroundColor: '#2563eb',
                  }}
                  onMouseEnter={(e) => (e.target.style.backgroundColor = '#1d4ed8')}
                  onMouseLeave={(e) => (e.target.style.backgroundColor = '#2563eb')}
                >
                  Close
                </button>
              </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeveloperDashboard;
