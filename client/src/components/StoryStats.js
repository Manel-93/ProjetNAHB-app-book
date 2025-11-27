import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import './StoryStats.css';

function StoryStats() {
  const { id } = useParams();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchStats();
  }, [id]);

  const fetchStats = async () => {
    try {
      const response = await axios.get(`/api/stories/${id}/stats`);
      setStats(response.data);
    } catch (error) {
      setError('Erreur lors du chargement des statistiques');
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="container">Chargement des statistiques...</div>;
  }

  if (error) {
    return <div className="container error-message">{error}</div>;
  }

  if (!stats) {
    return <div className="container">Aucune statistique disponible</div>;
  }

  return (
    <div className="container">
      <div className="stats-header">
        <Link to="/my-stories" className="back-link">← Retour à mes histoires</Link>
        <h1>📈 Statistiques : {stats.story_title}</h1>
      </div>

      {/* Stats principales */}
      <div className="main-stats-grid">
        <div className="main-stat-card">
          <div className="main-stat-icon">🎮</div>
          <div className="main-stat-value">{stats.stats.total_plays || 0}</div>
          <div className="main-stat-label">Parties jouées</div>
        </div>
        <div className="main-stat-card">
          <div className="main-stat-icon">✅</div>
          <div className="main-stat-value">{stats.stats.completed_plays || 0}</div>
          <div className="main-stat-label">Parties terminées</div>
        </div>
        <div className="main-stat-card">
          <div className="main-stat-icon">❌</div>
          <div className="main-stat-value">{stats.stats.abandoned_plays || 0}</div>
          <div className="main-stat-label">Parties abandonnées</div>
        </div>
        <div className="main-stat-card">
          <div className="main-stat-icon">👥</div>
          <div className="main-stat-value">{stats.stats.unique_readers || 0}</div>
          <div className="main-stat-label">Lecteurs uniques</div>
        </div>
        <div className="main-stat-card highlight">
          <div className="main-stat-icon">📊</div>
          <div className="main-stat-value">{stats.stats.completion_rate}%</div>
          <div className="main-stat-label">Taux de complétion</div>
        </div>
        <div className="main-stat-card">
          <div className="main-stat-icon">⭐</div>
          <div className="main-stat-value">{stats.rating_stats.avg_rating || '-'}</div>
          <div className="main-stat-label">Note moyenne ({stats.rating_stats.rating_count})</div>
        </div>
      </div>

      {/* Distribution des fins */}
      {stats.endings_distribution && stats.endings_distribution.length > 0 && (
        <div className="stats-section">
          <h2>🏆 Distribution des fins</h2>
          <div className="endings-chart">
            {stats.endings_distribution.map((ending) => (
              <div key={ending.ending_id} className="ending-bar-container">
                <div className="ending-info">
                  <span className="ending-name">{ending.ending_label}</span>
                  <span className="ending-count">{ending.count} fois ({ending.percentage}%)</span>
                </div>
                <div className="ending-bar-bg">
                  <div 
                    className="ending-bar-fill" 
                    style={{ width: `${ending.percentage}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Commentaires récents */}
      {stats.recent_ratings && stats.recent_ratings.length > 0 && (
        <div className="stats-section">
          <h2>💬 Commentaires récents</h2>
          <div className="ratings-list">
            {stats.recent_ratings.map((rating) => (
              <div key={rating.id} className="rating-item">
                <div className="rating-header">
                  <span className="rating-user">{rating.username}</span>
                  <span className="rating-stars">
                    {'⭐'.repeat(rating.rating)}
                  </span>
                </div>
                {rating.comment && (
                  <p className="rating-comment">{rating.comment}</p>
                )}
                <span className="rating-date">
                  {new Date(rating.created_at).toLocaleDateString('fr-FR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Parties récentes */}
      {stats.recent_plays && stats.recent_plays.length > 0 && (
        <div className="stats-section">
          <h2>🕐 Parties récentes</h2>
          <div className="plays-table">
            <div className="plays-header">
              <span>Joueur</span>
              <span>Statut</span>
              <span>Fin atteinte</span>
              <span>Date</span>
            </div>
            {stats.recent_plays.map((play) => (
              <div key={play.id} className="play-row">
                <span className="play-user">{play.username}</span>
                <span className={`play-status ${play.ended_at ? 'completed' : 'in-progress'}`}>
                  {play.ended_at ? '✅ Terminée' : '🔄 En cours'}
                </span>
                <span className="play-ending">
                  {play.ending_label || (play.ended_at ? 'Fin atteinte' : '-')}
                </span>
                <span className="play-date">
                  {new Date(play.started_at).toLocaleDateString('fr-FR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default StoryStats;

