import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import './MyStories.css';

function MyStories() {
  const [stories, setStories] = useState([]);
  const [globalStats, setGlobalStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStories();
    fetchGlobalStats();
  }, []);

  const fetchStories = async () => {
    try {
      const response = await axios.get('/api/stories/my/stories');
      setStories(response.data.stories);
    } catch (error) {
      console.error('Error fetching stories:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchGlobalStats = async () => {
    try {
      const response = await axios.get('/api/stories/my/stats');
      setGlobalStats(response.data.stats);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleStatusChange = async (storyId, newStatus) => {
    try {
      await axios.put(`/api/stories/${storyId}`, { status: newStatus });
      fetchStories();
    } catch (error) {
      alert('Erreur lors de la mise à jour');
      console.error('Error updating story:', error);
    }
  };

  if (loading) {
    return <div className="container">Chargement...</div>;
  }

  return (
    <div className="container">
      <div className="my-stories-header">
        <h1>Mes histoires</h1>
        <Link to="/create-story" className="btn btn-primary">
          Créer une nouvelle histoire
        </Link>
      </div>

      {/* Stats globales de l'auteur */}
      {globalStats && (
        <div className="author-stats-card">
          <h2>📊 Tableau de bord auteur</h2>
          <div className="stats-grid">
            <div className="stat-box">
              <span className="stat-number">{globalStats.total_stories || 0}</span>
              <span className="stat-label">Histoires créées</span>
            </div>
            <div className="stat-box">
              <span className="stat-number">{globalStats.published_stories || 0}</span>
              <span className="stat-label">Publiées</span>
            </div>
            <div className="stat-box">
              <span className="stat-number">{globalStats.total_plays || 0}</span>
              <span className="stat-label">Parties jouées</span>
            </div>
            <div className="stat-box">
              <span className="stat-number">{globalStats.completed_plays || 0}</span>
              <span className="stat-label">Parties terminées</span>
            </div>
            <div className="stat-box">
              <span className="stat-number">{globalStats.unique_readers || 0}</span>
              <span className="stat-label">Lecteurs uniques</span>
            </div>
            <div className="stat-box">
              <span className="stat-number">{globalStats.avg_rating || '-'}</span>
              <span className="stat-label">Note moyenne ⭐</span>
            </div>
          </div>
        </div>
      )}

      {stories.length === 0 ? (
        <div className="no-stories">
          <p>Vous n'avez pas encore créé d'histoire.</p>
          <Link to="/create-story" className="btn btn-primary">
            Créer votre première histoire
          </Link>
        </div>
      ) : (
        <div className="stories-list">
          {stories.map((story) => (
            <div key={story.id} className="story-item">
              <div className="story-item-content">
                <h3>{story.title}</h3>
                <p className="story-status">
                  Statut: <span className={`status-badge ${story.status}`}>
                    {story.status === 'published' ? 'Publié' : 'Brouillon'}
                  </span>
                </p>
                {story.description && (
                  <p className="story-description">{story.description}</p>
                )}
                <div className="story-mini-stats">
                  <span className="mini-stat">
                    🎮 {story.play_count || 0} parties
                  </span>
                  <span className="mini-stat">
                    ✅ {story.completed_count || 0} terminées
                  </span>
                  <span className="mini-stat">
                    ❌ {story.abandoned_count || 0} abandonnées
                  </span>
                  {story.avg_rating && (
                    <span className="mini-stat">
                      ⭐ {story.avg_rating} ({story.rating_count})
                    </span>
                  )}
                </div>
              </div>
              <div className="story-item-actions">
                <Link to={`/edit-story/${story.id}`} className="btn btn-secondary">
                  Modifier
                </Link>
                <Link to={`/story/${story.id}`} className="btn btn-secondary">
                  Voir
                </Link>
                <Link to={`/story-stats/${story.id}`} className="btn btn-info">
                  📈 Stats
                </Link>
                <button
                  onClick={() => handleStatusChange(
                    story.id,
                    story.status === 'published' ? 'draft' : 'published'
                  )}
                  className={`btn ${story.status === 'published' ? 'btn-secondary' : 'btn-success'}`}
                >
                  {story.status === 'published' ? 'Mettre en brouillon' : 'Publier'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MyStories;

