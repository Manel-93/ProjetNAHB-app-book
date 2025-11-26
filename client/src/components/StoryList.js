import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import './StoryList.css';

function StoryList() {
  const [stories, setStories] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTheme, setSelectedTheme] = useState('');
  const [themes, setThemes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStories();
    fetchThemes();
  }, []);

  const fetchThemes = async () => {
    try {
      const response = await axios.get('/api/stories/themes/list');
      setThemes(response.data.themes);
    } catch (error) {
      console.error('Error fetching themes:', error);
    }
  };

  const fetchStories = async (theme = '') => {
    try {
      let url = '/api/stories';
      if (theme) {
        url += `?theme=${encodeURIComponent(theme)}`;
      }
      const response = await axios.get(url);
      setStories(response.data.stories);
    } catch (error) {
      console.error('Error fetching stories:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    try {
      let url = '/api/stories/search?q=' + encodeURIComponent(searchTerm);
      if (selectedTheme) {
        url += '&theme=' + encodeURIComponent(selectedTheme);
      }
      const response = await axios.get(url);
      setStories(response.data.stories);
    } catch (error) {
      console.error('Error searching stories:', error);
    }
  };

  const handleThemeChange = (e) => {
    const theme = e.target.value;
    setSelectedTheme(theme);
    if (!searchTerm.trim()) {
      fetchStories(theme);
    }
  };

  const renderStars = (rating) => {
    const stars = [];
    const roundedRating = Math.round(rating);
    for (let i = 1; i <= 5; i++) {
      stars.push(
        <span key={i} className={i <= roundedRating ? 'star filled' : 'star'}>★</span>
      );
    }
    return stars;
  };

  if (loading) {
    return <div className="container">Chargement...</div>;
  }

  return (
    <div className="container">
      <h1>Histoires disponibles</h1>
      <form onSubmit={handleSearch} className="search-form">
        <input
          type="text"
          placeholder="Rechercher une histoire..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
        />
        <select 
          value={selectedTheme} 
          onChange={handleThemeChange}
          className="theme-select"
        >
          <option value="">Tous les thèmes</option>
          {themes.map((theme, idx) => (
            <option key={idx} value={theme}>{theme}</option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary">
          Rechercher
        </button>
      </form>

      {stories.length === 0 ? (
        <div className="no-stories">
          <p>Aucune histoire disponible pour le moment.</p>
        </div>
      ) : (
        <div className="stories-grid">
          {stories.map((story) => (
            <div key={story.id} className="story-card">
              <h3>{story.title}</h3>
              <p className="story-author">Par {story.author_name}</p>
              {story.theme && (
                <span className="story-theme">{story.theme}</span>
              )}
              {story.description && (
                <p className="story-description">{story.description}</p>
              )}
              {story.tags && (
                <div className="story-tags">
                  {story.tags.split(',').map((tag, idx) => (
                    <span key={idx} className="tag">{tag.trim()}</span>
                  ))}
                </div>
              )}
              <div className="story-stats">
                <span>{story.play_count || 0} parties jouées</span>
                {story.avg_rating > 0 && (
                  <span className="story-rating">
                    {renderStars(story.avg_rating)} ({story.rating_count})
                  </span>
                )}
              </div>
              <Link to={`/story/${story.id}`} className="btn btn-primary">
                Voir les détails
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default StoryList;

