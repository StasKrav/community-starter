// server/routes/posts.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');
const { authMiddleware, optionalAuthMiddleware } = require('../auth');

const router = express.Router();

// Получить ленту
router.get('/', optionalAuthMiddleware, (req, res) => {
  let query = `
    SELECT p.*, u.name as author_name, u.avatar as author_avatar
    FROM posts p
    JOIN users u ON p.user_id = u.id
    WHERE p.status = 'active'
    ORDER BY p.created_at DESC
  `;
  
  db.all(query, [], (err, posts) => {
    if (err) return res.status(500).json({ error: err.message });
    
    // Если пользователь авторизован, проверяем лайки
    if (req.userId) {
      const postIds = posts.map(p => p.id);
      if (postIds.length) {
        db.all(`SELECT post_id FROM likes WHERE user_id = ? AND post_id IN (${postIds.map(() => '?').join(',')})`, [req.userId, ...postIds], (err, likes) => {
          const likedSet = new Set(likes.map(l => l.post_id));
          posts.forEach(p => { p.is_liked = likedSet.has(p.id); });
          res.json(posts);
        });
        return;
      }
    }
    posts.forEach(p => { p.is_liked = false; });
    res.json(posts);
  });
});

// Создать пост
router.post('/', authMiddleware, async (req, res) => {
  const { type, title, content, media_url, media_type, tags } = req.body;
  
  if (!content && !media_url) {
    return res.status(400).json({ error: 'Добавьте текст или медиафайл' });
  }
  
  const postId = uuidv4();
  const tagsStr = tags ? (Array.isArray(tags) ? tags.join(',') : tags) : '';
  
  db.run(
    `INSERT INTO posts (id, user_id, type, title, content, media_url, media_type, tags, created_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [postId, req.userId, type || 'text', title || '', content || '', media_url || null, media_type || null, tagsStr, Date.now(), 'active'],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      
      db.get(`SELECT p.*, u.name as author_name FROM posts p JOIN users u ON p.user_id = u.id WHERE p.id = ?`, [postId], (err, post) => {
        res.json({ success: true, post });
      });
    }
  );
});

// Лайкнуть пост
router.post('/:id/like', authMiddleware, (req, res) => {
  const { id } = req.params;
  
  db.get("SELECT id FROM likes WHERE user_id = ? AND post_id = ?", [req.userId, id], (err, like) => {
    if (like) {
      // Удалить лайк
      db.run("DELETE FROM likes WHERE user_id = ? AND post_id = ?", [req.userId, id], (err) => {
        db.run("UPDATE posts SET likes = likes - 1 WHERE id = ?", [id]);
        res.json({ success: true, liked: false });
      });
    } else {
      // Добавить лайк
      db.run("INSERT INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)", [req.userId, id, Date.now()], (err) => {
        db.run("UPDATE posts SET likes = likes + 1 WHERE id = ?", [id]);
        res.json({ success: true, liked: true });
      });
    }
  });
});

// Получить посты пользователя
router.get('/user/:userId', (req, res) => {
  db.all(
    `SELECT p.*, u.name as author_name FROM posts p
     JOIN users u ON p.user_id = u.id
     WHERE p.user_id = ? AND p.status = 'active'
     ORDER BY p.created_at DESC`,
    [req.params.userId],
    (err, posts) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(posts);
    }
  );
});

// Удалить пост
router.delete('/:id', authMiddleware, (req, res) => {
  db.run("UPDATE posts SET status = 'deleted' WHERE id = ? AND user_id = ?", [req.params.id, req.userId], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

module.exports = router;
