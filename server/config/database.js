const mysql = require('mysql2/promise');
const mongoose = require('mongoose');

// MySQL Connection Pool
const mysqlPool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'nahb',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// MongoDB (via Mongoose)
const connectMongoDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/nahb';
    await mongoose.connect(mongoURI, {
      autoIndex: true
    });
    console.log('Connected to MongoDB with Mongoose');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    throw error;
  }
};

// Initialize MySQL tables
const initMySQLTables = async () => {
  try {
    const connection = await mysqlPool.getConnection();
    
    // Users table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role ENUM('user', 'admin') DEFAULT 'user',
        is_banned BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Stories table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS stories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        author_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        tags VARCHAR(500),
        theme VARCHAR(100),
        status ENUM('draft', 'published') DEFAULT 'draft',
        start_page_id INT,
        is_suspended BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_author (author_id),
        INDEX idx_status (status),
        INDEX idx_theme (theme)
      )
    `);

    // Ajouter colonne theme si elle n'existe pas
    try {
      const [columns] = await connection.query(`SHOW COLUMNS FROM stories LIKE 'theme'`);
      if (columns.length === 0) {
        await connection.query(`ALTER TABLE stories ADD COLUMN theme VARCHAR(100) DEFAULT NULL`);
        console.log('Colonne theme ajoutée à stories');
      }
    } catch (e) { 
      console.log('Erreur ajout colonne theme:', e.message);
    }

    // Pages table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS pages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        story_id INT NOT NULL,
        is_ending BOOLEAN DEFAULT FALSE,
        ending_label VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
        INDEX idx_story (story_id)
      )
    `);

    // Ajouter colonne ending_label si elle n'existe pas
    try {
      const [columns] = await connection.query(`SHOW COLUMNS FROM pages LIKE 'ending_label'`);
      if (columns.length === 0) {
        await connection.query(`ALTER TABLE pages ADD COLUMN ending_label VARCHAR(100) DEFAULT NULL`);
        console.log('Colonne ending_label ajoutée à pages');
      }
    } catch (e) { 
      console.log('Erreur ajout colonne ending_label:', e.message);
    }

    // Choices table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS choices (
        id INT AUTO_INCREMENT PRIMARY KEY,
        page_id INT NOT NULL,
        target_page_id INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE,
        FOREIGN KEY (target_page_id) REFERENCES pages(id) ON DELETE SET NULL,
        INDEX idx_page (page_id),
        INDEX idx_target (target_page_id)
      )
    `);

    // Game sessions table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS game_sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        story_id INT NOT NULL,
        current_page_id INT,
        path JSON,
        ending_page_id INT,
        started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        ended_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
        FOREIGN KEY (current_page_id) REFERENCES pages(id) ON DELETE SET NULL,
        FOREIGN KEY (ending_page_id) REFERENCES pages(id) ON DELETE SET NULL,
        INDEX idx_user (user_id),
        INDEX idx_story (story_id)
      )
    `);

    // Ajouter colonnes pour sauvegarde du parcours
    try {
      await connection.query(`ALTER TABLE game_sessions ADD COLUMN current_page_id INT DEFAULT NULL`);
    } catch (e) { /* colonne existe déjà */ }
    try {
      await connection.query(`ALTER TABLE game_sessions ADD COLUMN path JSON DEFAULT NULL`);
    } catch (e) { /* colonne existe déjà */ }
    try {
      await connection.query(`ALTER TABLE game_sessions ADD COLUMN started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    } catch (e) { /* colonne existe déjà */ }
    try {
      await connection.query(`ALTER TABLE game_sessions ADD COLUMN ended_at TIMESTAMP NULL DEFAULT NULL`);
    } catch (e) { /* colonne existe déjà */ }

    // Ratings table (notes et commentaires)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS ratings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        story_id INT NOT NULL,
        rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
        comment TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY unique_user_story (user_id, story_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
        INDEX idx_story (story_id)
      )
    `);

    // Reports table (signalements)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS reports (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        story_id INT NOT NULL,
        reason VARCHAR(500) NOT NULL,
        status ENUM('pending', 'reviewed', 'dismissed') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
        INDEX idx_story (story_id),
        INDEX idx_status (status)
      )
    `);

    connection.release();
    console.log('MySQL tables initialized');
  } catch (error) {
    console.error('Error initializing MySQL tables:', error);
    throw error;
  }
};

module.exports = {
  mysqlPool,
  connectMongoDB,
  mongoose,
  initMySQLTables
};

