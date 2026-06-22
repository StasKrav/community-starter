let currentUser = null;
let token = null;
let posts = [];
let currentFeedFilter = null;
let searchActiveTab = 'posts';
let currentPostId = null;
let previousScreen = 'feed';
let lastViewedUserId = null;
// Тема оформления
// Тема оформления
let currentTheme = localStorage.getItem('theme') || 'light';

// Применение темы
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  currentTheme = theme;
  
  const themeStatus = document.getElementById('themeStatus');
  if (themeStatus) {
    themeStatus.textContent = theme === 'dark' ? 'Тёмная' : 'Светлая';
  }
}

// Переключение темы
function toggleTheme() {
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  applyTheme(newTheme);
  showNotification(newTheme === 'dark' ? '🌙 Тёмная тема включена' : '☀️ Светлая тема включена', 'info');
}
// Функция для безопасного декодирования строк с кириллицей
function safeDecodeURI(str) {
  if (!str) return '';
  try {
    return decodeURIComponent(str);
  } catch (e) {
    return str;
  }
}

// Функция обрезания строк с поддержкой юникода
function truncateUnicode(str, maxLen = 40, suffix = '...') {
  if (!str) return '';
  const chars = Array.from(str); // Правильно считает эмодзи и кириллицу
  if (chars.length <= maxLen) return str;
  
  const lastDot = str.lastIndexOf('.');
  if (lastDot > 0 && lastDot > maxLen - 10) {
    const ext = str.slice(lastDot);
    const base = str.slice(0, lastDot);
    const baseChars = Array.from(base);
    const truncatedBase = baseChars.slice(0, maxLen - ext.length - suffix.length).join('');
    return truncatedBase + suffix + ext;
  }
  
  return chars.slice(0, maxLen - suffix.length).join('') + suffix;
}


const API = {
  async request(endpoint, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    
    const response = await fetch(`/api${endpoint}`, { ...options, headers });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Ошибка запроса');
    return data;
  },
  
  login(email, password) {
    return this.request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  },
  
  register(email, password, name, inviteCode, instruments, city, bio, genres) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, inviteCode, instruments, city, bio, genres })
    });
  },
  
  getMe() {
    return this.request('/auth/me');
  },
  
  getFeed() {
    return this.request('/posts');
  },
  
  createPost(type, title, content, media_url, media_type, tags, original_filename) {
    return this.request('/posts', {
      method: 'POST',
      body: JSON.stringify({ type, title, content, media_url, media_type, tags, original_filename })
    });
  },
  
  likePost(postId) {
    return this.request(`/posts/${postId}/like`, { method: 'POST' });
  },
  
  uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    return fetch('/api/upload', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` },
      body: formData
    }).then(res => res.json());
  },
  
  getInviteStats() {
    return this.request('/invites/stats');
  },
  
  createInvite() {
    return this.request('/invites', { method: 'POST' });
  },
  
  updateProfile(data) {
    return this.request('/users/me', { method: 'PUT', body: JSON.stringify(data) });
  },
  
  searchUsers(query) {
    return this.request(`/users/search/query?q=${encodeURIComponent(query)}`);
  },
  
  getUserPosts(userId) {
    return this.request(`/posts/user/${userId}`);
  },
  
  getUser(userId) {
    return this.request(`/users/${userId}`);
  },
  
  // Поиск постов с фильтрами
  searchPosts(query, filters = {}) {
    const params = new URLSearchParams({ q: query, ...filters });
    return this.request(`/posts/search?${params.toString()}`);
  },
  
  // Универсальный поиск
  searchAll(query) {
    return this.request(`/posts/search/all?q=${encodeURIComponent(query)}`);
  },
  
  // Поиск пользователей (уже есть, но можно расширить)
  searchUsers(query, filters = {}) {
    const params = new URLSearchParams({ q: query, ...filters });
    return this.request(`/users/search/query?${params.toString()}`);
  },

  // В объект API
  getDialogs() {
    return this.request('/messages/dialogs');
  },
  
  getMessages(userId) {
    return this.request(`/messages/${userId}`);
  },
  
  sendMessage(toUserId, content) {
    return this.request('/messages', {
      method: 'POST',
      body: JSON.stringify({ to_user_id: toUserId, content })
    });
  },
  
  getUnreadCount() {
    return this.request('/messages/unread/count');
  },
};

function formatDate(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;
  if (diff < 3600000) return `${Math.floor(diff / 60000)} мин назад`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} ч назад`;
  return `${date.getDate()} ${date.toLocaleString('ru', { month: 'short' })}`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>]/g, m => m === '&' ? '&amp;' : m === '<' ? '&lt;' : '&gt;');
}

function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = 'notification';
  notification.innerHTML = message;
  document.body.appendChild(notification);
  setTimeout(() => notification.remove(), 3000);
}

function renderApp() {
  const app = document.getElementById('app');
  if (!currentUser) {
    renderAuthScreen(app);
  } else {
    renderMainApp(app);
  }
}

function renderAuthScreen(container) {
  container.innerHTML = `
    <div class="auth-screen">
      <div class="auth-card">
        <div class="auth-logo">
          ${getCommunityLogo()}
          <h1>${COMMUNITY_CONFIG.name}</h1>
          <p>${COMMUNITY_CONFIG.tagline}</p>
        </div>
        <div id="authTabs" class="auth-tabs">
          <button class="auth-tab active" data-tab="login">Вход</button>
          <button class="auth-tab" data-tab="register">Регистрация</button>
        </div>
        <div id="loginForm" class="auth-form active">
          <input type="email" id="loginEmail" placeholder="Email">
          <input type="password" id="loginPassword" placeholder="Пароль">
          <button id="loginBtn" class="btn-primary">Войти</button>
        </div>
        <div id="registerForm" class="auth-form">
          <input type="text" id="regInviteCode" placeholder="Инвайт-код" class="accent-input">
          <input type="email" id="regEmail" placeholder="Email">
          <input type="password" id="regPassword" placeholder="Пароль (мин 6 символов)">
          <input type="text" id="regName" placeholder="Имя и фамилия">
          <input type="text" id="regInstruments" placeholder="Инструменты / навыки">
          <input type="text" id="regCity" placeholder="Город">
          <textarea id="regBio" placeholder="О себе" rows="2"></textarea>
          <input type="text" id="regGenres" placeholder="Жанры (через запятую)">
          <button id="registerBtn" class="btn-primary">Зарегистрироваться</button>
        </div>
        <div id="authError" class="auth-error"></div>
      </div>
    </div>
  `;
  
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
      document.getElementById(`${tab.dataset.tab}Form`).classList.add('active');
    };
  });
  
  document.getElementById('loginBtn').onclick = async () => {
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    try {
      const result = await API.login(email, password);
      token = result.token;
      currentUser = result.user;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(currentUser));
      renderApp();
    } catch (error) {
      document.getElementById('authError').innerText = error.message;
    }
  };
  
  document.getElementById('registerBtn').onclick = async () => {
    const inviteCode = document.getElementById('regInviteCode').value;
    const email = document.getElementById('regEmail').value;
    const password = document.getElementById('regPassword').value;
    const name = document.getElementById('regName').value;
    const instruments = document.getElementById('regInstruments').value;
    const city = document.getElementById('regCity').value;
    const bio = document.getElementById('regBio').value;
    const genres = document.getElementById('regGenres').value;
    
    if (!inviteCode || !email || !password || !name) {
      document.getElementById('authError').innerText = 'Заполните обязательные поля';
      return;
    }
    
    try {
      const result = await API.register(email, password, name, inviteCode, instruments, city, bio, genres);
      token = result.token;
      currentUser = result.user;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(currentUser));
      renderApp();
      showNotification('Добро пожаловать в сообщество!');
    } catch (error) {
      document.getElementById('authError').innerText = error.message;
    }
  };
}

function getCommunityLogo(small = false) {
  const size = small ? 24 : 48;
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="none">
    <circle cx="50" cy="50" r="45" stroke="currentColor" stroke-width="4"/>
    <path d="M50 20 L50 80 M20 50 L80 50" stroke="currentColor" stroke-width="4"/>
  </svg>`;
}

function renderMainApp(container) {
  const menuIconHTML = window.COMMUNITY_CONFIG?.menuIcon || `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="6" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="12" cy="18" r="1.5" fill="currentColor" stroke="none"/>
    </svg>
  `;
  
  container.innerHTML = `
    <div class="app-wrapper">
      <header class="app-header">
        <div class="logo">
          ${getCommunityLogo(true)}
          <span>${COMMUNITY_CONFIG.name}</span>
        </div>
        <button class="messages-btn" id="messagesBtn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
          <span class="messages-badge" id="unreadBadge" style="display: none;">0</span>
        </button>
        <button class="hamburger" id="hamburgerBtn">
          ${menuIconHTML}
        </button>
      </header>
      <div class="main-content">
        <div class="screen active" id="feedScreen">
          <div class="filters-bar">
            ${COMMUNITY_CONFIG.postTypes.map(type => `
              <button class="filter-badge" data-type="${type.value}">
                ${type.icon}
                <span>${type.label}</span>
              </button>
            `).join('')}
            <button class="reset-filter" id="resetFilterBtn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
              всё
            </button>
          </div>
          <div id="feedList" class="feed-list"></div>
        </div>
 
        <div class="screen" id="searchScreen">
          <div class="search-container">
            <div class="search-input-wrapper">
              <input type="text" id="searchInput" placeholder="Поиск по постам и пользователям...">
              <button id="searchBtn"><i class="fa-solid fa-search"></i></button>
            </div>
            
            <!-- Расширенные фильтры -->
            <div class="search-filters">
              <div class="custom-select" id="typeFilterSelect">
                <button class="custom-select-trigger" id="typeFilterTrigger">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="3"/>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                  </svg>
                  <span>Все типы</span>
                  <svg class="dropdown-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                </button>
                <div class="custom-select-dropdown" id="typeFilterDropdown" style="display: none;">
                  <div class="custom-select-option" data-value="all">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <circle cx="12" cy="12" r="3"/>
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                    </svg>
                    <span>Все типы</span>
                  </div>
                  <div class="custom-select-option" data-value="text">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>
                    </svg>
                    <span>Посты</span>
                  </div>
                  <div class="custom-select-option" data-value="photo">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="2" y="2" width="20" height="20" rx="2" ry="2"/>
                      <circle cx="8.5" cy="8.5" r="2.5"/>
                      <path d="M21 15l-5-4-3 3-4-4-5 5"/>
                    </svg>
                    <span>Фото</span>
                  </div>
                  <div class="custom-select-option" data-value="video">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="2" y="4" width="20" height="16" rx="2"/>
                      <path d="M10 8l6 4-6 4V8z"/>
                    </svg>
                    <span>Видео</span>
                  </div>
                  <div class="custom-select-option" data-value="audio">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M9 18V5l12-2v13"/>
                      <circle cx="6" cy="18" r="3"/>
                      <circle cx="18" cy="16" r="3"/>
                    </svg>
                    <span>Аудио</span>
                  </div>
                </div>
              </div>
              <input type="hidden" id="searchTypeFilter" value="all">
            </div>
              
              <div class="custom-select" id="categoryFilterSelect">
                <button class="custom-select-trigger" id="categoryFilterTrigger">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                    <circle cx="9" cy="7" r="4"/>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                  <span>Посты + Люди</span>
                  <svg class="dropdown-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                </button>
                <div class="custom-select-dropdown" id="categoryFilterDropdown" style="display: none;">
                  <div class="custom-select-option" data-value="all">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                      <circle cx="9" cy="7" r="4"/>
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                    </svg>
                    <span>Посты + Люди</span>
                  </div>
                  <div class="custom-select-option" data-value="posts">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="2" y="4" width="20" height="16" rx="2"/>
                      <path d="M8 12h8"/>
                    </svg>
                    <span>Только посты</span>
                  </div>
                  <div class="custom-select-option" data-value="users">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                      <circle cx="9" cy="7" r="4"/>
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                    </svg>
                    <span>Только люди</span>
                  </div>
                </div>
                <input type="hidden" id="searchCategoryFilter" value="all">
              </div>
            </div>
            
            <!-- Вкладки результатов -->
            <div class="search-tabs" id="searchTabs" style="display: none;">
              <div class="search-tab active" data-tab="posts">Посты</div>
              <div class="search-tab" data-tab="users">Пользователи</div>
            </div>
            
            <div id="searchResults" class="search-results"></div>
          </div>
        </div>
        <div class="screen" id="profileScreen"></div>
      </div>
      <nav class="bottom-nav">
        <a href="#" class="nav-item active" data-screen="feed"><i class="fa-regular fa-rectangle-list"></i><span>Лента</span></a>
        <a href="#" class="nav-item" data-screen="search"><i class="fa-regular fa-compass"></i><span>Поиск</span></a>
        <a href="#" class="nav-item" data-screen="profile"><i class="fa-regular fa-user"></i><span>Профиль</span></a>
      </nav>
      <button class="fab" id="fabBtn"><i class="fa-solid fa-plus"></i></button>
     <div class="modal" id="createPostModal">
            <div class="modal-card">
              <div class="modal-header">
                <h3>Новый пост</h3>
                <button class="modal-close-btn" id="modalCloseBtn">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
          <div class="form-group">
            <label>Тип поста</label>
            <div class="type-selector" id="postTypeSelector">
              ${COMMUNITY_CONFIG.postTypes.map(type => `
                <div class="type-select-option" data-type="${type.value}">
                  ${type.icon}
                  <span>${type.label}</span>
                </div>
              `).join('')}
            </div>
            <input type="hidden" id="postType" value="text">
          </div>
          <div class="form-group">
            <label>Заголовок</label>
            <input id="postTitle" placeholder="Заголовок">
          </div>
          <div class="form-group">
            <label>Текст</label>
            <textarea id="postContent" rows="4" placeholder="Что у вас нового?"></textarea>
          </div>

          <div class="form-group" id="mediaUploadGroup" style="display: none;">
            <label>Медиафайл</label>
            <div class="file-upload-wrapper">
              <input type="file" id="postMedia" accept="image/*,video/*,audio/mpeg" style="display: none;">
              <button type="button" class="file-upload-btn" id="fileUploadBtn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                <span>Выбрать файл</span>
              </button>
              <div id="uploadPreview" class="upload-preview"></div>
            </div>
          </div>
          <div class="form-group">
            <label>Теги (через запятую)</label>
            <input id="postTags" placeholder="#сообщество, #творчество">
          </div>
          <div class="modal-buttons">
            <button class="btn-secondary" id="cancelPostBtn">Отмена</button>
            <button class="btn-primary" id="submitPostBtn">Опубликовать</button>
          </div>
        </div>
      </div>
      <div class="side-menu" id="sideMenu">
        <div class="menu-item" data-action="profile">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
          <span>Мой профиль</span>
        </div>
        
        <div class="menu-item" data-action="invites">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="2" y="4" width="20" height="16" rx="2"/>
            <polyline points="22 7 12 13 2 7"/>
          </svg>
          <span>Приглашения</span>
        </div>
        
        <div class="menu-item" data-action="notifications">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          <span>Уведомления</span>
        </div>

        <!-- 🎨 ПЕРЕКЛЮЧАТЕЛЬ ТЕМЫ -->
          <div class="menu-item" id="themeMenuItem">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <circle cx="12" cy="12" r="5"/>
              <line x1="12" y1="1" x2="12" y2="3"/>
              <line x1="12" y1="21" x2="12" y2="23"/>
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
              <line x1="1" y1="12" x2="3" y2="12"/>
              <line x1="21" y1="12" x2="23" y2="12"/>
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
            </svg>
            <span>Тема: <span id="themeStatus">Светлая</span></span>
          </div>
        
        <div style="margin: 16px 0; border-top: 1px solid var(--border-light);"></div>
        
        <div class="menu-item" data-action="logout">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
          <span>Выйти</span>
        </div>
      </div>
      <div class="menu-overlay" id="menuOverlay"></div>
    </div>

    <!-- Модалка редактирования поста -->
    <div class="modal" id="editPostModal">
      <div class="modal-card">
        <div class="modal-header">
          <h3>Редактировать пост</h3>
          <button class="modal-close-btn" id="closeEditModalBtn">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div class="form-group">
          <label>Заголовок</label>
          <input id="editPostTitle" placeholder="Заголовок">
        </div>
        <div class="form-group">
          <label>Текст</label>
          <textarea id="editPostContent" rows="4" placeholder="Содержание..."></textarea>
        </div>
        <div class="form-group">
          <label>Теги (через запятую)</label>
          <input id="editPostTags" placeholder="#теги, #через, #запятую">
        </div>
        <div class="modal-buttons">
          <button class="btn-secondary" id="cancelEditBtn">Отмена</button>
          <button class="btn-primary" id="saveEditBtn">Сохранить</button>
        </div>
      </div>
    </div>

    <!-- Модалка комментариев -->
    <div class="modal" id="commentsModal">
      <div class="modal-card modal-comments">
        <div class="modal-header">
          <h3>Комментарии <span id="commentsCount">0</span></h3>
          <button class="modal-close-btn" id="closeCommentsModalBtn">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div id="commentsList" class="comments-list"></div>
        <div class="add-comment">
          <textarea id="newCommentText" rows="2" placeholder="Написать комментарий..."></textarea>
          <button id="addCommentBtn" class="btn-primary">Отправить</button>
        </div>
      </div>
    </div>
  `;
  
  loadFeed();
  attachEvents();
  renderProfileScreen();
}

function showEditPostModal(post) {
  document.getElementById('editPostTitle').value = post.title || '';
  document.getElementById('editPostContent').value = post.content || '';
  document.getElementById('editPostTags').value = (post.tags || '').replace(/,/g, ', ');
  
  const modal = document.getElementById('editPostModal');
  modal.style.display = 'flex';
  modal.dataset.postId = post.id;
}


async function loadFeed() {
  try {
    const feed = await API.getFeed();
    posts = feed;
    renderFeed();
  } catch (error) {
    showNotification('Ошибка загрузки ленты');
  }
}

function renderFeed() {
  const container = document.getElementById('feedList');
  if (!container) return;
  
  let filtered = posts;
  if (currentFeedFilter) {
    filtered = filtered.filter(p => p.type === currentFeedFilter);
  }
  
  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty-feed">Пока нет постов. Создайте первый!</div>';
    return;
  }
  
  container.innerHTML = filtered.map(post => `
    <div class="post-card" data-post-id="${post.id}">
      <div class="post-header">
        <div class="post-author" data-user-id="${post.user_id}">
          <div class="author-avatar">${(post.author_name || 'U')[0]}</div>
          <span class="author-name">${escapeHtml(post.author_name)}</span>
        </div>
        <span class="post-date">${formatDate(post.created_at)}</span>
      </div>
      ${post.title ? `<h3 class="post-title">${escapeHtml(post.title)}</h3>` : ''}
      ${post.content ? `<p class="post-content">${escapeHtml(post.content)}</p>` : ''}
      ${renderMedia(post)}
      ${post.tags ? `<div class="post-tags">${post.tags.split(',').map(t => `<span class="tag">${escapeHtml(t.trim())}</span>`).join('')}</div>` : ''}

      
        <button class="like-btn ${post.is_liked ? 'liked' : ''}" data-post-id="${post.id}">
          <i class="fa-${post.is_liked ? 'solid' : 'regular'} fa-heart"></i> ${post.likes || 0}
        </button>
        <button class="comment-btn" data-post-id="${post.id}">
          <i class="fa-regular fa-comment"></i> ${post.comments_count || 0}
        </button>
      </div>
    </div>
  `).join('');
  
  document.querySelectorAll('.post-author').forEach(el => {
    el.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const userId = el.dataset.userId;
      if (userId) {
        console.log('👤 Клик по автору, userId:', userId);
        viewProfile(userId);
      }
    };
  });
  
  document.querySelectorAll('.like-btn').forEach(btn => {
    btn.onclick = async () => {
      const postId = btn.dataset.postId;
      try {
        const result = await API.likePost(postId);
        btn.classList.toggle('liked', result.liked);
        const icon = btn.querySelector('i');
        icon.className = `fa-${result.liked ? 'solid' : 'regular'} fa-heart`;
        const count = parseInt(btn.innerText.match(/\d+/) || [0])[0];
        btn.innerHTML = `<i class="fa-${result.liked ? 'solid' : 'regular'} fa-heart"></i> ${result.liked ? count + 1 : count - 1}`;
      } catch (error) {
        showNotification('Ошибка');
      }
    };
  });

  // Привязываем обработчики комментариев ПОСЛЕ рендера
  document.querySelectorAll('.comment-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const postId = btn.dataset.postId;
      showCommentsModal(postId);
    };
  });

   // Обновляем состояние кнопок после рендера
  const resetBtn = document.getElementById('resetFilterBtn');
  if (resetBtn) {
    if (!currentFeedFilter) {
      resetBtn.classList.add('active');
    } else {
      resetBtn.classList.remove('active');
    }
  }
  
  // Также подсвечиваем активный фильм
  document.querySelectorAll('.filter-badge').forEach(btn => {
    if (currentFeedFilter === btn.dataset.type) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });


  initAudioPlayers();
}

async function updateUnreadCount() {
  try {
    const result = await API.getUnreadCount();
    const badge = document.getElementById('unreadBadge');
    if (badge) {
      if (result.unread > 0) {
        badge.textContent = result.unread > 99 ? '99+' : result.unread;
        badge.style.display = 'inline-block';
      } else {
        badge.style.display = 'none';
      }
    }
  } catch (error) {
    console.error('Ошибка загрузки непрочитанных:', error);
  }
}

// Запускать каждые 30 секунд
setInterval(() => {
  if (currentUser) updateUnreadCount();
}, 30000);

function initAudioPlayers() {
  document.querySelectorAll('.audio-player').forEach(player => {
    if (player.dataset.initialized === 'true') return;
    player.dataset.initialized = 'true';
    
    const audio = player.querySelector('.audio-element');
    const playBtn = player.querySelector('.audio-play-btn');
    const timeDisplay = player.querySelector('.audio-time');
    const progressBar = player.querySelector('.audio-progress-bar');
    const progressContainer = player.querySelector('.audio-progress-container');
    
    if (!audio) return;
    
    let isPlaying = false;
    
    function formatTime(seconds) {
      if (isNaN(seconds) || seconds === Infinity) return '0:00';
      const mins = Math.floor(seconds / 60);
      const secs = Math.floor(seconds % 60);
      return `${mins}:${secs.toString().padStart(2, '0')}`;
    }
    
    function updateTimeDisplay() {
      const current = formatTime(audio.currentTime);
      const duration = formatTime(audio.duration);
      timeDisplay.textContent = `${current} / ${duration}`;
      
      if (audio.duration && !isNaN(audio.duration) && audio.duration > 0) {
        const percent = (audio.currentTime / audio.duration) * 100;
        progressBar.style.width = `${percent}%`;
      }
    }
    
    audio.addEventListener('loadedmetadata', () => {
      updateTimeDisplay();
    });
    
    audio.addEventListener('timeupdate', () => {
      updateTimeDisplay();
    });
    
    audio.addEventListener('ended', () => {
      isPlaying = false;
      playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
      progressBar.style.width = '0%';
      updateTimeDisplay();
    });
    
    playBtn.onclick = (e) => {
      e.stopPropagation();
      
      if (audio.paused) {
        // Останавливаем все другие аудио
        document.querySelectorAll('.audio-element').forEach(otherAudio => {
          if (otherAudio !== audio && !otherAudio.paused) {
            otherAudio.pause();
            const otherPlayer = otherAudio.closest('.audio-player');
            if (otherPlayer) {
              const otherBtn = otherPlayer.querySelector('.audio-play-btn');
              if (otherBtn) otherBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
            }
          }
        });
        
        audio.play().catch(e => console.log('Play error:', e));
        playBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
        isPlaying = true;
      } else {
        audio.pause();
        playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
        isPlaying = false;
      }
    };
    
    if (progressContainer) {
      progressContainer.onclick = (e) => {
        e.stopPropagation();
        if (!audio.duration || isNaN(audio.duration)) return;
        
        const rect = progressContainer.getBoundingClientRect();
        const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        audio.currentTime = percent * audio.duration;
      };
    }
    
    audio.preload = 'metadata';
    
    if (audio.readyState >= 1) {
      updateTimeDisplay();
    } else {
      audio.addEventListener('canplay', () => {
        updateTimeDisplay();
      });
    }
  });
}

function renderMedia(post) {
  if (!post.media_url) return '';
  
  if (post.media_type === 'image') {
    return `<div class="media-container"><img src="${post.media_url}" alt="Изображение" loading="lazy"></div>`;
  }
  if (post.media_type === 'video') {
    return `<div class="media-container"><video src="${post.media_url}" controls preload="metadata"></video></div>`;
  }
  if (post.media_type === 'audio') {
    // Получаем имя файла
    let filename = post.original_filename;
    
    if (!filename && post.media_url) {
      // Извлекаем из URL и декодируем
      try {
        let urlPart = post.media_url.split('/').pop() || 'audio.mp3';
        filename = decodeURIComponent(urlPart);
        // Убираем временную метку (формат: 1234567890-abc123-имя.mp3)
        const match = filename.match(/^\d+-[a-z0-9]+-(.+)$/);
        if (match) {
          filename = match[1];
        }
      } catch (e) {
        filename = 'audio.mp3';
      }
    }
    
    if (!filename) filename = 'audio.mp3';
    
    // Функция обрезания с поддержкой юникода
    function truncateName(name, maxLen = 40) {
      if (!name) return '';
      const chars = [...name];
      if (chars.length <= maxLen) return name;
      
      const lastDot = name.lastIndexOf('.');
      if (lastDot > 0 && lastDot > maxLen - 10) {
        const ext = name.slice(lastDot);
        const base = name.slice(0, lastDot);
        const baseChars = [...base];
        const truncatedBase = baseChars.slice(0, maxLen - ext.length - 3).join('');
        return truncatedBase + '...' + ext;
      }
      
      return chars.slice(0, maxLen - 3).join('') + '...';
    }
    
    const shortFilename = truncateName(filename, 40);
    
    return `
      <div class="audio-player" data-audio-url="${post.media_url}">
        <div class="audio-main">
          <button class="audio-play-btn">
            <i class="fa-solid fa-play"></i>
          </button>
          <div class="audio-controls">
            <div class="audio-progress-container">
              <div class="audio-progress-bar"></div>
            </div>
            <span class="audio-time">0:00 / --:--</span>
          </div>
        </div>
        <div class="audio-filename" title="${escapeHtml(filename)}">
          ${escapeHtml(shortFilename)}
        </div>
        <audio class="audio-element" preload="metadata">
          <source src="${post.media_url}" type="audio/mpeg">
        </audio>
      </div>
    `;
  }
  return '';
}


let currentChatUserId = null;
let messagesPolling = null;

async function showChatModal(userId, userName) {
  currentChatUserId = userId;
  
  // Останавливаем предыдущий polling
  if (messagesPolling) clearInterval(messagesPolling);
  
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = 'chatModal';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal-card chat-modal-card">
      <div class="modal-header">
        <h3>Чат с ${escapeHtml(userName)}</h3>
        <button class="modal-close-btn" id="closeChatBtn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div id="chatMessages" class="chat-messages"></div>
      <div class="chat-input-area">
        <textarea id="chatMessageInput" rows="2" placeholder="Введите сообщение..."></textarea>
        <button id="sendMessageBtn" class="btn-primary">Отправить</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Загружаем сообщения
  await loadMessages();
  
  // Скроллим вниз
  const messagesContainer = document.getElementById('chatMessages');
  if (messagesContainer) {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }
  
  // Polling для новых сообщений (каждые 3 секунды)
  messagesPolling = setInterval(() => {
    if (currentChatUserId) loadMessages(false);
  }, 3000);
  
  // Отправка сообщения
  document.getElementById('sendMessageBtn').onclick = sendMessage;
  document.getElementById('closeChatBtn').onclick = () => {
    if (messagesPolling) clearInterval(messagesPolling);
    modal.remove();
    currentChatUserId = null;
  };

  
  // Enter + Ctrl для отправки
  const textarea = document.getElementById('chatMessageInput');
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      sendMessage();
    }
  });

}

async function showDialogsModal() {
  try {
    const dialogs = await API.getDialogs();
    
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'dialogsModal';
    modal.style.display = 'flex';
    modal.innerHTML = `
      <div class="modal-card" style="max-width: 450px; width: 90%;">
        <div class="modal-header">
          <h3>Сообщения</h3>
          <button class="modal-close-btn" id="closeDialogsBtn">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        
        <button class="new-chat-btn" id="newChatBtn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          Новое сообщение
        </button>
        
        <div id="newChatPanel" style="display: none;">
          <input type="text" id="searchUserInput" class="search-user-input" placeholder="Поиск по имени...">
          <div id="searchUserResults" class="search-user-results"></div>
        </div>
        
        <div class="dialogs-list" id="dialogsList">
          ${dialogs.length === 0 ? '<div style="padding: 20px; text-align: center; color: var(--text-secondary);">У вас пока нет диалогов</div>' : ''}
          ${dialogs.map(dialog => `
            <div class="dialog-item" data-user-id="${dialog.other_user_id}" data-user-name="${escapeHtml(dialog.other_user_name)}">
              <div class="dialog-avatar">${(dialog.other_user_name || 'U')[0]}</div>
              <div class="dialog-info">
                <div class="dialog-name">
                  ${escapeHtml(dialog.other_user_name)}
                  ${dialog.unread_count > 0 ? `<span class="dialog-unread">${dialog.unread_count}</span>` : ''}
                </div>
                <div class="dialog-last-message">${escapeHtml(dialog.last_message?.substring(0, 50) || 'Нет сообщений')}</div>
              </div>
              <div class="dialog-time">${dialog.last_message_time ? formatDate(dialog.last_message_time) : ''}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Закрытие модалки
    document.getElementById('closeDialogsBtn').onclick = () => modal.remove();
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
    
    // Клик по диалогу
    document.querySelectorAll('.dialog-item').forEach(item => {
      item.onclick = () => {
        const userId = item.dataset.userId;
        const userName = item.dataset.userName;
        modal.remove();
        showChatModal(userId, userName);
      };
    });
    
    // Новая переписка
    const newChatBtn = document.getElementById('newChatBtn');
    const newChatPanel = document.getElementById('newChatPanel');
    const searchInput = document.getElementById('searchUserInput');
    
    newChatBtn.onclick = () => {
      const isVisible = newChatPanel.style.display === 'block';
      newChatPanel.style.display = isVisible ? 'none' : 'block';
      if (!isVisible && searchInput) {
        searchInput.focus();
      }
    };
    
    // Поиск пользователей для нового чата
    if (searchInput) {
      searchInput.oninput = async (e) => {
        const query = e.target.value.trim();
        const resultsDiv = document.getElementById('searchUserResults');
        
        if (query.length < 2) {
          resultsDiv.innerHTML = '';
          return;
        }
        
        try {
          const users = await API.searchUsers(query);
          const filtered = users.filter(u => u.id !== currentUser.id);
          
          if (filtered.length === 0) {
            resultsDiv.innerHTML = '<div style="padding: 12px; text-align: center; color: var(--text-secondary);">Пользователи не найдены</div>';
            return;
          }
          
          resultsDiv.innerHTML = filtered.map(user => `
            <div class="search-user-item" data-user-id="${user.id}" data-user-name="${escapeHtml(user.name)}">
              <strong>${escapeHtml(user.name)}</strong>
              ${user.instruments ? `<span style="font-size: 12px; color: var(--text-secondary);"> · ${escapeHtml(user.instruments)}</span>` : ''}
              ${user.city ? `<span style="font-size: 12px; color: var(--text-secondary);"> · ${escapeHtml(user.city)}</span>` : ''}
            </div>
          `).join('');
          
          document.querySelectorAll('.search-user-item').forEach(item => {
            item.onclick = () => {
              const userId = item.dataset.userId;
              const userName = item.dataset.userName;
              modal.remove();
              showChatModal(userId, userName);
            };
          });
        } catch (error) {
          console.error('Ошибка поиска:', error);
        }
      };
    }
    
  } catch (error) {
    console.error('Ошибка загрузки диалогов:', error);
    showNotification('Ошибка загрузки диалогов', 'error');
  }
}

async function loadMessages(showLoading = true) {
  if (!currentChatUserId) return;
  
  const container = document.getElementById('chatMessages');
  if (!container) return;
  
  if (showLoading) {
    container.innerHTML = '<div class="chat-loading">Загрузка...</div>';
  }
  
  try {
    const messages = await API.getMessages(currentChatUserId);
    
    container.innerHTML = messages.map(msg => `
      <div class="chat-message ${msg.from_user_id === currentUser.id ? 'outgoing' : 'incoming'}">
        <div class="chat-message-content">${escapeHtml(msg.content)}</div>
        <div class="chat-message-time">${formatDate(msg.created_at)}</div>
      </div>
    `).join('');
    
    // Скролл вниз
    container.scrollTop = container.scrollHeight;
  } catch (error) {
    if (showLoading) {
      container.innerHTML = '<div class="chat-error">Ошибка загрузки сообщений</div>';
    }
  }
}

async function sendMessage() {
  const input = document.getElementById('chatMessageInput');
  const content = input.value.trim();
  
  if (!content) return;
  if (!currentChatUserId) return;
  
  input.value = '';
  input.disabled = true;
  
  try {
    await API.sendMessage(currentChatUserId, content);
    await loadMessages(false);
    updateUnreadCount();
  } catch (error) {
    alert(error.message);
    input.value = content;
  } finally {
    input.disabled = false;
    input.focus();
  }
}



let profileActiveTab = 'info';

async function renderProfileScreen() {
  const container = document.getElementById('profileScreen');
  if (!container || !currentUser) return;
  
  container.innerHTML = `
    <div class="profile-header-card">
      <div class="profile-avatar">${currentUser.name.charAt(0)}</div>
      <div class="profile-name">${escapeHtml(currentUser.name)}</div>
      <div class="profile-bio">${escapeHtml(currentUser.instruments || '')} ${currentUser.city ? `· ${escapeHtml(currentUser.city)}` : ''}</div>
      ${currentUser.genres ? `<div class="profile-genres">${currentUser.genres.split(',').map(g => `<span class="genre-badge">${escapeHtml(g.trim())}</span>`).join('')}</div>` : ''}
      ${currentUser.bio ? `<div class="profile-about">${escapeHtml(currentUser.bio)}</div>` : ''}
      <button class="profile-edit-btn" id="editProfileBtn"><i class="fa-regular fa-pen-to-square"></i> Редактировать</button>
    </div>
    <div class="profile-tabs">
      <button class="profile-tab ${profileActiveTab === 'info' ? 'active' : ''}" data-tab="info">О себе</button>
      <button class="profile-tab ${profileActiveTab === 'posts' ? 'active' : ''}" data-tab="posts">Мои посты</button>
      <button class="profile-tab ${profileActiveTab === 'invites' ? 'active' : ''}" data-tab="invites">Приглашения</button>
    </div>
    <div id="profileTabContent"></div>
  `;
  
  document.querySelectorAll('.profile-tab').forEach(tab => {
    tab.onclick = () => {
      profileActiveTab = tab.dataset.tab;
      renderProfileScreen();
    };
  });
  
  document.getElementById('editProfileBtn').onclick = showEditProfileModal;
  await renderProfileTabContent();

  previousScreen = 'feed';
  lastViewedUserId = null;
}

async function renderProfileTabContent() {
  const content = document.getElementById('profileTabContent');
  if (!content) return;
  
  if (profileActiveTab === 'info') {
    content.innerHTML = `
      <div class="profile-info-card">
        <div class="info-row"><span class="info-label">Email:</span><span>${escapeHtml(currentUser.email)}</span></div>
        <div class="info-row"><span class="info-label">Инструменты:</span><span>${escapeHtml(currentUser.instruments || '—')}</span></div>
        <div class="info-row"><span class="info-label">Город:</span><span>${escapeHtml(currentUser.city || '—')}</span></div>
        <div class="info-row"><span class="info-label">Жанры:</span><span>${escapeHtml(currentUser.genres || '—')}</span></div>
        <div class="info-row"><span class="info-label">Статус:</span><span>${currentUser.verified ? '✅ Верифицирован' : '⏳ На проверке'}</span></div>
      </div>
    `;
  } else if (profileActiveTab === 'posts') {
    try {
      const userPosts = await API.getUserPosts(currentUser.id);
      if (userPosts.length === 0) {
        content.innerHTML = '<div class="empty-state">У вас пока нет постов</div>';
        return;
      }
      
      content.innerHTML = userPosts.map(post => `
        <div class="my-post-card" data-post-id="${post.id}">
          <div class="my-post-header">
            <span class="badge-type">${getPostTypeLabel(post.type)}</span>
            <div class="my-post-actions">
              <button class="edit-my-post" data-post-id="${post.id}">
                <i class="fa-regular fa-pen-to-square"></i> Редактировать
              </button>
              <button class="delete-my-post" data-post-id="${post.id}">
                <i class="fa-regular fa-trash-can"></i> Удалить
              </button>
            </div>
          </div>
          ${post.title ? `<div class="my-post-title">${escapeHtml(post.title)}</div>` : ''}
          <div class="my-post-meta">${formatDate(post.created_at)}</div>
          ${post.content ? `<div class="my-post-desc">${escapeHtml(post.content.substring(0, 150))}${post.content.length > 150 ? '...' : ''}</div>` : ''}
          ${post.media_url ? `<div class="my-post-media">${renderMedia(post)}</div>` : ''}
          <div class="my-post-stats">
            <span><i class="fa-regular fa-heart"></i> ${post.likes || 0}</span>
            <span><i class="fa-regular fa-comment"></i> ${post.comments_count || 0}</span>
          </div>
        </div>
      `).join('');
      
      // Обработчики для кнопок в профиле
      document.querySelectorAll('.edit-my-post').forEach(btn => {
        btn.onclick = () => {
          const postId = btn.dataset.postId;
          const post = userPosts.find(p => p.id === postId);
          showEditPostModal(post);
        };
      });
      
      document.querySelectorAll('.delete-my-post').forEach(btn => {
        btn.onclick = async () => {
          const postId = btn.dataset.postId;
          if (confirm('Удалить пост? Это действие нельзя отменить.')) {
            await API.request(`/posts/${postId}`, { method: 'DELETE' });
            await loadFeed();
            renderProfileScreen(); // Обновляем профиль
            showNotification('Пост удалён', 'success');
          }
        };
      });
      
    } catch (error) {
      content.innerHTML = '<div class="empty-state">Ошибка загрузки</div>';
    }
  
  } else if (profileActiveTab === 'invites') {
    try {
      const stats = await API.getInviteStats();
      content.innerHTML = `
        <div class="invites-stats">
          <div class="invites-count">Доступно инвайтов: <strong>${stats.available}</strong></div>
          <div class="invites-details">Создано: ${stats.total_created}, Использовано: ${stats.used_count}</div>
          <button id="createInviteBtn" class="invite-generate-btn"><i class="fa-regular fa-plus"></i> Создать инвайт</button>
          <div id="inviteResult" class="invite-result"></div>
        </div>
      `;
      document.getElementById('createInviteBtn').onclick = async () => {
        try {
          const result = await API.createInvite();
          const resultDiv = document.getElementById('inviteResult');
          resultDiv.innerHTML = `<div class="invite-code-block"><code>${result.code}</code><button class="copy-btn">Копировать</button></div>`;
          resultDiv.querySelector('.copy-btn').onclick = () => {
            navigator.clipboard.writeText(result.code);
            showNotification('Код скопирован!');
          };
          setTimeout(() => { resultDiv.innerHTML = ''; }, 10000);
        } catch (error) {
          showNotification(error.message);
        }
      };
    } catch (error) {
      content.innerHTML = '<div class="empty-state">Ошибка загрузки</div>';
    }
  }
}

function showEditProfileModal() {
  const modalHtml = `
    <div class="modal" id="editProfileModal" style="display: flex;">
      <div class="modal-card">
        <h3>Редактировать профиль</h3>
        <div class="form-group"><label>Имя</label><input id="editName" value="${escapeHtml(currentUser.name)}"></div>
        <div class="form-group"><label>Инструменты</label><input id="editInstruments" value="${escapeHtml(currentUser.instruments || '')}"></div>
        <div class="form-group"><label>Город</label><input id="editCity" value="${escapeHtml(currentUser.city || '')}"></div>
        <div class="form-group"><label>Жанры</label><input id="editGenres" value="${escapeHtml(currentUser.genres || '')}"></div>
        <div class="form-group"><label>О себе</label><textarea id="editBio" rows="3">${escapeHtml(currentUser.bio || '')}</textarea></div>
        <div class="modal-buttons">
          <button class="btn-secondary" id="cancelEditBtn">Отмена</button>
          <button class="btn-primary" id="saveEditBtn">Сохранить</button>
        </div>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  
  document.getElementById('cancelEditBtn').onclick = () => document.getElementById('editProfileModal').remove();
  document.getElementById('saveEditBtn').onclick = async () => {
    const updates = {
      name: document.getElementById('editName').value,
      instruments: document.getElementById('editInstruments').value,
      city: document.getElementById('editCity').value,
      genres: document.getElementById('editGenres').value,
      bio: document.getElementById('editBio').value
    };
    try {
      await API.updateProfile(updates);
      currentUser = { ...currentUser, ...updates };
      localStorage.setItem('user', JSON.stringify(currentUser));
      document.getElementById('editProfileModal').remove();
      renderProfileScreen();
      showNotification('Профиль обновлён');
    } catch (error) {
      showNotification(error.message);
    }
  };
}


async function performSearch() {
  const query = document.getElementById('searchInput')?.value;
  const typeFilter = document.getElementById('searchTypeFilter')?.value;
  const categoryFilter = document.getElementById('searchCategoryFilter')?.value;
  
  if (!query) {
    document.getElementById('searchResults').innerHTML = '<div class="empty-state">Введите поисковый запрос</div>';
    return;
  }
  
  const resultsDiv = document.getElementById('searchResults');
  
  resultsDiv.innerHTML = '<div class="search-loading">🔍 Поиск...</div>';
  
  try {
    let posts = [];
    let users = [];
    
    if (categoryFilter === 'users') {
      users = await API.searchUsers(query);
    } else if (categoryFilter === 'posts') {
      posts = await API.searchPosts(query, { type: typeFilter !== 'all' ? typeFilter : null });
    } else {
      const result = await API.searchAll(query);
      posts = result.posts;
      users = result.users;
    }
    
    // 🔥 Передаём categoryFilter в renderSearchResults
    renderSearchResults(posts, users, categoryFilter);
    
  } catch (error) {
    resultsDiv.innerHTML = '<div class="error-state">❌ Ошибка поиска</div>';
    console.error(error);
  }
}

function renderSearchResults(posts, users, categoryFilter) {
  const resultsDiv = document.getElementById('searchResults');
  
  if (posts.length === 0 && users.length === 0) {
    resultsDiv.innerHTML = '<div class="empty-state">Ничего не найдено</div>';
    return;
  }
  
  // Для "Посты + Люди" показываем всё вместе
  if (categoryFilter === 'all' || categoryFilter === undefined) {
    let html = '';
    
    if (users.length > 0) {
      html += `<div class="search-section">
        <h3>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
        </h3>`;
      html += users.map(user => `
        <div class="search-result-card" data-user-id="${user.id}">
          <div class="search-result-avatar">${(user.name || 'U')[0]}</div>
          <div class="search-result-info">
            <div class="search-result-title">${escapeHtml(user.name)}</div>
            <div class="search-result-meta">
              ${user.instruments ? `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M9 18V5l12-2v13"/>
                  <circle cx="6" cy="18" r="3"/>
                  <circle cx="18" cy="16" r="3"/>
                </svg>
                ${escapeHtml(user.instruments)}
              ` : ''}
              ${user.city ? `· 
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
                ${escapeHtml(user.city)}
              ` : ''}
              ${user.genres ? `· 
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M9 18V5l12-2v13"/>
                  <circle cx="6" cy="18" r="3"/>
                  <circle cx="18" cy="16" r="3"/>
                </svg>
                ${escapeHtml(user.genres)}
              ` : ''}
            </div>
          </div>
        </div>
      `).join('');
      html += `</div>`;
    }
    
    if (posts.length > 0) {
      html += `<div class="search-section">
        <h3>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="2" y="4" width="20" height="16" rx="2"/>
            <path d="M8 12h8"/>
          </svg>
        </h3>`;
      html += posts.map(post => `
        <div class="search-result-card" data-post-id="${post.id}">
          <div class="search-result-type">${getPostTypeIcon(post.type)} ${getPostTypeLabel(post.type)}</div>
          <div class="search-result-title">${escapeHtml(post.title || 'Без заголовка')}</div>
          <div class="search-result-meta">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            ${escapeHtml(post.author_name)}
            ·
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="12 6 12 12 16 14"/>
            </svg>
            ${formatDate(post.created_at)}
            ${post.author_city ? `· 
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
              ${escapeHtml(post.author_city)}
            ` : ''}
          </div>
          <div class="search-result-preview">${escapeHtml((post.content || '').substring(0, 120))}${(post.content || '').length > 120 ? '...' : ''}</div>
          ${post.tags ? `<div class="search-result-tags">${post.tags.split(',').slice(0, 3).map(t => `<span class="tag">${escapeHtml(t.trim())}</span>`).join('')}</div>` : ''}
        </div>
      `).join('');
      html += `</div>`;
    }
    
    resultsDiv.innerHTML = html;
    
    // Обработчики кликов
    document.querySelectorAll('[data-user-id]').forEach(card => {
      card.onclick = () => viewProfile(card.dataset.userId);
    });
    
    document.querySelectorAll('[data-post-id]').forEach(card => {
      card.onclick = () => {
        const postId = card.dataset.postId;
        setActiveScreen('feed');
        setTimeout(() => {
          const postElement = document.querySelector(`.post-card[data-post-id="${postId}"]`);
          if (postElement) {
            postElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
            postElement.style.animation = 'highlight 1s ease';
            setTimeout(() => postElement.style.animation = '', 1000);
          }
        }, 100);
      };
    });
    
    return;
  }
  
  // Для "Только посты"
  if (categoryFilter === 'posts') {
    if (posts.length === 0) {
      resultsDiv.innerHTML = '<div class="empty-state">📭 Постов не найдено</div>';
      return;
    }
    
    resultsDiv.innerHTML = posts.map(post => `
      <div class="search-result-card" data-post-id="${post.id}">
        <div class="search-result-type">${getPostTypeIcon(post.type)} ${getPostTypeLabel(post.type)}</div>
        <div class="search-result-title">${escapeHtml(post.title || 'Без заголовка')}</div>
        <div class="search-result-meta">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
          ${escapeHtml(post.author_name)}
          ·
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <circle cx="12" cy="12" r="10"/>
            <polyline points="12 6 12 12 16 14"/>
          </svg>
          ${formatDate(post.created_at)}
          ${post.author_city ? `· 
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            ${escapeHtml(post.author_city)}
          ` : ''}
        </div>
        <div class="search-result-preview">${escapeHtml((post.content || '').substring(0, 120))}...</div>
      </div>
    `).join('');
    
    document.querySelectorAll('.clickable-name').forEach(el => {
      el.onclick = (e) => {
        e.stopPropagation();
        viewProfile(el.dataset.userId);
      };
    });
    
    document.querySelectorAll('[data-post-id]').forEach(card => {
      card.onclick = () => {
        const postId = card.dataset.postId;
        setActiveScreen('feed');
        setTimeout(() => {
          document.querySelector(`.post-card[data-post-id="${postId}"]`)?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      };
    });
    return;
  }
  
  // Для "Только люди"
  if (categoryFilter === 'users') {
    if (users.length === 0) {
      resultsDiv.innerHTML = `<div class="empty-state">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
          <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
          <circle cx="17" cy="6" r="3"/>
        </svg>
        <p>Пользователей не найдено</p>
      </div>`;
      return;
    }
    
    resultsDiv.innerHTML = users.map(user => `
      <div class="search-result-card" data-user-id="${user.id}">
        <div class="search-result-avatar">${(user.name || 'U')[0]}</div>
        <div class="search-result-info">
          <div class="search-result-title">${escapeHtml(user.name)}</div>
          <div class="search-result-meta">
            ${user.instruments ? `
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M9 18V5l12-2v13"/>
                <circle cx="6" cy="18" r="3"/>
                <circle cx="18" cy="16" r="3"/>
              </svg>
              ${escapeHtml(user.instruments)}
            ` : ''}
            ${user.city ? `· 
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
              ${escapeHtml(user.city)}
            ` : ''}
            ${user.genres ? `· 
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M9 18V5l12-2v13"/>
                <circle cx="6" cy="18" r="3"/>
                <circle cx="18" cy="16" r="3"/>
              </svg>
              ${escapeHtml(user.genres)}
            ` : ''}
          </div>
        </div>
      </div>
    `).join('');
    
    document.querySelectorAll('[data-user-id]').forEach(card => {
      card.onclick = () => viewProfile(card.dataset.userId);
    });
    return;
  }
}

function renderSearchResultsCombined(posts, users) {
  const resultsDiv = document.getElementById('searchResults');
  
  if (posts.length === 0 && users.length === 0) {
    resultsDiv.innerHTML = '<div class="empty-state">Ничего не найдено</div>';
    return;
  }
  
  let html = '';
  
  if (users.length > 0) {
    html += `<div class="search-section">
      <h3>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
        </svg>
        Пользователи (${users.length})
      </h3>`;
    html += users.map(user => `
      <div class="search-result-card" data-user-id="${user.id}">
        <div class="search-result-avatar">${(user.name || 'U')[0]}</div>
        <div class="search-result-info">
          <div class="search-result-title">${escapeHtml(user.name)}</div>
          <div class="search-result-meta">
            ${user.instruments ? `🎸 ${escapeHtml(user.instruments)}` : ''}
            ${user.city ? `· 📍 ${escapeHtml(user.city)}` : ''}
          </div>
        </div>
      </div>
    `).join('');
    html += `</div>`;
  }
  
  if (posts.length > 0) {
    html += `<div class="search-section">
      <h3>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <rect x="2" y="4" width="20" height="16" rx="2"/>
          <path d="M8 12h8"/>
        </svg>
        Посты (${posts.length})
      </h3>`;
    html += posts.map(post => `
      <div class="search-result-card" data-post-id="${post.id}">
        <div class="search-result-type">${getPostTypeIcon(post.type)} ${getPostTypeLabel(post.type)}</div>
        <div class="search-result-title">${escapeHtml(post.title || 'Без заголовка')}</div>
        <div class="search-result-meta">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
          ${escapeHtml(post.author_name)}
          ·
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <circle cx="12" cy="12" r="10"/>
            <polyline points="12 6 12 12 16 14"/>
          </svg>
          ${formatDate(post.created_at)}
          ${post.author_city ? `· 
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            ${escapeHtml(post.author_city)}
          ` : ''}
        </div>
        <div class="search-result-preview">${escapeHtml((post.content || '').substring(0, 120))}...</div>
      </div>
    `).join('');
    html += `</div>`;
  }
  
  resultsDiv.innerHTML = html;
  
  // Обработчики кликов
  document.querySelectorAll('[data-user-id]').forEach(card => {
    card.onclick = () => viewProfile(card.dataset.userId);
  });
  
  document.querySelectorAll('[data-post-id]').forEach(card => {
    card.onclick = () => {
      const postId = card.dataset.postId;
      setActiveScreen('feed');
      setTimeout(() => {
        document.querySelector(`.post-card[data-post-id="${postId}"]`)?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    };
  });
}


function getPostTypeIcon(type) {
  const icons = {
    text: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`,
    photo: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="2.5"/><path d="M21 15l-5-4-3 3-4-4-5 5"/></svg>`,
    video: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 8l6 4-6 4V8z"/></svg>`,
    audio: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`
  };
  return icons[type] || icons.text;
}

function getPostTypeLabel(type) {
  const labels = {
    text: 'Пост',
    photo: 'Фото',
    video: 'Видео',
    audio: 'Аудио'
  };
  return labels[type] || 'Пост';
}

async function viewProfile(userId) {
  // Запоминаем ID просматриваемого пользователя
  lastViewedUserId = userId;
  
  // Запоминаем, откуда пришли (если не из профиля)
  const currentScreen = document.querySelector('.screen.active')?.id?.replace('Screen', '');
  if (currentScreen !== 'profile') {
    previousScreen = currentScreen || 'feed';
  }
  console.log('👤 Открыт профиль из:', previousScreen);
  
  try {
    const user = await API.getUser(userId);
    const container = document.getElementById('profileScreen');
    if (!container) return;
    
    container.innerHTML = `
      <div style="margin-bottom: 16px;">
        <button id="backFromProfileBtn" class="back-btn">
          <i class="fa-solid fa-arrow-left"></i> Назад
        </button>
      </div>
      <button class="profile-message-btn" id="messageUserBtn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
        Написать сообщение
      </button>
      <div class="profile-header-card">
        <div class="profile-avatar">${user.name.charAt(0)}</div>
        <div class="profile-name">${escapeHtml(user.name)}</div>
        <div class="profile-bio">${escapeHtml(user.instruments || '')} ${user.city ? `· ${escapeHtml(user.city)}` : ''}</div>
        ${user.genres ? `<div class="profile-genres">${user.genres.split(',').map(g => `<span class="genre-badge">${escapeHtml(g.trim())}</span>`).join('')}</div>` : ''}
        ${user.bio ? `<div class="profile-about">${escapeHtml(user.bio)}</div>` : ''}
      </div>
      <div id="userPostsList" class="feed-list"></div>
    `;
    
    // 🎯 КНОПКА "НАЗАД" — возвращаемся туда, откуда пришли
    document.getElementById('backFromProfileBtn').onclick = () => {
      console.log('⬅️ Возвращаемся на:', previousScreen);
      if (previousScreen === 'profile') {
        // Если пришли из своего профиля — показываем свой профиль
        renderProfileScreen();
        setActiveScreen('profile');
      } else {
        // Иначе возвращаемся на предыдущий экран (лента, поиск)
        setActiveScreen(previousScreen);
      }
    };
    
    // Кнопка "Написать сообщение"
    const messageBtn = document.getElementById('messageUserBtn');
    if (messageBtn) {
      messageBtn.onclick = () => showChatModal(user.id, user.name);
    }
    
    // Загружаем посты пользователя
    const userPosts = await API.getUserPosts(userId);
    const postsContainer = document.getElementById('userPostsList');
    if (userPosts.length === 0) {
      postsContainer.innerHTML = '<div class="empty-state">У пользователя пока нет постов</div>';
    } else {
      postsContainer.innerHTML = userPosts.map(post => `
        <div class="post-card">
          <div class="post-header">
            <div class="post-author">
              <div class="author-avatar">${user.name.charAt(0)}</div>
              <span class="author-name">${escapeHtml(user.name)}</span>
            </div>
            <span class="post-date">${formatDate(post.created_at)}</span>
          </div>
          ${post.title ? `<h3 class="post-title">${escapeHtml(post.title)}</h3>` : ''}
          ${post.content ? `<p class="post-content">${escapeHtml(post.content)}</p>` : ''}
          ${renderMedia(post)}
        </div>
      `).join('');
    }
    
    // Переключаемся на экран профиля
    setActiveScreen('profile');
    
  } catch (error) {
    console.error('Ошибка загрузки профиля:', error);
    showNotification('Ошибка загрузки профиля', 'error');
  }
}

function setActiveScreen(screenId) {
  // Запоминаем предыдущий экран (если это не поиск, который сам себя вызывает)
  const currentScreen = document.querySelector('.screen.active')?.id?.replace('Screen', '');
  if (currentScreen && currentScreen !== screenId) {
    previousScreen = currentScreen;
    console.log('📱 Запомнили предыдущий экран:', previousScreen);
  }
  
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`${screenId}Screen`);
  if (target) target.classList.add('active');
  
  document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
  const activeNav = document.querySelector(`.nav-item[data-screen="${screenId}"]`);
  if (activeNav) activeNav.classList.add('active');
  
  if (screenId === 'search') {
    performSearch();
  }
}

function attachEvents() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      setActiveScreen(btn.dataset.screen);
    };
  });
  
  document.querySelectorAll('.filter-badge').forEach(b => {
    b.onclick = () => {
      const type = b.dataset.type;
      currentFeedFilter = currentFeedFilter === type ? null : type;
      renderFeed();
      
      // Убираем активный класс у всех кнопок
      document.querySelectorAll('.filter-badge').forEach(f => f.classList.remove('active'));
      
      // Если фильтр активен — подсвечиваем его
      if (currentFeedFilter) {
        b.classList.add('active');
      }
      
      // Убираем активный класс у кнопки "всё"
      const resetBtn = document.getElementById('resetFilterBtn');
      if (resetBtn) resetBtn.classList.remove('active');
    };
  });
  
  const resetBtn = document.getElementById('resetFilterBtn');
  if (resetBtn) {
    resetBtn.onclick = () => {
      currentFeedFilter = null;
      renderFeed();
      
      // 🎯 Убираем активный класс со всех кнопок фильтров
      document.querySelectorAll('.filter-badge').forEach(btn => {
        btn.classList.remove('active');
      });
      
      // Делаем кнопку "всё" активной (опционально, если хочешь её подсвечивать)
      resetBtn.classList.add('active');
    };
  }
  
  const searchBtn = document.getElementById('searchBtn');
  if (searchBtn) searchBtn.onclick = performSearch;
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') performSearch(); });

  // Обработчики вкладок поиска
  document.querySelectorAll('.search-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('.search-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      searchActiveTab = tab.dataset.tab;
      performSearch();
    };
  });

  document.getElementById('saveEditBtn').onclick = async () => {
    const modal = document.getElementById('editPostModal');
    const postId = modal.dataset.postId;
    
    const title = document.getElementById('editPostTitle').value;
    const content = document.getElementById('editPostContent').value;
    const tags = document.getElementById('editPostTags').value;
    
    try {
      await API.request(`/posts/${postId}`, {
        method: 'PUT',
        body: JSON.stringify({ title, content, tags })
      });
      modal.style.display = 'none';
      await loadFeed();
      renderProfileScreen();
      showNotification('Пост обновлён', 'success');
    } catch (error) {
      showNotification(error.message, 'error');
    }
  };
  
  document.getElementById('closeEditModalBtn').onclick = () => {
    document.getElementById('editPostModal').style.display = 'none';
  };
  document.getElementById('cancelEditBtn').onclick = () => {
    document.getElementById('editPostModal').style.display = 'none';
  };
  

  // Редактирование поста
  document.querySelectorAll('.edit-post-btn').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const postId = btn.dataset.postId;
      const post = posts.find(p => p.id === postId);
      if (!post) return;
      
      document.getElementById('editPostTitle').value = post.title || '';
      document.getElementById('editPostContent').value = post.content || '';
      document.getElementById('editPostTags').value = (post.tags || '').join(', ');
      
      const editModal = document.getElementById('editPostModal');
      editModal.style.display = 'flex';
      editModal.dataset.postId = postId;
    };
  });
  
  // Сохранение редактирования
  document.getElementById('saveEditBtn').onclick = async () => {
    const editModal = document.getElementById('editPostModal');
    const postId = editModal.dataset.postId;
    
    const title = document.getElementById('editPostTitle').value;
    const content = document.getElementById('editPostContent').value;
    const tags = document.getElementById('editPostTags').value;
    
    try {
      await API.request(`/posts/${postId}`, {
        method: 'PUT',
        body: JSON.stringify({ title, content, tags })
      });
      editModal.style.display = 'none';
      await loadFeed();
      showNotification('Пост обновлён', 'success');
    } catch (error) {
      showNotification(error.message, 'error');
    }
  };
  
  // Закрытие модалки редактирования
  document.getElementById('closeEditModalBtn').onclick = () => {
    document.getElementById('editPostModal').style.display = 'none';
  };
  document.getElementById('cancelEditBtn').onclick = () => {
    document.getElementById('editPostModal').style.display = 'none';
  };
  
  // Удаление поста
  document.querySelectorAll('.delete-post-btn').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      if (!confirm('Удалить пост? Это действие нельзя отменить.')) return;
      
      const postId = btn.dataset.postId;
      try {
        await API.request(`/posts/${postId}`, { method: 'DELETE' });
        await loadFeed();
        showNotification('Пост удалён', 'success');
      } catch (error) {
        showNotification(error.message, 'error');
      }
    };
  });

  // Кнопка комментариев в ленте
  document.querySelectorAll('.comment-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const postId = btn.dataset.postId;
      showCommentsModal(postId);
    };
  });
  
  // Закрытие модалки комментариев
  document.getElementById('closeCommentsModalBtn').onclick = () => {
    document.getElementById('commentsModal').style.display = 'none';
  };
  
  // Добавление комментария
  document.getElementById('addCommentBtn').onclick = addComment;
  
  // Enter для отправки комментария
  document.getElementById('newCommentText')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      addComment();
    }
  });

  // Делегирование для кнопок комментариев (на случай динамически добавленных элементов)
  document.getElementById('feedList')?.addEventListener('click', (e) => {
    const commentBtn = e.target.closest('.comment-btn');
    if (commentBtn) {
      e.preventDefault();
      e.stopPropagation();
      const postId = commentBtn.dataset.postId;
      showCommentsModal(postId);
    }
  });

   
  // ========== МОДАЛЬНОЕ ОКНО СОЗДАНИЯ ПОСТА ==========
  const fab = document.getElementById('fabBtn');
  const modal = document.getElementById('createPostModal');
  
  if (fab && modal) {
    // Переменные для хранения загруженных данных
    let uploadedMediaUrl = null;
    let uploadedMediaType = null;
    let uploadedOriginalName = null;
    
    // Открытие модалки
    fab.onclick = () => {
      modal.style.display = 'flex';
      resetPostForm();
      uploadedMediaUrl = null;
      uploadedMediaType = null;
      uploadedOriginalName = null;
    };
    
    // Закрытие по кнопке Отмена
    const cancelBtn = document.getElementById('cancelPostBtn');
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        modal.style.display = 'none';
        resetPostForm();
        uploadedMediaUrl = null;
        uploadedMediaType = null;
        uploadedOriginalName = null;
      };
    }
    
    // Закрытие по клику вне модалки
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.style.display = 'none';
        resetPostForm();
        uploadedMediaUrl = null;
        uploadedMediaType = null;
        uploadedOriginalName = null;
      }

    // Кнопка закрытия (крестик)
      const modalCloseBtn = document.getElementById('modalCloseBtn');
      if (modalCloseBtn) {
        modalCloseBtn.onclick = () => {
          modal.style.display = 'none';
          resetPostForm();
          uploadedMediaUrl = null;
          uploadedMediaType = null;
          uploadedOriginalName = null;
        };
      }
      
      // Закрытие по Escape
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.style.display === 'flex') {
          modal.style.display = 'none';
          resetPostForm();
          uploadedMediaUrl = null;
          uploadedMediaType = null;
          uploadedOriginalName = null;
        }
      });  
    });
    
    // Элементы формы
    const mediaInput = document.getElementById('postMedia');
    const fileUploadBtn = document.getElementById('fileUploadBtn');
    const mediaGroup = document.getElementById('mediaUploadGroup');
    const typeSelect = document.getElementById('postType');
    const previewDiv = document.getElementById('uploadPreview');
    
    // Клик по красивой кнопке открывает выбор файла
    if (fileUploadBtn && mediaInput) {
      fileUploadBtn.onclick = () => {
        mediaInput.click();
      };
    }
    
    // Инициализация селектора типа поста
    const typeOptions = document.querySelectorAll('.type-select-option');
    const postTypeInput = document.getElementById('postType');
    
    if (typeOptions.length && postTypeInput) {
      typeOptions.forEach(opt => {
        opt.onclick = () => {
          typeOptions.forEach(o => o.classList.remove('active'));
          opt.classList.add('active');
          postTypeInput.value = opt.dataset.type;
          
          // Показываем/скрываем загрузку файла
          const isText = opt.dataset.type === 'text';
          if (mediaGroup) mediaGroup.style.display = isText ? 'none' : 'block';
          
          if (isText) {
            uploadedMediaUrl = null;
            uploadedMediaType = null;
            uploadedOriginalName = null;
            if (mediaInput) mediaInput.value = '';
            if (previewDiv) previewDiv.innerHTML = '';
            if (fileUploadBtn) fileUploadBtn.style.display = 'flex';
          }
        };
      });
    }
    
    // Загрузка файла
    if (mediaInput) {
      mediaInput.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        // Функция обрезания с поддержкой Unicode
        function truncateUnicode(str, maxLen = 35) {
          if (!str) return '';
          // Используем spread для правильного подсчёта символов
          const chars = [...str];
          if (chars.length <= maxLen) return str;
          
          const lastDot = str.lastIndexOf('.');
          if (lastDot > 0 && lastDot > maxLen - 10) {
            const ext = str.slice(lastDot);
            const base = str.slice(0, lastDot);
            const baseChars = [...base];
            const truncatedBase = baseChars.slice(0, maxLen - ext.length - 3).join('');
            return truncatedBase + '...' + ext;
          }
          
          return chars.slice(0, maxLen - 3).join('') + '...';
        }
        
        if (previewDiv) {
          const fileSizeMB = (file.size / 1024 / 1024).toFixed(1);
          const shortName = truncateUnicode(file.name, 30);
          previewDiv.innerHTML = `
            <div class="upload-loading">
              <i class="fa-solid fa-circle-notch fa-spin"></i>
              <span class="upload-filename" title="${escapeHtml(file.name)}">${escapeHtml(shortName)}</span>
              <span class="upload-filesize">${fileSizeMB} MB</span>
            </div>
          `;
        }
        
        try {
          const result = await API.uploadFile(file);
          console.log('Загружено:', result);
          
          if (result && result.success) {
            uploadedMediaUrl = result.mediaUrl;
            uploadedMediaType = result.mediaType;
            // Сохраняем оригинальное имя как есть
            uploadedOriginalName = result.originalName || file.name;
            
            if (previewDiv) {
              const displayName = uploadedOriginalName;
              const shortDisplayName = truncateUnicode(displayName, 30);
              previewDiv.innerHTML = `
                <div class="upload-success">
                  <i class="fa-solid fa-circle-check"></i>
                  <span class="upload-filename" title="${escapeHtml(displayName)}">${escapeHtml(shortDisplayName)}</span>
                  <span class="upload-filesize">${(result.size / 1024 / 1024).toFixed(1)} MB</span>
                  <button type="button" class="upload-remove" id="removeUploadedFile">
                    <i class="fa-solid fa-xmark"></i>
                  </button>
                </div>
              `;
              
              const removeBtn = document.getElementById('removeUploadedFile');
              if (removeBtn) {
                removeBtn.onclick = () => {
                  uploadedMediaUrl = null;
                  uploadedMediaType = null;
                  uploadedOriginalName = null;
                  if (mediaInput) mediaInput.value = '';
                  if (previewDiv) previewDiv.innerHTML = '';
                  if (fileUploadBtn) fileUploadBtn.style.display = 'flex';
                };
              }
            }
            
            if (fileUploadBtn) fileUploadBtn.style.display = 'none';
          } else {
            throw new Error(result?.error || 'Ошибка загрузки');
          }
        } catch (error) {
          console.error('Ошибка:', error);
          if (previewDiv) {
            previewDiv.innerHTML = `
              <div class="upload-error">
                <i class="fa-solid fa-circle-exclamation"></i>
                <span>Ошибка загрузки: ${error.message}</span>
              </div>
            `;
            setTimeout(() => {
              if (previewDiv && previewDiv.innerHTML.includes('Ошибка')) {
                previewDiv.innerHTML = '';
              }
            }, 3000);
          }
        }
      };
    }
    
    // Отправка поста
    const submitBtn = document.getElementById('submitPostBtn');
    if (submitBtn) {
      submitBtn.onclick = async () => {
        const type = typeSelect ? typeSelect.value : 'text';
        const title = document.getElementById('postTitle')?.value || '';
        const content = document.getElementById('postContent')?.value || '';
        const tags = document.getElementById('postTags')?.value || '';
        
        let finalMediaUrl = null;
        let finalMediaType = null;
        
        if (type !== 'text') {
          finalMediaUrl = uploadedMediaUrl;
          finalMediaType = uploadedMediaType;
        }
        
        if (type !== 'text' && !finalMediaUrl && !content) {
          showNotification('Добавьте контент или медиафайл', 'error');
          return;
        }
        
        if (type === 'text' && !content) {
          showNotification('Добавьте текст поста', 'error');
          return;
        }
        
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Публикация...';
        submitBtn.disabled = true;
        
        try {
          await API.createPost(type, title, content, finalMediaUrl, finalMediaType, tags, uploadedOriginalName);
          modal.style.display = 'none';
          resetPostForm();
          uploadedMediaUrl = null;
          uploadedMediaType = null;
          uploadedOriginalName = null;
          await loadFeed();
          setActiveScreen('feed');
          showNotification('Пост опубликован!', 'success');
        } catch (error) {
          showNotification(error.message, 'error');
        } finally {
          submitBtn.innerHTML = originalText;
          submitBtn.disabled = false;
        }
      };
    }

    // ========== КНОПКА СООБЩЕНИЙ (ШАПКА) ==========
    const messagesBtn = document.getElementById('messagesBtn');
    if (messagesBtn) {
      // Убираем старые обработчики, если были
      messagesBtn.replaceWith(messagesBtn.cloneNode(true));
      const newMessagesBtn = document.getElementById('messagesBtn');
      
      newMessagesBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        console.log('🔔 Клик по кнопке сообщений');
        showDialogsModal();
      };
      console.log('✅ Обработчик кнопки сообщений добавлен');
    } else {
      console.error('❌ Кнопка messagesBtn не найдена');
    }
  }

  // ===== Функция закрытия всех дропдаунов =====
  function closeAllDropdowns() {
    const typeDropdown = document.getElementById('typeFilterDropdown');
    const categoryDropdown = document.getElementById('categoryFilterDropdown');
    const typeTrigger = document.getElementById('typeFilterTrigger');
    const categoryTrigger = document.getElementById('categoryFilterTrigger');
    
    if (typeDropdown) typeDropdown.style.display = 'none';
    if (categoryDropdown) categoryDropdown.style.display = 'none';
    if (typeTrigger) typeTrigger.classList.remove('open');
    if (categoryTrigger) categoryTrigger.classList.remove('open');
  }
  
  // ===== 1. Фильтр по типу =====
  const typeTrigger = document.getElementById('typeFilterTrigger');
  const typeDropdown = document.getElementById('typeFilterDropdown');
  const typeFilterInput = document.getElementById('searchTypeFilter');
  
  if (typeTrigger && typeDropdown) {
    typeTrigger.onclick = (e) => {
      e.stopPropagation();
      const isOpen = typeDropdown.style.display === 'block';
      // Закрываем другой дропдаун
      const catDropdown = document.getElementById('categoryFilterDropdown');
      if (catDropdown) catDropdown.style.display = 'none';
      // Открываем/закрываем текущий
      typeDropdown.style.display = isOpen ? 'none' : 'block';
      typeTrigger.classList.toggle('open', !isOpen);
    };
  
    document.querySelectorAll('#typeFilterDropdown .custom-select-option').forEach(opt => {
      opt.onclick = (e) => {
        e.stopPropagation();
        const value = opt.dataset.value;
        const label = opt.querySelector('span').textContent;
        const svgClone = opt.querySelector('svg').cloneNode(true);
  
        // Обновляем триггер
        typeTrigger.innerHTML = '';
        typeTrigger.appendChild(svgClone);
        typeTrigger.appendChild(document.createTextNode(' ' + label));
        // Добавляем стрелку обратно
        const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        arrow.setAttribute('width', '12');
        arrow.setAttribute('height', '12');
        arrow.setAttribute('viewBox', '0 0 24 24');
        arrow.setAttribute('fill', 'none');
        arrow.setAttribute('stroke', 'currentColor');
        arrow.setAttribute('stroke-width', '2');
        const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        polyline.setAttribute('points', '6 9 12 15 18 9');
        arrow.appendChild(polyline);
        typeTrigger.appendChild(arrow);
  
        // Обновляем значение
        typeFilterInput.value = value;
  
        // Закрываем дропдаун
        typeDropdown.style.display = 'none';
        typeTrigger.classList.remove('open');
  
        // Запускаем поиск
        performSearch();
      };
    });
  }
  
  // ===== 2. Фильтр по категории (Посты + Люди) =====
  const categoryTrigger = document.getElementById('categoryFilterTrigger');
  const categoryDropdown = document.getElementById('categoryFilterDropdown');
  const categoryFilterInput = document.getElementById('searchCategoryFilter');
  
  if (categoryTrigger && categoryDropdown) {
    categoryTrigger.onclick = (e) => {
      e.stopPropagation();
      const isOpen = categoryDropdown.style.display === 'block';
      // Закрываем другой дропдаун
      if (typeDropdown) typeDropdown.style.display = 'none';
      if (typeTrigger) typeTrigger.classList.remove('open');
      // Открываем/закрываем текущий
      categoryDropdown.style.display = isOpen ? 'none' : 'block';
      categoryTrigger.classList.toggle('open', !isOpen);
    };
  
    document.querySelectorAll('#categoryFilterDropdown .custom-select-option').forEach(opt => {
      opt.onclick = (e) => {
        e.stopPropagation();
        const value = opt.dataset.value;
        const label = opt.querySelector('span').textContent;
        const svgClone = opt.querySelector('svg').cloneNode(true);
  
        // Обновляем триггер
        categoryTrigger.innerHTML = '';
        categoryTrigger.appendChild(svgClone);
        categoryTrigger.appendChild(document.createTextNode(' ' + label));
        // Добавляем стрелку обратно
        const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        arrow.setAttribute('width', '12');
        arrow.setAttribute('height', '12');
        arrow.setAttribute('viewBox', '0 0 24 24');
        arrow.setAttribute('fill', 'none');
        arrow.setAttribute('stroke', 'currentColor');
        arrow.setAttribute('stroke-width', '2');
        const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        polyline.setAttribute('points', '6 9 12 15 18 9');
        arrow.appendChild(polyline);
        categoryTrigger.appendChild(arrow);
  
        // Обновляем значение
        categoryFilterInput.value = value;
  
        // Закрываем дропдаун
        categoryDropdown.style.display = 'none';
        categoryTrigger.classList.remove('open');
  
        // Запускаем поиск
        performSearch();
      };
    });
  }
  
  // ===== Глобальное закрытие при клике вне =====
  document.addEventListener('click', (e) => {
    const typeContainer = document.getElementById('typeFilterSelect');
    const categoryContainer = document.getElementById('categoryFilterSelect');
    
    if (typeContainer && !typeContainer.contains(e.target)) {
      if (typeDropdown) typeDropdown.style.display = 'none';
      if (typeTrigger) typeTrigger.classList.remove('open');
    }
    
    if (categoryContainer && !categoryContainer.contains(e.target)) {
      if (categoryDropdown) categoryDropdown.style.display = 'none';
      if (categoryTrigger) categoryTrigger.classList.remove('open');
    }
  });
  
  // ========== ГАМБУРГЕР МЕНЮ ==========
  const hamburger = document.getElementById('hamburgerBtn');
  const sideMenu = document.getElementById('sideMenu');
  const overlay = document.getElementById('menuOverlay');
  
  if (hamburger && sideMenu && overlay) {
    hamburger.onclick = () => { 
      sideMenu.classList.toggle('open'); 
      overlay.style.display = 'block';
      hamburger.classList.toggle('active');
    };
    
    overlay.onclick = () => { 
      sideMenu.classList.remove('open'); 
      overlay.style.display = 'none';
      hamburger.classList.remove('active');
    };
  }
  
  document.querySelectorAll('.menu-item').forEach(item => {
    item.onclick = () => {
      sideMenu.classList.remove('open');
      overlay.style.display = 'none';
      const action = item.dataset.action;
      if (action === 'logout') {
        currentUser = null;
        token = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        renderApp();
      } else if (action === 'profile') {
        setActiveScreen('profile');
        renderProfileScreen();
      } else if (action === 'invites') {
        setActiveScreen('profile');
        profileActiveTab = 'invites';
        renderProfileScreen();
      }
    };
  });

  // Переключатель темы в меню
  const themeMenuItem = document.getElementById('themeMenuItem');
  if (themeMenuItem) {
    themeMenuItem.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleTheme();
      // Закрываем меню после переключения
      const sideMenu = document.getElementById('sideMenu');
      const overlay = document.getElementById('menuOverlay');
      if (sideMenu) sideMenu.classList.remove('open');
      if (overlay) overlay.style.display = 'none';
    };
    console.log('✅ Обработчик темы добавлен');
  } else {
    console.error('❌ Элемент themeMenuItem не найден');
  }
}

async function showCommentsModal(postId) {
  currentPostId = postId;
  const modal = document.getElementById('commentsModal');
  const commentsList = document.getElementById('commentsList');
  const commentsCount = document.getElementById('commentsCount');
  
  modal.style.display = 'flex';
  
  // Загружаем комментарии
  try {
    const comments = await API.request(`/comments/post/${postId}`);
    commentsCount.textContent = comments.length;
    
    if (comments.length === 0) {
      commentsList.innerHTML = '<div class="empty-comments">Пока нет комментариев. Будьте первым!</div>';
    } else {
      commentsList.innerHTML = comments.map(comment => `
        <div class="comment-item" data-comment-id="${comment.id}">
          <div class="comment-avatar">${(comment.author_name || 'U')[0]}</div>
          <div class="comment-content">
            <div class="comment-author">
              ${escapeHtml(comment.author_name)}
              <span class="comment-date">${formatDate(comment.created_at)}</span>
            </div>
            <div class="comment-text">${escapeHtml(comment.content)}</div>
          </div>
          ${currentUser && (comment.user_id === currentUser.id || currentUser.role === 'admin') ? `
            <button class="delete-comment-btn" data-comment-id="${comment.id}">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          ` : ''}
        </div>
      `).join('');
    }
    
    // Обработчики удаления комментариев
    document.querySelectorAll('.delete-comment-btn').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('Удалить комментарий?')) return;
        const commentId = btn.dataset.commentId;
        await API.request(`/comments/${commentId}`, { method: 'DELETE' });
        await showCommentsModal(postId);
        await loadFeed(); // Обновляем счётчик в ленте
      };
    });
  } catch (error) {
    commentsList.innerHTML = '<div class="error-comments">Ошибка загрузки комментариев</div>';
  }
}

async function addComment() {
  const content = document.getElementById('newCommentText').value.trim();
  if (!content) {
    showNotification('Введите текст комментария', 'error');
    return;
  }
  
  try {
    await API.request('/comments', {
      method: 'POST',
      body: JSON.stringify({ post_id: currentPostId, content })
    });
    document.getElementById('newCommentText').value = '';
    await showCommentsModal(currentPostId);
    await loadFeed(); // Обновляем счётчик в ленте
    showNotification('Комментарий добавлен', 'success');
  } catch (error) {
    showNotification(error.message, 'error');
  }
}

function resetPostForm() {
  // Очищаем поля формы
  const titleInput = document.getElementById('postTitle');
  const contentInput = document.getElementById('postContent');
  const tagsInput = document.getElementById('postTags');
  const mediaInput = document.getElementById('postMedia');
  const previewDiv = document.getElementById('uploadPreview');
  const typeSelect = document.getElementById('postType');
  const fileUploadBtn = document.getElementById('fileUploadBtn');
  
  if (titleInput) titleInput.value = '';
  if (contentInput) contentInput.value = '';
  if (tagsInput) tagsInput.value = '';
  if (mediaInput) mediaInput.value = '';
  if (previewDiv) previewDiv.innerHTML = '';
  
  // Сбрасываем тип на текстовый
  if (typeSelect) {
    typeSelect.value = 'text';
    const mediaGroup = document.getElementById('mediaUploadGroup');
    if (mediaGroup) mediaGroup.style.display = 'none';
  }
  
  // Показываем кнопку выбора файла
  if (fileUploadBtn) fileUploadBtn.style.display = 'flex';

}

async function start() {
  // Применяем сохранённую тему ПЕРВЫМ делом
  applyTheme(localStorage.getItem('theme') || 'light');
  
  const savedToken = localStorage.getItem('token');
  const savedUser = localStorage.getItem('user');
  
  if (savedToken && savedUser) {
    token = savedToken;
    currentUser = JSON.parse(savedUser);
    try {
      await API.getMe();
      renderApp();
    } catch (error) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      token = null;
      currentUser = null;
      renderApp();
    }
  } else {
    renderApp();
  }
}

start();
