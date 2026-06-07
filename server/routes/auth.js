// server/routes/auth.js
const express = require('express');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');
const { generateToken, authMiddleware } = require('../auth');

const router = express.Router();

// Регистрация
router.post('/register', async (req, res) => {
  const { email, password, name, inviteCode, instruments, city, bio, genres } = req.body;

  if (!email || !password || !name || !inviteCode) {
    return res.status(400).json({ error: 'Все поля обязательны' });
  }

  // Проверяем инвайт
  db.get("SELECT * FROM invites WHERE code = ? AND used_by IS NULL", [inviteCode.toUpperCase()], async (err, invite) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!invite) {
      return res.status(400).json({ error: 'Неверный или использованный инвайт-код' });
    }

    // Проверяем email
    db.get("SELECT id FROM users WHERE email = ?", [email], async (err, existing) => {
      if (existing) {
        return res.status(400).json({ error: 'Email уже зарегистрирован' });
      }

      const userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
      const passwordHash = await bcrypt.hash(password, 10);

      db.run(
        `INSERT INTO users (id, email, password_hash, name, instruments, city, bio, genres, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, email, passwordHash, name, instruments || '', city || '', bio || '', genres || '', Date.now()],
        async (err) => {
          if (err) return res.status(500).json({ error: err.message });

          // Помечаем инвайт использованным
          db.run("UPDATE invites SET used_by = ?, used_at = ? WHERE code = ?", [userId, Date.now(), inviteCode]);

          const token = generateToken(userId, email, 'member');
          res.json({
            success: true,
            token,
            user: { id: userId, email, name, role: 'member', verified: false }
          });
        }
      );
    });
  });
});

// Логин
router.post('/login', (req, res) => {
  const { email, password } = req.body;

  db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(401).json({ error: 'Неверный email или пароль' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Неверный email или пароль' });

    const token = generateToken(user.id, user.email, user.role);
    const { password_hash, ...safeUser } = user;
    res.json({ success: true, token, user: safeUser });
  });
});

// Проверка токена
router.get('/me', authMiddleware, (req, res) => {
  db.get("SELECT id, email, name, role, avatar, instruments, city, bio, genres, rating, verified, created_at FROM users WHERE id = ?", [req.userId], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json({ user });
  });
});

module.exports = router;
