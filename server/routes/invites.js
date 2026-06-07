// server/routes/invites.js
const express = require('express');
const { db } = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

// Получить мои инвайты
router.get('/my', authMiddleware, (req, res) => {
  db.all(
    "SELECT * FROM invites WHERE created_by = ? ORDER BY created_at DESC",
    [req.userId],
    (err, invites) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(invites);
    }
  );
});

// Создать инвайт
router.post('/', authMiddleware, (req, res) => {
  // Проверяем, может ли пользователь создавать инвайты
  db.get("SELECT verified, rating FROM users WHERE id = ?", [req.userId], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    
    // Верифицированные пользователи могут создавать инвайты
    if (!user.verified && user.rating < 5) {
      return res.status(403).json({ error: 'Недостаточно прав для создания инвайтов' });
    }
    
    const code = 'INVITE_' + Math.random().toString(36).substring(2, 10).toUpperCase();
    db.run(
      "INSERT INTO invites (code, created_by, created_at) VALUES (?, ?, ?)",
      [code, req.userId, Date.now()],
      function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, code });
      }
    );
  });
});

// Получить статистику инвайтов пользователя
router.get('/stats', authMiddleware, (req, res) => {
  db.get(
    `SELECT 
       COUNT(*) as total_created,
       SUM(CASE WHEN used_by IS NOT NULL THEN 1 ELSE 0 END) as used_count
     FROM invites WHERE created_by = ?`,
    [req.userId],
    (err, stats) => {
      if (err) return res.status(500).json({ error: err.message });
      const available = (stats?.total_created || 0) - (stats?.used_count || 0);
      res.json({ total_created: stats?.total_created || 0, used_count: stats?.used_count || 0, available });
    }
  );
});

module.exports = router;
