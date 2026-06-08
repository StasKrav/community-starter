const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

// Получить комментарии к посту
router.get('/post/:postId', (req, res) => {
  const { postId } = req.params;
  
  console.log('Запрос комментариев для поста:', postId);
  
  db.all(
    `SELECT c.*, u.name as author_name
     FROM comments c
     JOIN users u ON c.user_id = u.id
     WHERE c.post_id = ?
     ORDER BY c.created_at ASC`,
    [postId],
    (err, comments) => {
      if (err) {
        console.error('Ошибка:', err);
        return res.status(500).json({ error: err.message });
      }
      console.log('Найдено комментариев:', comments.length);
      res.json(comments);
    }
  );
});

// Добавить комментарий
router.post('/', authMiddleware, (req, res) => {
  const { post_id, content } = req.body;
  
  if (!post_id || !content || content.trim().length === 0) {
    return res.status(400).json({ error: 'Текст комментария не может быть пустым' });
  }
  
  const commentId = uuidv4();
  
  db.run(
    `INSERT INTO comments (id, post_id, user_id, content, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [commentId, post_id, req.userId, content.trim(), Date.now()],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      
      db.run(`UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?`, [post_id]);
      
      db.get(
        `SELECT c.*, u.name as author_name 
         FROM comments c
         JOIN users u ON c.user_id = u.id
         WHERE c.id = ?`,
        [commentId],
        (err, comment) => {
          if (err) return res.status(500).json({ error: err.message });
          res.json({ success: true, comment });
        }
      );
    }
  );
});

// Удалить комментарий
router.delete('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  
  db.get("SELECT user_id, post_id FROM comments WHERE id = ?", [id], (err, comment) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!comment) return res.status(404).json({ error: 'Комментарий не найден' });
    if (comment.user_id !== req.userId && req.userRole !== 'admin') {
      return res.status(403).json({ error: 'Нет прав для удаления' });
    }
    
    db.run(`DELETE FROM comments WHERE id = ?`, [id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      
      db.run(`UPDATE posts SET comments_count = comments_count - 1 WHERE id = ?`, [comment.post_id]);
      
      res.json({ success: true });
    });
  });
});

module.exports = router;
