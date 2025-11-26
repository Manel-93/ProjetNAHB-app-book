import React from 'react';
import { useNavigate } from 'react-router-dom';
import './LandingPage.css';

function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="logo">
          <span className="logo-n">N</span>
          <span className="logo-a">A</span>
          <span className="logo-h">H</span>
          <span className="logo-b">B</span>
        </div>
        <div className="header-actions">
          <button className="btn-arrow" onClick={() => navigate('/login')}>
            <span>→</span>
          </button>
          <button className="btn-cta" onClick={() => navigate('/home')}>
            C'est parti !
          </button>
        </div>
      </header>

      <main className="landing-content">
        <h1 className="landing-title">
          <span className="title-not">Not </span>
          <span className="title-another">another </span>
          <span className="title-heros">hero's </span>
          <span className="title-book">book</span>
        </h1>
        <p className="landing-subtitle">
          Découvrez des histoires uniques et captivantes
        </p>
        
        <div className="landing-features">
          <div className="feature">
            <span className="feature-icon">📖</span>
            <h3>Histoires interactives</h3>
            <p>Choisissez votre propre aventure</p>
          </div>
          <div className="feature">
            <span className="feature-icon">✨</span>
            <h3>Créez vos histoires</h3>
            <p>Devenez auteur facilement</p>
          </div>
          <div className="feature">
            <span className="feature-icon">🏆</span>
            <h3>Collectionnez les fins</h3>
            <p>Débloquez toutes les fins possibles</p>
          </div>
        </div>

        <button className="btn-start" onClick={() => navigate('/home')}>
          Commencer l'aventure
        </button>
      </main>

      <footer className="landing-footer">
        <p>© 2024 NAHB - Not Another Hero's Book</p>
      </footer>
    </div>
  );
}

export default LandingPage;

