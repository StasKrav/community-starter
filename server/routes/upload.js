const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { authMiddleware } = require('../auth');

const router = express.Router();
const uploadDir = path.join(__dirname, '../../uploads');

// Функция для исправления кодировки
function fixEncoding(str) {
  if (!str) return '';
  try {
    // Пробуем декодировать из latin1 в utf8
    const latin1Buffer = Buffer.from(str, 'latin1');
    const utf8String = latin1Buffer.toString('utf8');
    return utf8String;
  } catch (e) {
    return str;
  }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let subfolder = 'others';
    if (file.mimetype.startsWith('image/')) subfolder = 'images';
    else if (file.mimetype.startsWith('video/')) subfolder = 'videos';
    else if (file.mimetype === 'audio/mpeg') subfolder = 'audio';
    
    const targetDir = path.join(uploadDir, subfolder);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.random().toString(36).substring(2, 10);
    const ext = path.extname(file.originalname);
    cb(null, uniqueName + ext);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'video/mp4', 'video/webm',
    'audio/mpeg'
  ];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Неподдерживаемый тип файла'), false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter
});

async function processImage(req, res, next) {
  if (!req.file || !req.file.mimetype.startsWith('image/')) {
    return next();
  }
  
  const imagePath = req.file.path;
  const parsedPath = path.parse(imagePath);
  const processedPath = path.join(parsedPath.dir, parsedPath.name + '_compressed.jpg');
  
  try {
    await sharp(imagePath)
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toFile(processedPath);
    
    fs.unlinkSync(imagePath);
    fs.renameSync(processedPath, imagePath);
  } catch (err) {
    console.error('Ошибка сжатия:', err);
  }
  
  next();
}

router.post('/', authMiddleware, upload.single('file'), processImage, (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Файл не загружен' });
  }
  
  let mediaType = 'other';
  if (req.file.mimetype.startsWith('image/')) mediaType = 'image';
  else if (req.file.mimetype.startsWith('video/')) mediaType = 'video';
  else if (req.file.mimetype === 'audio/mpeg') mediaType = 'audio';
  
  const relativePath = req.file.path.split('/').slice(-2).join('/');
  const mediaUrl = `/uploads/${relativePath}`;
  
  // 🔧 Исправляем кодировку имени файла
  let originalName = req.file.originalname;
  try {
    // Пробуем декодировать из latin1 в utf8
    const buffer = Buffer.from(originalName, 'latin1');
    originalName = buffer.toString('utf8');
  } catch (e) {
    console.error('Ошибка декодирования:', e);
  }
  
  // Убираем недопустимые символы
  originalName = originalName.replace(/[^\w\s\.\-а-яА-ЯёЁ]/g, '');
  
  res.json({
    success: true,
    mediaUrl,
    mediaType,
    originalName: originalName,
    size: req.file.size
  });
});

module.exports = router;
