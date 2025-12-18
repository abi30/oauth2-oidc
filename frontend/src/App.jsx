import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { authAPI } from './services/api';
import LoginPage from './components/LoginPage';
import RegisterPage from './components/RegisterPage';
import DeveloperLoginPage from './components/DeveloperLoginPage';
import DeveloperRegisterPage from './components/DeveloperRegisterPage';
import DeveloperDashboard from './components/DeveloperDashboard';
import ConsentScreen from './components/ConsentScreen';
import LoadingSpinner from './components/LoadingSpinner';
import './App.css';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const response = await authAPI.getCurrentUser();
        setUser(response.data.user);
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      localStorage.removeItem('token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (userData) => {
    // userData can be either the full response object or just the user object
    const user = userData.user || userData;
    setUser(user);
    const token = userData.token || userData.data?.token;
    if (token) {
      localStorage.setItem('token', token);
    }
  };

  const handleLogout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setUser(null);
      localStorage.removeItem('token');
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
        <Routes>
          {/* SSO/User Auth Routes (OAuth flow) */}
          <Route 
            path="/login" 
            element={
              user ? 
                <Navigate to={user.role === 'developer' ? '/developer/dashboard' : '/dashboard'} replace /> : 
                <LoginPage onLogin={handleLogin} />
            } 
          />
          <Route 
            path="/register" 
            element={
              user ? 
                <Navigate to={user.role === 'developer' ? '/developer/dashboard' : '/dashboard'} replace /> : 
                <RegisterPage onLogin={handleLogin} />
            } 
          />
          
          {/* Developer Portal Routes */}
          <Route 
            path="/developer/register" 
            element={
              user && user.role === 'developer' ? 
                <Navigate to="/developer/dashboard" replace /> : 
                <DeveloperRegisterPage onLogin={handleLogin} />
            } 
          />
          <Route 
            path="/developer/login" 
            element={
              user && user.role === 'developer' ? 
                <Navigate to="/developer/dashboard" replace /> : 
                <DeveloperLoginPage onLogin={handleLogin} />
            } 
          />
          <Route 
            path="/developer/dashboard" 
            element={
              user && user.role === 'developer' ? 
                <DeveloperDashboard user={user} onLogout={handleLogout} /> : 
                <Navigate to="/developer/login" replace />
            } 
          />
          
          {/* Legacy dashboard route (redirects based on role) */}
          <Route 
            path="/dashboard" 
            element={
              user ? 
                (user.role === 'developer' ? 
                  <Navigate to="/developer/dashboard" replace /> :
                  <Navigate to="/login" replace />
                ) : 
                <Navigate to="/login" replace />
            } 
          />
          
          {/* OAuth Consent Screen */}
          <Route 
            path="/consent" 
            element={
              <ConsentScreen />
            } 
          />
          
          {/* Root route */}
          <Route 
            path="/" 
            element={
              user ? 
                <Navigate to={user.role === 'developer' ? '/developer/dashboard' : '/login'} replace /> : 
                <Navigate to="/login" replace />
            } 
          />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
