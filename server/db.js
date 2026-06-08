// server/db.js
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcrypt');

const dbPath = path.join(__dirname, '../community.db');
const db = new sqlite3.Database(dbPath);

function initDB() {
  // Таблица пользователей
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    avatar TEXT,
    role TEXT DEFAULT 'member',
    instruments TEXT,
    city TEXT,
    bio TEXT,
    genres TEXT,
    rating INTEGER DEFAULT 0,
    verified BOOLEAN DEFAULT 0,
    verified_by TEXT,
    verified_at INTEGER,
    created_at INTEGER NOT NULL
  )`);

  // Таблица инвайтов
  db.run(`CREATE TABLE IF NOT EXISTS invites (
    code TEXT PRIMARY KEY,
    created_by TEXT NOT NULL,
    used_by TEXT,
    used_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (used_by) REFERENCES users(id)
  )`);

  // Таблица постов (универсальная)
  db.run(`CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT DEFAULT 'text',
    title TEXT,
    content TEXT,
    media_url TEXT,
    media_type TEXT,
    tags TEXT,
    likes INTEGER DEFAULT 0,
    comments_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active',
    created_at INTEGER NOT NULL,
    updated_at INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Таблица лайков
  db.run(`CREATE TABLE IF NOT EXISTS likes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    post_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(user_id, post_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (post_id) REFERENCES posts(id)
  )`);

  // Таблица комментариев
  db.run(`CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (post_id) REFERENCES posts(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Таблица сообщений
  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    from_user_id TEXT NOT NULL,
    to_user_id TEXT NOT NULL,
    content TEXT NOT NULL,
    read BOOLEAN DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (from_user_id) REFERENCES users(id),
    FOREIGN KEY (to_user_id) REFERENCES users(id)
  )`);

  // Создаём мастер-инвайт
  db.get("SELECT * FROM invites WHERE code = 'MASTER2026'", (err, row) => {
    if (!row) {
      db.run("INSERT INTO invites (code, created_by, created_at) VALUES ('MASTER2026', 'system', ?)", [Date.now()]);
      console.log('✅ Мастер-инвайт: MASTER2026');
    }
  });

  // Создаём админа, если нет пользователей
  db.get("SELECT COUNT(*) as count FROM users", async (err, row) => {
    if (row && row.count === 0) {
      const adminId = 'admin_' + Date.now();
      const hash = await bcrypt.hash('admin123', 10);
      db.run(
        "INSERT INTO users (id, email, password_hash, name, role, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [adminId, 'admin@community.com', hash, 'Администратор', 'admin', 1, Date.now()]
      );
      console.log('✅ Админ создан: admin@community.com / admin123');
    }
  });


  db.run(`ALTER TABLE posts ADD COLUMN original_filename TEXT`, (err) => {
    if (err && !err.message.includes('duplicate column name')) {
      console.log('⚠️ Колонка original_filename уже существует или ошибка:', err?.message);
    }
  });
}

module.exports = { db, initDB };
