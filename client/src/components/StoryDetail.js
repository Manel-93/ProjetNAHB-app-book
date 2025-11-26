import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import './StoryDetail.css';

function StoryDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [story, setStory] = useState(null);
  const [ratings, setRatings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Rating form
  const [myRating, setMyRating] = useState(0);
  const [myComment, setMyComment] = useState('');
  const [hoverRating, setHoverRating] = useState(0);
  
  // Report form
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    fetchStory();
    if (user) {
      fetchMyRating();
    }
  }, [id, user]);

  const fetchStory = async () => {
    try {
      const response = await axios.get(`/api/stories/${id}`);
      setStory(response.data.story);
      setRatings(response.data.ratings || []);
    } catch (error) {
      setError('Histoire non trouvée');
      console.error('Error fetching story:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyRating = async () => {
    try {
      const response = await axios.get(`/api/stories/${id}/my-rating`);
      if (response.data.rating) {
        setMyRating(response.data.rating.rating);
        setMyComment(response.data.rating.comment || '');
      }
    } catch (error) {
      console.error('Error fetching my rating:', error);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette histoire ?')) {
      return;
    }

    try {
      await axios.delete(`/api/stories/${id}`);
      navigate('/my-stories');
    } catch (error) {
      alert('Erreur lors de la suppression');
      console.error('Error deleting story:', error);
    }
  };

  const handleRatingSubmit = async (e) => {
    e.preventDefault();
    if (myRating === 0) {
      alert('Veuillez sélectionner une note');
      return;
    }
    try {
      await axios.post(`/api/stories/${id}/rate`, {
        rating: myRating,
        comment: myComment
      });
      alert('Note enregistrée !');
      fetchStory();
    } catch (error) {
      alert('Erreur lors de l\'enregistrement');
      console.error('Error submitting rating:', error);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (reportReason.length < 10) {
      alert('Veuillez expliquer la raison (min. 10 caractères)');
      return;
    }
    try {
      await axios.post(`/api/stories/${id}/report`, {
        reason: reportReason
      });
      alert('Signalement envoyé. Merci !');
      setShowReportForm(false);
      setReportReason('');
    } catch (error) {
      alert('Erreur lors du signalement');
      console.error('Error submitting report:', error);
    }
  };

  const renderStars = (rating, interactive = false) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      stars.push(
        <span
          key={i}
          className={`star ${i <= (interactive ? (hoverRating || myRating) : rating) ? 'filled' : ''} ${interactive ? 'interactive' : ''}`}
          onClick={interactive ? () => setMyRating(i) : undefined}
          onMouseEnter={interactive ? () => setHoverRating(i) : undefined}
          onMouseLeave={interactive ? () => setHoverRating(0) : undefined}
        >
          ★
        </span>
      );
    }
    return stars;
  };

  if (loading) {
    return <div className="container">Chargement...</div>;
  }

  if (error || !story) {
    return <div className="container">{error || 'Histoire non trouvée'}</div>;
  }

  const isAuthor = user && story.author_id === user.id;

  return (
    <div className="container">
      <div className="story-detail">
        <h1>{story.title}</h1>
        <p className="story-meta">
          Par <strong>{story.author_name}</strong> • {story.play_count || 0} parties jouées
        </p>
        
        {story.avg_rating > 0 && (
          <div className="story-rating-display">
            {renderStars(Math.round(story.avg_rating))}
            <span className="rating-text">
              {Number(story.avg_rating).toFixed(1)}/5 ({story.rating_count} avis)
            </span>
          </div>
        )}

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

        <div className="story-actions">
          {story.status === 'published' && (
            <Link to={`/play/${id}`} className="btn btn-primary">
              Jouer cette histoire
            </Link>
          )}
          {isAuthor && (
            <>
              <Link to={`/edit-story/${id}`} className="btn btn-secondary">
                Modifier
              </Link>
              <button onClick={handleDelete} className="btn btn-danger">
                Supprimer
              </button>
            </>
          )}
          {user && !isAuthor && (
            <button 
              onClick={() => setShowReportForm(!showReportForm)} 
              className="btn btn-warning"
            >
              🚩 Signaler
            </button>
          )}
        </div>

        {/* Formulaire de signalement */}
        {showReportForm && (
          <div className="report-form">
            <h3>Signaler cette histoire</h3>
            <form onSubmit={handleReportSubmit}>
              <textarea
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Expliquez pourquoi vous signalez cette histoire..."
                rows={3}
                required
                minLength={10}
                maxLength={500}
              />
              <div className="form-actions">
                <button type="submit" className="btn btn-danger">
                  Envoyer le signalement
                </button>
                <button 
                  type="button" 
                  onClick={() => setShowReportForm(false)} 
                  className="btn btn-secondary"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Formulaire de notation */}
        {user && !isAuthor && story.status === 'published' && (
          <div className="rating-form">
            <h3>Donnez votre avis</h3>
            <form onSubmit={handleRatingSubmit}>
              <div className="rating-stars">
                {renderStars(myRating, true)}
              </div>
              <textarea
                value={myComment}
                onChange={(e) => setMyComment(e.target.value)}
                placeholder="Votre commentaire (optionnel)..."
                rows={3}
              />
              <button type="submit" className="btn btn-primary">
                {myRating > 0 ? 'Modifier ma note' : 'Enregistrer ma note'}
              </button>
            </form>
          </div>
        )}

        {/* Commentaires */}
        {ratings.length > 0 && (
          <div className="comments-section">
            <h3>Avis des lecteurs ({ratings.length})</h3>
            {ratings.map((rating) => (
              <div key={rating.id} className="comment-card">
                <div className="comment-header">
                  <strong>{rating.username}</strong>
                  <span className="comment-rating">{renderStars(rating.rating)}</span>
                </div>
                {rating.comment && (
                  <p className="comment-text">{rating.comment}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default StoryDetail;

