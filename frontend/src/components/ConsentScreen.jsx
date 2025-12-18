import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { authAPI, oauthAPI } from '../services/api';

const ConsentScreen = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [client, setClient] = useState(null);
  const [user, setUser] = useState(null);
  const [consentGiven, setConsentGiven] = useState(false);

  // OAuth parameters
  const clientId = searchParams.get('client_id');
  const redirectUri = searchParams.get('redirect_uri');
  const scope = searchParams.get('scope');
  const state = searchParams.get('state');
  const codeChallenge = searchParams.get('code_challenge');
  const codeChallengeMethod = searchParams.get('code_challenge_method') || 'S256';

  useEffect(() => {
    checkAuthAndLoadClient();
  }, []);

  const checkAuthAndLoadClient = async () => {
    try {
      // Check if user is authenticated
      const authResponse = await authAPI.checkSession();
      if (!authResponse.data.authenticated) {
        // Redirect to login with return url
        const returnUrl = window.location.href;
        navigate(`/login?next=${encodeURIComponent(returnUrl)}`);
        return;
      }

      // Get current user
      const userResponse = await authAPI.getCurrentUser();
      setUser(userResponse.data.user);

      // Load client information
      // For now, we'll create a mock client since we don't have a client info endpoint
      // In a real app, you'd call an API to get client details
      setClient({
        client_id: clientId,
        client_name: 'Test Application',
        logo_url: null
      });

    } catch (error) {
      console.error('Error loading consent data:', error);
      setError('Failed to load consent information');
    } finally {
      setLoading(false);
    }
  };

  const handleConsent = async (allow) => {
    setLoading(true);
    setError('');

    try {
      if (allow) {
        // For now, redirect to the authorization endpoint
        // In a real implementation, you'd call an API to handle the consent
        const authUrl = oauthAPI.getAuthorizationUrl({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: scope,
          state: state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod
        });
        window.location.href = authUrl;
      } else {
        // Redirect back with error
        const redirectUrl = new URL(redirectUri);
        redirectUrl.searchParams.set('error', 'access_denied');
        redirectUrl.searchParams.set('error_description', 'User denied consent');
        if (state) {
          redirectUrl.searchParams.set('state', state);
        }
        window.location.href = redirectUrl.toString();
      }
    } catch (error) {
      console.error('Consent error:', error);
      setError('Failed to process consent');
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
          <p className="mt-4 text-gray-600">Loading consent information...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-white p-6 rounded-lg shadow-md max-w-md w-full">
          <div className="text-center">
            <div className="mx-auto h-12 w-12 text-red-500">
              <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="mt-4 text-lg font-medium text-gray-900">Consent Error</h3>
            <p className="mt-2 text-sm text-gray-500">{error}</p>
            <button
              onClick={() => window.location.href = '/'}
              className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary-600 hover:bg-primary-700"
            >
              Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="bg-white rounded-lg shadow-md p-6">
          <div className="text-center mb-6">
            {client?.logo_url ? (
              <img src={client.logo_url} alt={client.client_name} className="mx-auto h-16 w-16 rounded-lg" />
            ) : (
              <div className="mx-auto h-16 w-16 bg-primary-600 rounded-lg flex items-center justify-center">
                <svg className="h-10 w-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
            )}
            <h2 className="mt-4 text-2xl font-bold text-gray-900">Authorization Request</h2>
            <p className="mt-2 text-sm text-gray-600">
              {client?.client_name} is requesting access to your account
            </p>
          </div>

          {user && (
            <div className="bg-gray-50 rounded-lg p-4 mb-6">
              <p className="text-sm text-gray-700">
                <strong>Logged in as:</strong> {user.email}
                {user.full_name && <span> ({user.full_name})</span>}
              </p>
            </div>
          )}

          <div className="mb-6">
            <h3 className="text-lg font-medium text-gray-900 mb-3">This application will be able to:</h3>
            <ul className="space-y-2">
              <li className="flex items-start">
                <div className="shrink-0">
                  <svg className="h-5 w-5 text-green-500 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm text-gray-700">Access your basic profile information</p>
                </div>
              </li>
              {scope?.includes('email') && (
                <li className="flex items-start">
                  <div className="shrink-0">
                    <svg className="h-5 w-5 text-green-500 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-gray-700">Access your email address</p>
                  </div>
                </li>
              )}
              <li className="flex items-start">
                <div className="shrink-0">
                  <svg className="h-5 w-5 text-green-500 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm text-gray-700">Authenticate you using this provider</p>
                </div>
              </li>
            </ul>
          </div>

          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 rounded-md p-3">
              <p className="text-red-800 text-sm">{error}</p>
            </div>
          )}

          <div className="flex space-x-4">
            <button
              onClick={() => handleConsent(false)}
              disabled={loading}
              className="flex-1 inline-flex justify-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
            >
              Deny
            </button>
            <button
              onClick={() => handleConsent(true)}
              disabled={loading}
              className="flex-1 inline-flex justify-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
            >
              {loading ? 'Authorizing...' : 'Allow'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConsentScreen;
