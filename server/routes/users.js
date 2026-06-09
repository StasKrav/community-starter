// server/routes/users.js
const express = require('express');
const { db } = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

// Получить профиль пользователя
router.get('/:id', (req, res) => {
  db.get(
    `SELECT id, name, email, avatar, instruments, city, bio, genres, rating, verified, created_at
     FROM users WHERE id = ?`,
    [req.params.id],
    (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
      res.json(user);
    }
  );
});

// Обновить профиль
router.put('/me', authMiddleware, (req, res) => {
  const { name, instruments, city, bio, genres } = req.body;
  
  db.run(
    `UPDATE users SET name = ?, instruments = ?, city = ?, bio = ?, genres = ? WHERE id = ?`,
    [name, instruments || '', city || '', bio || '', genres || '', req.userId],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

// Поиск пользователей
router.get('/search/query', (req, res) => {
  const { q } = req.query;
  
  if (!q || q.trim() === '') {
    return res.json([]);
  }

  const searchTerm = `%${q.trim()}%`;

  db.all(
    `SELECT id, name, instruments, city, genres, avatar, rating 
     FROM users 
     WHERE name LIKE ? COLLATE NOCASE
        OR instruments LIKE ? COLLATE NOCASE
        OR city LIKE ? COLLATE NOCASE
        OR genres LIKE ? COLLATE NOCASE
     LIMIT 30`,
    [searchTerm, searchTerm, searchTerm, searchTerm],
    (err, users) => {
      if (err) {
        console.error('❌ Ошибка поиска:', err.message);
        return res.status(500).json({ error: err.message });
      }
      console.log(`🔍 Поиск: "${q}" → найдено ${users.length} пользователей`);
      res.json(users);
    }
  );
});

module.exports = router;
