const express = require('express');
const { mysqlPool } = require('../config/database');
const PageContent = require('../models/PageContent');
const ChoiceContent = require('../models/ChoiceContent');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// Démarrer ou reprendre une partie
router.post('/start/:storyId', async (req, res) => {
  try {
    const storyId = parseInt(req.params.storyId);

    // Vérifier que l'histoire existe et est publiée
    const [stories] = await mysqlPool.execute(
      'SELECT * FROM stories WHERE id = ? AND status = ? AND is_suspended = FALSE',
      [storyId, 'published']
    );

    if (stories.length === 0) {
      return res.status(404).json({ error: 'Story not found or not available' });
    }

    const story = stories[0];

    if (!story.start_page_id) {
      return res.status(400).json({ error: 'Story has no start page defined' });
    }

    // Vérifier s'il y a une session en cours (non terminée)
    const [existingSessions] = await mysqlPool.execute(
      'SELECT * FROM game_sessions WHERE user_id = ? AND story_id = ? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1',
      [req.user.id, storyId]
    );

    let sessionId;
    let pageId;
    let path = [];

    if (existingSessions.length > 0 && existingSessions[0].current_page_id) {
      // Reprendre la session existante
      const existingSession = existingSessions[0];
      sessionId = existingSession.id;
      pageId = existingSession.current_page_id;
      path = existingSession.path ? JSON.parse(existingSession.path) : [];
    } else {
      // Créer une nouvelle session de jeu
      const initialPath = JSON.stringify([story.start_page_id]);
      const [sessionResult] = await mysqlPool.execute(
        'INSERT INTO game_sessions (user_id, story_id, current_page_id, path) VALUES (?, ?, ?, ?)',
        [req.user.id, storyId, story.start_page_id, initialPath]
      );
      sessionId = sessionResult.insertId;
      pageId = story.start_page_id;
      path = [story.start_page_id];
    }

    // Récupérer la page
    const [pages] = await mysqlPool.execute(
      'SELECT * FROM pages WHERE id = ?',
      [pageId]
    );

    if (pages.length === 0) {
      return res.status(404).json({ error: 'Page not found' });
    }

    const page = pages[0];

    // Récupérer le contenu de la page depuis MongoDB
    const pageContent = await PageContent.findOne({ page_id: page.id });

    // Récupérer les choix de la page
    const [choices] = await mysqlPool.execute(
      'SELECT * FROM choices WHERE page_id = ? ORDER BY created_at ASC',
      [page.id]
    );

    const choiceIds = choices.map(c => c.id);
    const choiceContents = await ChoiceContent.find({ choice_id: { $in: choiceIds } });

    const choiceContentMap = {};
    choiceContents.forEach(content => {
      choiceContentMap[content.choice_id] = content.text;
    });

    const choicesWithText = choices.map(choice => ({
      ...choice,
      text: choiceContentMap[choice.id] || ''
    }));

    res.json({
      session_id: sessionId,
      page: {
        ...page,
        text: pageContent?.text || '',
        images: pageContent?.images || []
      },
      choices: choicesWithText,
      is_ending: page.is_ending,
      resumed: existingSessions.length > 0 && existingSessions[0].current_page_id ? true : false
    });
  } catch (error) {
    console.error('Start game error:', error.message);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// Faire un choix et aller à la page suivante
router.post('/choose', async (req, res) => {
  try {
    const { session_id, choice_id } = req.body;

    if (!session_id || !choice_id) {
      return res.status(400).json({ error: 'Session ID and choice ID are required' });
    }

    // Vérifier que la session existe et appartient à l'utilisateur
    const [sessions] = await mysqlPool.execute(
      'SELECT * FROM game_sessions WHERE id = ? AND user_id = ?',
      [session_id, req.user.id]
    );

    if (sessions.length === 0) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const session = sessions[0];

    if (session.ended_at) {
      return res.status(400).json({ error: 'Session already ended' });
    }

    // Récupérer le choix
    const [choices] = await mysqlPool.execute(
      'SELECT * FROM choices WHERE id = ?',
      [choice_id]
    );

    if (choices.length === 0) {
      return res.status(404).json({ error: 'Choice not found' });
    }

    const choice = choices[0];

    // Vérifier que le choix appartient à l'histoire de la session
    const [pages] = await mysqlPool.execute(
      'SELECT story_id FROM pages WHERE id = ?',
      [choice.page_id]
    );

    if (pages.length === 0 || pages[0].story_id !== session.story_id) {
      return res.status(400).json({ error: 'Invalid choice for this story' });
    }

    // Mettre à jour le path
    let currentPath = session.path ? JSON.parse(session.path) : [];

    // Si pas de page cible, c'est une fin
    if (!choice.target_page_id) {
      // Terminer la session
      await mysqlPool.execute(
        'UPDATE game_sessions SET ending_page_id = ?, ended_at = NOW(), path = ? WHERE id = ?',
        [choice.page_id, JSON.stringify(currentPath), session_id]
      );

      // Calculer les statistiques de fin
      const stats = await getEndingStats(session.story_id, choice.page_id, currentPath);

      return res.json({
        message: 'Story ended',
        is_ending: true,
        stats
      });
    }

    // Récupérer la page cible
    const [targetPages] = await mysqlPool.execute(
      'SELECT * FROM pages WHERE id = ?',
      [choice.target_page_id]
    );

    if (targetPages.length === 0) {
      return res.status(404).json({ error: 'Target page not found' });
    }

    const targetPage = targetPages[0];

    // Ajouter la page au path
    currentPath.push(targetPage.id);

    // Si c'est une page finale, terminer la session
    if (targetPage.is_ending) {
      await mysqlPool.execute(
        'UPDATE game_sessions SET ending_page_id = ?, ended_at = NOW(), current_page_id = ?, path = ? WHERE id = ?',
        [targetPage.id, targetPage.id, JSON.stringify(currentPath), session_id]
      );

      // Calculer les statistiques de fin
      const stats = await getEndingStats(session.story_id, targetPage.id, currentPath);

      // Récupérer le contenu de la page depuis MongoDB
      const pageContent = await PageContent.findOne({ page_id: targetPage.id });

      return res.json({
        page: {
          ...targetPage,
          text: pageContent?.text || '',
          images: pageContent?.images || []
        },
        choices: [],
        is_ending: true,
        stats
      });
    }

    // Sauvegarder la progression
    await mysqlPool.execute(
      'UPDATE game_sessions SET current_page_id = ?, path = ? WHERE id = ?',
      [targetPage.id, JSON.stringify(currentPath), session_id]
    );

    // Récupérer le contenu de la page depuis MongoDB
    const pageContent = await PageContent.findOne({ page_id: targetPage.id });

    // Récupérer les choix de la page
    const [nextChoices] = await mysqlPool.execute(
      'SELECT * FROM choices WHERE page_id = ? ORDER BY created_at ASC',
      [targetPage.id]
    );

    const choiceIds = nextChoices.map(c => c.id);
    const choiceContents = await ChoiceContent.find({ choice_id: { $in: choiceIds } });

    const choiceContentMap = {};
    choiceContents.forEach(content => {
      choiceContentMap[content.choice_id] = content.text;
    });

    const choicesWithText = nextChoices.map(choice => ({
      ...choice,
      text: choiceContentMap[choice.id] || ''
    }));

    res.json({
      page: {
        ...targetPage,
        text: pageContent?.text || '',
        images: pageContent?.images || []
      },
      choices: choicesWithText,
      is_ending: targetPage.is_ending
    });
  } catch (error) {
    console.error('Choose error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Fonction helper pour calculer les statistiques de fin
async function getEndingStats(storyId, endingPageId, currentPath) {
  try {
    // Nombre total de parties terminées pour cette histoire
    const [totalGames] = await mysqlPool.execute(
      'SELECT COUNT(*) as count FROM game_sessions WHERE story_id = ? AND ended_at IS NOT NULL',
      [storyId]
    );

    // Nombre de fois que cette fin a été atteinte
    const [thisEnding] = await mysqlPool.execute(
      'SELECT COUNT(*) as count FROM game_sessions WHERE story_id = ? AND ending_page_id = ? AND ended_at IS NOT NULL',
      [storyId, endingPageId]
    );

    // Récupérer le label de la fin
    const [endingPage] = await mysqlPool.execute(
      'SELECT ending_label FROM pages WHERE id = ?',
      [endingPageId]
    );

    // Calculer le % de joueurs ayant pris le même chemin
    const pathStr = JSON.stringify(currentPath);
    const [samePath] = await mysqlPool.execute(
      'SELECT COUNT(*) as count FROM game_sessions WHERE story_id = ? AND path = ? AND ended_at IS NOT NULL',
      [storyId, pathStr]
    );

    // Répartition des fins en %
    const [allEndings] = await mysqlPool.execute(
      `SELECT p.id, p.ending_label, COUNT(gs.id) as count 
       FROM pages p 
       LEFT JOIN game_sessions gs ON gs.ending_page_id = p.id AND gs.ended_at IS NOT NULL
       WHERE p.story_id = ? AND p.is_ending = TRUE 
       GROUP BY p.id`,
      [storyId]
    );

    const total = totalGames[0].count;
    const endingsDistribution = allEndings.map(e => ({
      id: e.id,
      label: e.ending_label || `Fin ${e.id}`,
      count: e.count,
      percentage: total > 0 ? Math.round((e.count / total) * 100) : 0
    }));

    return {
      totalGames: total,
      thisEndingCount: thisEnding[0].count,
      endingLabel: endingPage[0]?.ending_label || null,
      samePathPercentage: total > 0 ? Math.round((samePath[0].count / total) * 100) : 100,
      endingsDistribution
    };
  } catch (error) {
    console.error('Error calculating stats:', error);
    return null;
  }
}

// Obtenir l'historique des parties de l'utilisateur
router.get('/my-sessions', async (req, res) => {
  try {
    const [sessions] = await mysqlPool.execute(
      `SELECT gs.*, s.title as story_title, s.author_id,
              u.username as author_name, p.ending_label
       FROM game_sessions gs
       JOIN stories s ON gs.story_id = s.id
       JOIN users u ON s.author_id = u.id
       LEFT JOIN pages p ON gs.ending_page_id = p.id
       WHERE gs.user_id = ?
       ORDER BY gs.started_at DESC`,
      [req.user.id]
    );

    res.json({ sessions });
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Obtenir les fins débloquées pour une histoire
router.get('/unlocked-endings/:storyId', async (req, res) => {
  try {
    const storyId = parseInt(req.params.storyId);

    // Récupérer toutes les fins de l'histoire
    const [allEndings] = await mysqlPool.execute(
      'SELECT id, ending_label FROM pages WHERE story_id = ? AND is_ending = TRUE',
      [storyId]
    );

    // Récupérer les fins débloquées par l'utilisateur
    const [unlockedEndings] = await mysqlPool.execute(
      `SELECT DISTINCT p.id, p.ending_label 
       FROM game_sessions gs 
       JOIN pages p ON gs.ending_page_id = p.id 
       WHERE gs.user_id = ? AND gs.story_id = ? AND gs.ended_at IS NOT NULL`,
      [req.user.id, storyId]
    );

    const unlockedIds = unlockedEndings.map(e => e.id);

    const endings = allEndings.map(e => ({
      id: e.id,
      label: e.ending_label || `Fin ${e.id}`,
      unlocked: unlockedIds.includes(e.id)
    }));

    res.json({
      total: allEndings.length,
      unlocked: unlockedEndings.length,
      endings
    });
  } catch (error) {
    console.error('Get unlocked endings error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Recommencer une nouvelle partie (abandonner la session en cours)
router.post('/restart/:storyId', async (req, res) => {
  try {
    const storyId = parseInt(req.params.storyId);

    // Marquer les sessions en cours comme abandonnées
    await mysqlPool.execute(
      'UPDATE game_sessions SET ended_at = NOW() WHERE user_id = ? AND story_id = ? AND ended_at IS NULL',
      [req.user.id, storyId]
    );

    res.json({ message: 'Session reset, ready to start new game' });
  } catch (error) {
    console.error('Restart error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;

