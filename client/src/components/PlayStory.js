import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './PlayStory.css';

function PlayStory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState(null);
  const [currentPage, setCurrentPage] = useState(null);
  const [choices, setChoices] = useState([]);
  const [isEnding, setIsEnding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resumed, setResumed] = useState(false);
  const [stats, setStats] = useState(null);
  const [unlockedEndings, setUnlockedEndings] = useState(null);

  useEffect(() => {
    startGame();
    fetchUnlockedEndings();
  }, [id]);

  const fetchUnlockedEndings = async () => {
    try {
      const response = await axios.get(`/api/play/unlocked-endings/${id}`);
      setUnlockedEndings(response.data);
    } catch (error) {
      console.error('Error fetching unlocked endings:', error);
    }
  };

  const startGame = async () => {
    try {
      const response = await axios.post(`/api/play/start/${id}`);
      setSessionId(response.data.session_id);
      setCurrentPage(response.data.page);
      setChoices(response.data.choices || []);
      setIsEnding(Boolean(response.data.is_ending));
      setResumed(Boolean(response.data.resumed));
    } catch (error) {
      // Afficher le vrai message d'erreur du serveur
      const serverError = error.response?.data?.error;
      const serverDetails = error.response?.data?.details;
      if (serverError === 'Story not found or not available') {
        setError('Cette histoire n\'est pas disponible. Elle n\'est peut-être pas encore publiée.');
      } else if (serverError === 'Story has no start page defined') {
        setError('Cette histoire n\'a pas de page de départ définie. L\'auteur doit définir une page de départ.');
      } else {
        setError('Erreur lors du chargement de l\'histoire: ' + (serverDetails || serverError || error.message));
      }
      console.error('Error starting game:', error.response?.data || error);
    } finally {
      setLoading(false);
    }
  };

  const handleRestart = async () => {
    try {
      await axios.post(`/api/play/restart/${id}`);
      setResumed(false);
      setStats(null);
      startGame();
    } catch (error) {
      console.error('Error restarting game:', error);
    }
  };

  const handleChoice = async (choiceId) => {
    try {
      const response = await axios.post('/api/play/choose', {
        session_id: sessionId,
        choice_id: choiceId
      });

      if (response.data.is_ending || response.data.message === 'Story ended') {
        setIsEnding(true);
        setChoices([]);
        if (response.data.page) {
          setCurrentPage(response.data.page);
        }
        if (response.data.stats) {
          setStats(response.data.stats);
        }
        fetchUnlockedEndings();
      } else {
        setCurrentPage(response.data.page);
        setChoices(response.data.choices || []);
        setIsEnding(Boolean(response.data.is_ending));
      }
    } catch (error) {
      console.error('Error making choice:', error);
      alert('Erreur lors du choix');
    }
  };

  if (loading) {
    return <div className="container">Chargement de l'histoire...</div>;
  }

  if (error) {
    return <div className="container">{error}</div>;
  }

  if (!currentPage) {
    return <div className="container">Page non trouvée</div>;
  }

  return (
    <div className="container">
      <div className="play-story">
        {resumed && !isEnding && (
          <div className="resumed-banner">
            <p>🔄 Partie reprise ! Vous continuez où vous en étiez.</p>
            <button onClick={handleRestart} className="btn btn-secondary btn-sm">
              Recommencer depuis le début
            </button>
          </div>
        )}

        {isEnding && (
          <div className="ending-banner">
            <h2>🎭 {currentPage.ending_label || 'Fin de l\'histoire'}</h2>
          </div>
        )}

        <div className="page-content">
          <div className="page-text">
            {currentPage.text.split('\n').map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>
          {currentPage.images?.length > 0 && (
            <div className="page-images">
              {currentPage.images.map((img, idx) => (
                <img key={idx} src={img} alt={`Illustration ${idx + 1}`} />
              ))}
            </div>
          )}
        </div>

        {!isEnding && choices?.length > 0 && (
          <div className="choices">
            <h3>Que voulez-vous faire ?</h3>
            {choices.map((choice) => (
              <button
                key={choice.id}
                onClick={() => handleChoice(choice.id)}
                className="choice-btn"
              >
                {choice.text}
              </button>
            ))}
          </div>
        )}

        {isEnding && (
          <div className="ending-section">
            <div className="ending-message">
              <p>Vous avez atteint la fin de cette histoire !</p>
            </div>

            {stats && (
              <div className="stats-section">
                <h3>📊 Statistiques</h3>
                <div className="stats-grid">
                  <div className="stat-item">
                    <span className="stat-value">{stats.totalGames}</span>
                    <span className="stat-label">Parties jouées (total)</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-value">{stats.thisEndingCount}</span>
                    <span className="stat-label">Fois cette fin atteinte</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-value">{stats.samePathPercentage}%</span>
                    <span className="stat-label">Joueurs avec le même chemin</span>
                  </div>
                </div>

                {stats.endingsDistribution?.length > 0 && (
                  <div className="endings-distribution">
                    <h4>Répartition des fins</h4>
                    {stats.endingsDistribution.map((ending) => (
                      <div key={ending.id} className="distribution-bar">
                        <span className="distribution-label">{ending.label}</span>
                        <div className="distribution-progress">
                          <div 
                            className="distribution-fill" 
                            style={{ width: `${ending.percentage}%` }}
                          ></div>
                        </div>
                        <span className="distribution-percent">{ending.percentage}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {unlockedEndings && (
              <div className="unlocked-endings">
                <h3>🏆 Collection de fins ({unlockedEndings.unlocked}/{unlockedEndings.total})</h3>
                <div className="endings-list">
                  {unlockedEndings.endings.map((ending) => (
                    <div 
                      key={ending.id} 
                      className={`ending-badge ${ending.unlocked ? 'unlocked' : 'locked'}`}
                    >
                      {ending.unlocked ? '✓' : '?'} {ending.unlocked ? ending.label : '???'}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="ending-actions">
              <button onClick={handleRestart} className="btn btn-secondary">
                Rejouer cette histoire
              </button>
              <button onClick={() => navigate('/home')} className="btn btn-primary">
                Retour à l'accueil
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default PlayStory;

