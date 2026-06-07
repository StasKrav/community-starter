// server/routes/upload.js
const express = require('express');
const { upload, processImage } = require('../upload');
const { authMiddleware } = require('../auth');

const router = express.Router();

// Загрузка файла
router.post('/', authMiddleware, upload.single('file'), processImage, (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Файл не загружен' });
  }
  
  let mediaType = 'other';
  if (req.file.mimetype.startsWith('image/')) mediaType = 'image';
  else if (req.file.mimetype.startsWith('video/')) mediaType = 'video';
  else if (req.file.mimetype === 'audio/mpeg') mediaType = 'audio';
  
  const mediaUrl = `/uploads/${req.file.path.split('/').slice(-2).join('/')}`;
  
  res.json({
    success: true,
    mediaUrl,
    mediaType,
    originalName: req.file.originalname,
    size: req.file.size
  });
});

module.exports = router;
