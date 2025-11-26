const express = require('express');
const { body, validationResult } = require('express-validator');
const { mysqlPool } = require('../config/database');
const StoryContent = require('../models/StoryContent');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Toutes les routes nécessitent une authentification
router.use(authenticate);

// Créer une histoire
router.post('/', [
  body('title').trim().isLength({ min: 1, max: 255 }).withMessage('Title is required'),
  body('description').optional().trim(),
  body('tags').optional().trim(),
  body('theme').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { title, description, tags, theme } = req.body;
    const authorId = req.user.id;

    // Créer l'histoire dans MySQL (compatible avec ou sans colonne theme)
    let result;
    try {
      [result] = await mysqlPool.execute(
        'INSERT INTO stories (author_id, title, description, tags, theme, status) VALUES (?, ?, ?, ?, ?, ?)',
        [authorId, title, description || null, tags || null, theme || null, 'draft']
      );
    } catch (err) {
      // Si la colonne theme n'existe pas, essayer sans
      if (err.code === 'ER_BAD_FIELD_ERROR') {
        [result] = await mysqlPool.execute(
          'INSERT INTO stories (author_id, title, description, tags, status) VALUES (?, ?, ?, ?, ?)',
          [authorId, title, description || null, tags || null, 'draft']
        );
      } else {
        throw err;
      }
    }

    const storyId = result.insertId;

    // Créer un document vide dans MongoDB pour le contenu
    await StoryContent.create({
      story_id: storyId,
      content: {}
    });

    res.status(201).json({
      message: 'Story created successfully',
      story: {
        id: storyId,
        author_id: authorId,
        title,
        description,
        tags,
        theme,
        status: 'draft',
        start_page_id: null
      }
    });
  } catch (error) {
    console.error('Create story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Lister toutes les histoires (publiées ou toutes si admin)
router.get('/', async (req, res) => {
  try {
    const { theme } = req.query;
    
    // Requête de base sans theme pour être compatible
    let query = `
      SELECT s.*, u.username as author_name,
             COUNT(DISTINCT gs.id) as play_count
      FROM stories s
      LEFT JOIN users u ON s.author_id = u.id
      LEFT JOIN game_sessions gs ON s.id = gs.story_id
    `;
    const params = [];
    const conditions = [];

    // Si l'utilisateur n'est pas admin, ne montrer que les histoires publiées et non suspendues
    if (req.user.role !== 'admin') {
      conditions.push('s.status = ? AND s.is_suspended = FALSE');
      params.push('published');
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' GROUP BY s.id ORDER BY s.created_at DESC';

    const [stories] = await mysqlPool.execute(query, params);

    res.json({ stories });
  } catch (error) {
    console.error('List stories error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Obtenir la liste des thèmes disponibles
router.get('/themes/list', async (req, res) => {
  try {
    const [themes] = await mysqlPool.execute(
      'SELECT DISTINCT theme FROM stories WHERE theme IS NOT NULL AND status = ? AND is_suspended = FALSE',
      ['published']
    );
    res.json({ themes: themes.map(t => t.theme) });
  } catch (error) {
    // Si la colonne theme n'existe pas, retourner une liste vide
    if (error.code === 'ER_BAD_FIELD_ERROR') {
      return res.json({ themes: [] });
    }
    console.error('Get themes error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Rechercher des histoires
router.get('/search', async (req, res) => {
  try {
    const searchTerm = req.query.q || '';
    let query = `
      SELECT s.*, u.username as author_name,
             COUNT(DISTINCT gs.id) as play_count
      FROM stories s
      LEFT JOIN users u ON s.author_id = u.id
      LEFT JOIN game_sessions gs ON s.id = gs.story_id
      WHERE s.title LIKE ? AND s.status = ? AND s.is_suspended = FALSE
      GROUP BY s.id ORDER BY s.created_at DESC
    `;
    const [stories] = await mysqlPool.execute(query, [`%${searchTerm}%`, 'published']);

    res.json({ stories });
  } catch (error) {
    console.error('Search stories error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Obtenir une histoire par ID
router.get('/:id', async (req, res) => {
  try {
    const storyId = parseInt(req.params.id);

    const [stories] = await mysqlPool.execute(
      `SELECT s.*, u.username as author_name,
              COUNT(DISTINCT gs.id) as play_count
       FROM stories s
       LEFT JOIN users u ON s.author_id = u.id
       LEFT JOIN game_sessions gs ON s.id = gs.story_id
       WHERE s.id = ?
       GROUP BY s.id`,
      [storyId]
    );

    if (stories.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    const story = stories[0];

    // Vérifier les permissions (auteur ou admin peut voir les brouillons)
    if (story.status === 'draft' && story.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Essayer de récupérer les commentaires (peut échouer si table n'existe pas)
    let ratings = [];
    try {
      const [ratingsResult] = await mysqlPool.execute(
        `SELECT r.*, u.username 
         FROM ratings r 
         JOIN users u ON r.user_id = u.id 
         WHERE r.story_id = ? 
         ORDER BY r.created_at DESC`,
        [storyId]
      );
      ratings = ratingsResult;
    } catch (err) {
      // Table ratings n'existe peut-être pas encore
    }

    res.json({ story, ratings });
  } catch (error) {
    console.error('Get story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Modifier une histoire
router.put('/:id', [
  body('title').optional().trim().isLength({ min: 1, max: 255 }),
  body('description').optional().trim(),
  body('tags').optional().trim(),
  body('theme').optional().trim(),
  body('status').optional().isIn(['draft', 'published']),
  body('start_page_id').optional()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const storyId = parseInt(req.params.id);

    // Vérifier que l'histoire existe et appartient à l'utilisateur
    const [stories] = await mysqlPool.execute(
      'SELECT author_id FROM stories WHERE id = ?',
      [storyId]
    );

    if (stories.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    if (stories[0].author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Construire la requête de mise à jour dynamiquement (sans theme)
    const updates = [];
    const values = [];

    if (req.body.title !== undefined) {
      updates.push('title = ?');
      values.push(req.body.title);
    }
    if (req.body.description !== undefined) {
      updates.push('description = ?');
      values.push(req.body.description);
    }
    if (req.body.tags !== undefined) {
      updates.push('tags = ?');
      values.push(req.body.tags);
    }
    if (req.body.status !== undefined) {
      updates.push('status = ?');
      values.push(req.body.status);
    }
    if (req.body.start_page_id !== undefined) {
      updates.push('start_page_id = ?');
      const pageId = req.body.start_page_id ? parseInt(req.body.start_page_id) : null;
      values.push(isNaN(pageId) ? null : pageId);
    }

    if (updates.length > 0) {
      values.push(storyId);
      await mysqlPool.execute(
        `UPDATE stories SET ${updates.join(', ')} WHERE id = ?`,
        values
      );
    }

    // Essayer de mettre à jour theme séparément (peut échouer si colonne n'existe pas)
    if (req.body.theme !== undefined) {
      try {
        await mysqlPool.execute(
          'UPDATE stories SET theme = ? WHERE id = ?',
          [req.body.theme, storyId]
        );
      } catch (err) {
        // Ignorer si la colonne n'existe pas
        if (err.code !== 'ER_BAD_FIELD_ERROR') throw err;
      }
    }

    // Récupérer l'histoire mise à jour
    const [updated] = await mysqlPool.execute(
      'SELECT * FROM stories WHERE id = ?',
      [storyId]
    );

    res.json({
      message: 'Story updated successfully',
      story: updated[0]
    });
  } catch (error) {
    console.error('Update story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Supprimer une histoire
router.delete('/:id', async (req, res) => {
  try {
    const storyId = parseInt(req.params.id);

    // Vérifier que l'histoire existe et appartient à l'utilisateur
    const [stories] = await mysqlPool.execute(
      'SELECT author_id FROM stories WHERE id = ?',
      [storyId]
    );

    if (stories.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    if (stories[0].author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Supprimer le contenu MongoDB
    await StoryContent.deleteOne({ story_id: storyId });

    // Supprimer l'histoire (cascade supprimera les pages et choix)
    await mysqlPool.execute('DELETE FROM stories WHERE id = ?', [storyId]);

    res.json({ message: 'Story deleted successfully' });
  } catch (error) {
    console.error('Delete story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Obtenir les histoires de l'utilisateur connecté
router.get('/my/stories', async (req, res) => {
  try {
    const [stories] = await mysqlPool.execute(
      `SELECT s.*, COUNT(DISTINCT gs.id) as play_count
       FROM stories s
       LEFT JOIN game_sessions gs ON s.id = gs.story_id
       WHERE s.author_id = ?
       GROUP BY s.id
       ORDER BY s.created_at DESC`,
      [req.user.id]
    );

    res.json({ stories });
  } catch (error) {
    console.error('Get my stories error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Noter une histoire
router.post('/:id/rate', [
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('comment').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const storyId = parseInt(req.params.id);
    const { rating, comment } = req.body;

    // Vérifier que l'histoire existe
    const [stories] = await mysqlPool.execute('SELECT id FROM stories WHERE id = ?', [storyId]);
    if (stories.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    // Insérer ou mettre à jour la note
    await mysqlPool.execute(
      `INSERT INTO ratings (user_id, story_id, rating, comment) 
       VALUES (?, ?, ?, ?) 
       ON DUPLICATE KEY UPDATE rating = ?, comment = ?, updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, storyId, rating, comment || null, rating, comment || null]
    );

    res.json({ message: 'Rating saved successfully' });
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') {
      return res.status(503).json({ error: 'Feature not available yet, please restart server' });
    }
    console.error('Rate story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Obtenir la note de l'utilisateur pour une histoire
router.get('/:id/my-rating', async (req, res) => {
  try {
    const storyId = parseInt(req.params.id);
    const [ratings] = await mysqlPool.execute(
      'SELECT * FROM ratings WHERE user_id = ? AND story_id = ?',
      [req.user.id, storyId]
    );

    res.json({ rating: ratings.length > 0 ? ratings[0] : null });
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') {
      return res.json({ rating: null });
    }
    console.error('Get my rating error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Signaler une histoire
router.post('/:id/report', [
  body('reason').trim().isLength({ min: 10, max: 500 }).withMessage('Reason must be between 10 and 500 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const storyId = parseInt(req.params.id);
    const { reason } = req.body;

    // Vérifier que l'histoire existe
    const [stories] = await mysqlPool.execute('SELECT id FROM stories WHERE id = ?', [storyId]);
    if (stories.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    await mysqlPool.execute(
      'INSERT INTO reports (user_id, story_id, reason) VALUES (?, ?, ?)',
      [req.user.id, storyId, reason]
    );

    res.json({ message: 'Report submitted successfully' });
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') {
      return res.status(503).json({ error: 'Feature not available yet, please restart server' });
    }
    console.error('Report story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;

