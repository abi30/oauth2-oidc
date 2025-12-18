import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      // Don't redirect if we're already on login or register page
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && currentPath !== '/register' && 
          currentPath !== '/developer/login' && currentPath !== '/developer/register') {
        // Redirect to appropriate login based on current path
        if (currentPath.startsWith('/developer')) {
          window.location.href = '/developer/login';
        } else {
          window.location.href = '/login';
        }
      }
    } else if (error.response?.status === 403) {
      // Access denied - likely not a developer
      const currentPath = window.location.pathname;
      if (currentPath.startsWith('/developer')) {
        // Redirect to developer login if trying to access developer routes
        window.location.href = '/developer/login';
      }
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  // SSO/User Auth (supports challenges for OAuth flow)
  register: (data) => api.post('/api/register', data),
  login: (data) => api.post('/api/login', data),
  logout: () => api.post('/api/logout'),
  getCurrentUser: () => api.get('/api/me'),
  checkSession: () => api.get('/api/session'),
  
  // Developer Portal Auth (no challenge support)
  registerDeveloper: (data) => api.post('/api/dashboard/register', data),
  loginDeveloper: (data) => api.post('/api/dashboard/login', data),
  getDeveloperInfo: () => api.get('/api/dashboard/me'),
};

// Developer API (Client Management)
export const developerAPI = {
  createClient: (data) => api.post('/api/clients', data),
  getClients: () => api.get('/api/clients'),
  getClient: (clientId) => api.get(`/api/clients/${clientId}`),
  updateClient: (clientId, data) => api.put(`/api/clients/${clientId}`, data),
  deleteClient: (clientId) => api.delete(`/api/clients/${clientId}`),
  rotateClientSecret: (clientId) => api.post(`/api/clients/${clientId}/rotate-secret`),
};

// OAuth API (for testing flows)
export const oauthAPI = {
  getAuthorizationUrl: (params) => {
    const url = new URL(`${API_BASE_URL}/oauth/authorize`);
    Object.keys(params).forEach(key => {
      if (params[key]) url.searchParams.set(key, params[key]);
    });
    return url.toString();
  },
  exchangeCodeForToken: (data) => api.post('/oauth/token', data),
  getUserInfo: (token) => api.get('/oauth/userinfo', {
    headers: { Authorization: `Bearer ${token}` }
  }),
  getOIDCConfig: () => api.get('/.well-known/openid-configuration'),
  getJWKS: () => api.get('/.well-known/jwks.json'),
};

export default api;
