// server/routes/admin.js
const express = require('express');
const { db } = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

// Middleware проверки прав администратора
function adminOnly(req, res, next) {
  db.get("SELECT role FROM users WHERE id = ?", [req.userId], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Доступ только для администратора' });
    }
    next();
  });
}

// Добавьте этот эндпоинт в admin.js
router.get('/check', authMiddleware, (req, res) => {
  db.get("SELECT role FROM users WHERE id = ?", [req.userId], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ isAdmin: user?.role === 'admin' });
  });
});

// ========== СТАТИСТИКА ==========
router.get('/stats', authMiddleware, adminOnly, (req, res) => {
  const queries = {
    totalUsers: 'SELECT COUNT(*) as count FROM users',
    verifiedUsers: 'SELECT COUNT(*) as count FROM users WHERE verified = 1',
    totalPosts: 'SELECT COUNT(*) as count FROM posts WHERE status = "active"',
    totalInvites: 'SELECT COUNT(*) as count FROM invites',
    usedInvites: 'SELECT COUNT(*) as count FROM invites WHERE used_by IS NOT NULL',
    totalLikes: 'SELECT COUNT(*) as count FROM likes'
  };
  
  const results = {};
  let completed = 0;
  const total = Object.keys(queries).length;
  
  for (const [key, sql] of Object.entries(queries)) {
    db.get(sql, (err, row) => {
      results[key] = row?.count || 0;
      completed++;
      if (completed === total) {
        res.json(results);
      }
    });
  }
});

// ========== ПОЛЬЗОВАТЕЛИ ==========
router.get('/users', authMiddleware, adminOnly, (req, res) => {
  db.all(
    `SELECT id, email, name, instruments, city, genres, role, verified, rating, created_at 
     FROM users ORDER BY created_at DESC`,
    (err, users) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(users);
    }
  );
});

router.put('/users/:userId/verify', authMiddleware, adminOnly, (req, res) => {
  const { userId } = req.params;
  
  db.run(
    `UPDATE users SET verified = 1, verified_by = ?, verified_at = ? WHERE id = ?`,
    [req.userId, Date.now(), userId],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Пользователь верифицирован' });
    }
  );
});

router.put('/users/:userId/unverify', authMiddleware, adminOnly, (req, res) => {
  const { userId } = req.params;
  
  db.run(
    `UPDATE users SET verified = 0, verified_by = NULL, verified_at = NULL WHERE id = ?`,
    [userId],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Верификация снята' });
    }
  );
});

router.put('/users/:userId/role', authMiddleware, adminOnly, (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;
  
  if (!['admin', 'member'].includes(role)) {
    return res.status(400).json({ error: 'Некорректная роль' });
  }
  
  db.run(
    `UPDATE users SET role = ? WHERE id = ?`,
    [role, userId],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: `Роль изменена на ${role}` });
    }
  );
});

router.delete('/users/:userId', authMiddleware, adminOnly, (req, res) => {
  const { userId } = req.params;
  
  // Не даём удалить самого себя
  if (userId === req.userId) {
    return res.status(400).json({ error: 'Нельзя удалить самого себя' });
  }
  
  db.run(`DELETE FROM users WHERE id = ?`, [userId], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, message: 'Пользователь удалён' });
  });
});

// ========== ИНВАЙТЫ ==========
router.get('/invites', authMiddleware, adminOnly, (req, res) => {
  db.all(
    `SELECT i.*, 
      u1.name as created_by_name,
      u2.name as used_by_name
     FROM invites i
     LEFT JOIN users u1 ON i.created_by = u1.id
     LEFT JOIN users u2 ON i.used_by = u2.id
     ORDER BY i.created_at DESC`,
    (err, invites) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(invites);
    }
  );
});

router.post('/invites', authMiddleware, adminOnly, (req, res) => {
  const { code } = req.body;
  const inviteCode = code || 'ADMIN_' + Math.random().toString(36).substring(2, 12).toUpperCase();
  
  db.run(
    `INSERT INTO invites (code, created_by, created_at) VALUES (?, ?, ?)`,
    [inviteCode, req.userId, Date.now()],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, code: inviteCode });
    }
  );
});

router.delete('/invites/:code', authMiddleware, adminOnly, (req, res) => {
  const { code } = req.params;
  
  db.run(`DELETE FROM invites WHERE code = ?`, [code], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, message: 'Инвайт удалён' });
  });
});

// ========== ПОСТЫ ==========
router.get('/posts', authMiddleware, adminOnly, (req, res) => {
  db.all(
    `SELECT p.*, u.name as author_name 
     FROM posts p
     JOIN users u ON p.user_id = u.id
     ORDER BY p.created_at DESC`,
    (err, posts) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(posts);
    }
  );
});

router.delete('/posts/:postId', authMiddleware, adminOnly, (req, res) => {
  const { postId } = req.params;
  
  db.run(`UPDATE posts SET status = 'deleted' WHERE id = ?`, [postId], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, message: 'Пост удалён' });
  });
});

module.exports = router;
