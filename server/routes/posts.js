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
  const { type, title, content, media_url, media_type, tags, original_filename } = req.body;
  
  if (!content && !media_url) {
    return res.status(400).json({ error: 'Добавьте текст или медиафайл' });
  }
  
  const postId = uuidv4();
  const tagsStr = tags ? (Array.isArray(tags) ? tags.join(',') : tags) : '';
  
  db.run(
      `INSERT INTO posts (id, user_id, type, title, content, media_url, media_type, tags, original_filename, created_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [postId, req.userId, type || 'text', title || '', content || '', media_url || null, media_type || null, tagsStr, original_filename || null, Date.now(), 'active'],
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

// Поиск по постам
router.get('/search', optionalAuthMiddleware, (req, res) => {
  const { q, type, tag, city, genre, limit = 50 } = req.query;
  
  let sql = `
    SELECT p.*, u.name as author_name, u.city as author_city, u.genres as author_genres
    FROM posts p
    JOIN users u ON p.user_id = u.id
    WHERE p.status = 'active'
  `;
  let params = [];
  
  // Поиск по тексту
  if (q) {
    sql += ` AND (p.title LIKE ? OR p.content LIKE ?)`;
    params.push(`%${q}%`, `%${q}%`);
  }
  
  // Фильтр по типу поста
  if (type && type !== 'all') {
    sql += ` AND p.type = ?`;
    params.push(type);
  }
  
  // Фильтр по тегам
  if (tag) {
    sql += ` AND p.tags LIKE ?`;
    params.push(`%${tag}%`);
  }
  
  // Фильтр по городу автора
  if (city) {
    sql += ` AND u.city LIKE ?`;
    params.push(`%${city}%`);
  }
  
  // Фильтр по жанру автора
  if (genre) {
    sql += ` AND u.genres LIKE ?`;
    params.push(`%${genre}%`);
  }
  
  sql += ` ORDER BY p.created_at DESC LIMIT ?`;
  params.push(parseInt(limit));
  
  db.all(sql, params, (err, posts) => {
    if (err) return res.status(500).json({ error: err.message });
    
    // Добавляем информацию о лайках для авторизованного пользователя
    if (req.userId && posts.length) {
      const postIds = posts.map(p => p.id);
      db.all(`SELECT post_id FROM likes WHERE user_id = ? AND post_id IN (${postIds.map(() => '?').join(',')})`, 
        [req.userId, ...postIds], 
        (err, likes) => {
          const likedSet = new Set(likes.map(l => l.post_id));
          posts.forEach(p => { p.is_liked = likedSet.has(p.id); });
          res.json(posts);
        });
    } else {
      posts.forEach(p => { p.is_liked = false; });
      res.json(posts);
    }
  });
});

// Универсальный поиск (посты + пользователи)
router.get('/search/all', optionalAuthMiddleware, (req, res) => {
  const { q, limit = 20 } = req.query;
  
  if (!q) {
    return res.json({ posts: [], users: [] });
  }
  
  // Параллельные запросы
  const postsPromise = new Promise((resolve, reject) => {
    db.all(
      `SELECT p.*, u.name as author_name FROM posts p
       JOIN users u ON p.user_id = u.id
       WHERE p.status = 'active' AND (p.title LIKE ? OR p.content LIKE ?)
       ORDER BY p.created_at DESC LIMIT ?`,
      [`%${q}%`, `%${q}%`, parseInt(limit)],
      (err, rows) => err ? reject(err) : resolve(rows)
    );
  });
  
  const usersPromise = new Promise((resolve, reject) => {
    db.all(
      `SELECT id, name, avatar, instruments, city, genres FROM users
       WHERE name LIKE ? OR instruments LIKE ? OR city LIKE ?
       LIMIT ?`,
      [`%${q}%`, `%${q}%`, `%${q}%`, parseInt(limit)],
      (err, rows) => err ? reject(err) : resolve(rows)
    );
  });
  
  Promise.all([postsPromise, usersPromise])
    .then(([posts, users]) => {
      res.json({ posts, users });
    })
    .catch(err => res.status(500).json({ error: err.message }));
});

// Редактировать пост
router.put('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  const { title, content, tags } = req.body;
  
  db.get("SELECT user_id FROM posts WHERE id = ? AND status = 'active'", [id], (err, post) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!post) return res.status(404).json({ error: 'Пост не найден' });
    if (post.user_id !== req.userId && req.userRole !== 'admin') {
      return res.status(403).json({ error: 'Нет прав для редактирования' });
    }
    
    const tagsStr = tags ? (Array.isArray(tags) ? tags.join(',') : tags) : null;
    
    db.run(
      `UPDATE posts SET title = ?, content = ?, tags = ?, updated_at = ? WHERE id = ?`,
      [title || '', content || '', tagsStr, Date.now(), id],
      function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
      }
    );
  });
});

// Удалить пост (мягкое удаление)
router.delete('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  
  db.get("SELECT user_id FROM posts WHERE id = ?", [id], (err, post) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!post) return res.status(404).json({ error: 'Пост не найден' });
    if (post.user_id !== req.userId && req.userRole !== 'admin') {
      return res.status(403).json({ error: 'Нет прав для удаления' });
    }
    
    db.run(`UPDATE posts SET status = 'deleted' WHERE id = ?`, [id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});
