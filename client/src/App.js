import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Login from './components/Login';
import Register from './components/Register';
import LandingPage from './components/LandingPage';
import StoryList from './components/StoryList';
import StoryDetail from './components/StoryDetail';
import StoryEditor from './components/StoryEditor';
import PlayStory from './components/PlayStory';
import MyStories from './components/MyStories';
import StoryStats from './components/StoryStats';
import AdminPanel from './components/AdminPanel';
import { AuthProvider, useAuth } from './context/AuthContext';
import './App.css';

function ProtectedRoute({ children, requireAdmin = false }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="container loading-screen">Chargement...</div>;
  }

  if (!user) {
    return <Navigate to="/login" />;
  }

  if (requireAdmin && user.role !== 'admin') {
    return <div className="container">Accès refusé. Admin requis.</div>;
  }

  return children;
}

function AppContent() {
  const { user } = useAuth();
  const location = useLocation();
  
  // Ne pas afficher la Navbar sur la landing page
  const showNavbar = location.pathname !== '/';

  return (
    <div className="App">
      {showNavbar && <Navbar />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={user ? <Navigate to="/home" /> : <Login />} />
        <Route path="/register" element={user ? <Navigate to="/home" /> : <Register />} />
        <Route path="/home" element={<StoryList />} />
        <Route path="/story/:id" element={<StoryDetail />} />
        <Route
          path="/play/:id"
          element={
            <ProtectedRoute>
              <PlayStory />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-stories"
          element={
            <ProtectedRoute>
              <MyStories />
            </ProtectedRoute>
          }
        />
        <Route
          path="/edit-story/:id"
          element={
            <ProtectedRoute>
              <StoryEditor />
            </ProtectedRoute>
          }
        />
        <Route
          path="/create-story"
          element={
            <ProtectedRoute>
              <StoryEditor />
            </ProtectedRoute>
          }
        />
        <Route
          path="/story-stats/:id"
          element={
            <ProtectedRoute>
              <StoryStats />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute requireAdmin>
              <AdminPanel />
            </ProtectedRoute>
          }
        />
      </Routes>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppContent />
      </Router>
    </AuthProvider>
  );
}

export default App;

