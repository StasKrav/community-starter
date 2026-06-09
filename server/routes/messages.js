// server/routes/messages.js
const express = require('express');
const { db } = require('../db');
const { authMiddleware } = require('../auth');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

// Получить список диалогов текущего пользователя
router.get('/dialogs', authMiddleware, (req, res) => {
  const userId = req.userId;
  
  // Сначала получаем всех пользователей, с которыми были переписки
  db.all(
    `SELECT DISTINCT 
       CASE 
         WHEN from_user_id = ? THEN to_user_id
         ELSE from_user_id
       END as other_user_id
     FROM messages
     WHERE from_user_id = ? OR to_user_id = ?`,
    [userId, userId, userId],
    (err, users) => {
      if (err) {
        console.error('Ошибка получения списка собеседников:', err);
        return res.status(500).json({ error: err.message });
      }
      
      if (!users || users.length === 0) {
        return res.json([]);
      }
      
      const otherUserIds = users.map(u => u.other_user_id);
      
      // Теперь для каждого собеседника получаем данные
      const placeholders = otherUserIds.map(() => '?').join(',');
      
      db.all(
        `SELECT 
           u.id as other_user_id,
           u.name as other_user_name,
           u.avatar as other_user_avatar,
           (SELECT content FROM messages 
            WHERE (from_user_id = ? AND to_user_id = u.id)
               OR (from_user_id = u.id AND to_user_id = ?)
            ORDER BY created_at DESC LIMIT 1) as last_message,
           (SELECT created_at FROM messages 
            WHERE (from_user_id = ? AND to_user_id = u.id)
               OR (from_user_id = u.id AND to_user_id = ?)
            ORDER BY created_at DESC LIMIT 1) as last_message_time,
           (SELECT COUNT(*) FROM messages 
            WHERE from_user_id = u.id AND to_user_id = ? AND read = 0) as unread_count
         FROM users u
         WHERE u.id IN (${placeholders})
         ORDER BY last_message_time DESC`,
        [userId, userId, userId, userId, userId, ...otherUserIds],
        (err, dialogs) => {
          if (err) {
            console.error('Ошибка получения диалогов:', err);
            return res.status(500).json({ error: err.message });
          }
          res.json(dialogs || []);
        }
      );
    }
  );
});

// Получить переписку с конкретным пользователем
router.get('/:userId', authMiddleware, (req, res) => {
  const currentUserId = req.userId;
  const otherUserId = req.params.userId;
  
  db.all(
    `SELECT m.*, 
       u_from.name as from_name,
       u_to.name as to_name
     FROM messages m
     JOIN users u_from ON m.from_user_id = u_from.id
     JOIN users u_to ON m.to_user_id = u_to.id
     WHERE (m.from_user_id = ? AND m.to_user_id = ?)
        OR (m.from_user_id = ? AND m.to_user_id = ?)
     ORDER BY m.created_at ASC
     LIMIT 200`,
    [currentUserId, otherUserId, otherUserId, currentUserId],
    (err, messages) => {
      if (err) {
        console.error('Ошибка получения сообщений:', err);
        return res.status(500).json({ error: err.message });
      }
      
      // Помечаем входящие сообщения как прочитанные
      db.run(
        `UPDATE messages SET read = 1 
         WHERE from_user_id = ? AND to_user_id = ? AND read = 0`,
        [otherUserId, currentUserId],
        () => {}
      );
      
      res.json(messages || []);
    }
  );
});

// Отправить сообщение
router.post('/', authMiddleware, (req, res) => {
  const { to_user_id, content } = req.body;
  const from_user_id = req.userId;
  
  if (!to_user_id || !content || content.trim() === '') {
    return res.status(400).json({ error: 'Не указан получатель или текст сообщения' });
  }
  
  if (content.length > 2000) {
    return res.status(400).json({ error: 'Сообщение не должно превышать 2000 символов' });
  }
  
  const messageId = uuidv4();
  
  db.run(
    `INSERT INTO messages (id, from_user_id, to_user_id, content, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [messageId, from_user_id, to_user_id, content.trim(), 0, Date.now()],
    function(err) {
      if (err) {
        console.error('Ошибка отправки сообщения:', err);
        return res.status(500).json({ error: err.message });
      }
      
      db.get(
        `SELECT m.*, u.name as from_name 
         FROM messages m
         JOIN users u ON m.from_user_id = u.id
         WHERE m.id = ?`,
        [messageId],
        (err, message) => {
          if (err) return res.status(500).json({ error: err.message });
          res.json({ success: true, message });
        }
      );
    }
  );
});

// Получить количество непрочитанных сообщений
router.get('/unread/count', authMiddleware, (req, res) => {
  db.get(
    `SELECT COUNT(*) as count FROM messages 
     WHERE to_user_id = ? AND read = 0`,
    [req.userId],
    (err, result) => {
      if (err) {
        console.error('Ошибка подсчёта непрочитанных:', err);
        return res.status(500).json({ error: err.message });
      }
      res.json({ unread: result?.count || 0 });
    }
  );
});

module.exports = router;
