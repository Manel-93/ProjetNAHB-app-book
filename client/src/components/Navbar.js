import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Navbar.css';

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/home');
  };

  return (
    <nav className="navbar">
      <div className="navbar-content">
        <Link to="/home" className="navbar-brand">
          <span className="logo-n">N</span>
          <span className="logo-a">A</span>
          <span className="logo-h">H</span>
          <span className="logo-b">B</span>
        </Link>
        <div className="navbar-links">
          <Link to="/home" className="nav-link">Accueil</Link>
          {user ? (
            <>
              <Link to="/my-stories" className="nav-link">Mes histoires</Link>
              <Link to="/create-story" className="nav-link">Créer</Link>
              {user.role === 'admin' && (
                <Link to="/admin" className="nav-link admin-link">Admin</Link>
              )}
              <span className="navbar-user">{user.username}</span>
              <button onClick={handleLogout} className="btn-logout">
                Déconnexion
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-link">Connexion</Link>
              <Link to="/register" className="btn-register">Inscription</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Navbar;

