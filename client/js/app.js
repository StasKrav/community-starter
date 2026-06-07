let currentUser = null;
let token = null;
let posts = [];
let currentFeedFilter = null;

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
  
  createPost(type, title, content, media_url, media_type, tags) {
    return this.request('/posts', {
      method: 'POST',
      body: JSON.stringify({ type, title, content, media_url, media_type, tags })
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
  }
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
        <button class="hamburger" id="hamburgerBtn">
          ${menuIconHTML}
        </button>
      </header>
      <div class="main-content">
        <div class="screen active" id="feedScreen">
          <div class="filters-bar">
            ${COMMUNITY_CONFIG.postTypes.map(type => `
              <button class="filter-badge" data-type="${type.value}">
                <i class="${type.icon}"></i> <span>${type.label}</span>
              </button>
            `).join('')}
            <button class="reset-filter" id="resetFilterBtn"><i class="fa-solid fa-times"></i> всё</button>
          </div>
          <div id="feedList" class="feed-list"></div>
        </div>
        <div class="screen" id="searchScreen">
          <div class="search-container">
            <div class="search-input-wrapper">
              <input type="text" id="searchInput" placeholder="Поиск пользователей...">
              <button id="searchBtn"><i class="fa-solid fa-search"></i></button>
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
          <h3>Новый пост</h3>
          <div class="form-group">
            <label>Тип</label>
            <select id="postType">
              ${COMMUNITY_CONFIG.postTypes.map(t => `<option value="${t.value}">${t.label}</option>`).join('')}
            </select>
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
            <div class="file-upload-area">
              <input type="file" id="postMedia" accept="image/*,video/*,audio/mpeg">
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
        <div class="menu-item" data-action="profile"><i class="fa-regular fa-user"></i> Мой профиль</div>
        <div class="menu-item" data-action="invites"><i class="fa-regular fa-gem"></i> Приглашения</div>
        <div class="menu-item" data-action="logout"><i class="fa-regular fa-arrow-right-from-bracket"></i> Выйти</div>
      </div>
      <div class="menu-overlay" id="menuOverlay"></div>
    </div>
  `;
  
  loadFeed();
  attachEvents();
  renderProfileScreen();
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
      <div class="post-actions">
        <button class="like-btn ${post.is_liked ? 'liked' : ''}" data-post-id="${post.id}">
          <i class="fa-${post.is_liked ? 'solid' : 'regular'} fa-heart"></i> ${post.likes || 0}
        </button>
      </div>
    </div>
  `).join('');
  
  document.querySelectorAll('.post-author').forEach(el => {
    el.onclick = () => viewProfile(el.dataset.userId);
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
    return `<div class="audio-player"><audio src="${post.media_url}" controls></audio></div>`;
  }
  return '';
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
        <div class="my-post-card">
          <div class="my-post-title">${escapeHtml(post.title || 'Без заголовка')}</div>
          <div class="my-post-meta">${formatDate(post.created_at)}</div>
          <div class="my-post-desc">${escapeHtml((post.content || '').substring(0, 150))}${(post.content || '').length > 150 ? '...' : ''}</div>
        </div>
      `).join('');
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
  if (!query) return;
  
  const resultsDiv = document.getElementById('searchResults');
  resultsDiv.innerHTML = '<div>Поиск...</div>';
  
  try {
    const users = await API.searchUsers(query);
    if (users.length === 0) {
      resultsDiv.innerHTML = '<div class="empty-state">Ничего не найдено</div>';
      return;
    }
    resultsDiv.innerHTML = users.map(user => `
      <div class="search-result-card" data-user-id="${user.id}">
        <div class="search-result-title">${escapeHtml(user.name)}</div>
        <div class="search-result-meta">${escapeHtml(user.instruments || '')} ${user.city ? `· ${escapeHtml(user.city)}` : ''}</div>
      </div>
    `).join('');
    
    document.querySelectorAll('.search-result-card').forEach(card => {
      card.onclick = () => viewProfile(card.dataset.userId);
    });
  } catch (error) {
    resultsDiv.innerHTML = '<div class="empty-state">Ошибка поиска</div>';
  }
}

async function viewProfile(userId) {
  try {
    const user = await API.getUser(userId);
    const container = document.getElementById('profileScreen');
    if (!container) return;
    
    container.innerHTML = `
      <div style="margin-bottom: 16px;">
        <button id="backFromProfileBtn" class="back-btn"><i class="fa-solid fa-arrow-left"></i> Назад</button>
      </div>
      <div class="profile-header-card">
        <div class="profile-avatar">${user.name.charAt(0)}</div>
        <div class="profile-name">${escapeHtml(user.name)}</div>
        <div class="profile-bio">${escapeHtml(user.instruments || '')} ${user.city ? `· ${escapeHtml(user.city)}` : ''}</div>
        ${user.genres ? `<div class="profile-genres">${user.genres.split(',').map(g => `<span class="genre-badge">${escapeHtml(g.trim())}</span>`).join('')}</div>` : ''}
        ${user.bio ? `<div class="profile-about">${escapeHtml(user.bio)}</div>` : ''}
      </div>
      <div id="userPostsList" class="feed-list"></div>
    `;
    
    document.getElementById('backFromProfileBtn').onclick = () => {
      setActiveScreen('profile');
      renderProfileScreen();
    };
    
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
  } catch (error) {
    showNotification('Ошибка загрузки профиля');
  }
}

function setActiveScreen(screenId) {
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
      document.querySelectorAll('.filter-badge').forEach(f => f.classList.remove('active'));
      if (currentFeedFilter) b.classList.add('active');
    };
  });
  
  const resetBtn = document.getElementById('resetFilterBtn');
  if (resetBtn) resetBtn.onclick = () => { currentFeedFilter = null; renderFeed(); };
  
  const searchBtn = document.getElementById('searchBtn');
  if (searchBtn) searchBtn.onclick = performSearch;
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') performSearch(); });
  
  // Находим элементы
  const fab = document.getElementById('fabBtn');
  const modal = document.getElementById('createPostModal');
  
  if (fab && modal) {
    // ✅ ОБЪЯВЛЯЕМ ПЕРЕМЕННЫЕ ОДИН РАЗ (здесь)
    let uploadedMediaUrl = null;
    let uploadedMediaType = null;
    
    // Открытие модалки
    fab.onclick = () => { 
      modal.style.display = 'flex'; 
      resetPostForm();
      // Сбрасываем переменные при открытии
      uploadedMediaUrl = null;
      uploadedMediaType = null;
    };
    
    // Закрытие по кнопке Отмена
    document.getElementById('cancelPostBtn').onclick = () => { 
      modal.style.display = 'none';
      resetPostForm();
      uploadedMediaUrl = null;
      uploadedMediaType = null;
    };
    
    // Закрытие по клику вне модалки
    modal.addEventListener('click', (e) => { 
      if (e.target === modal) {
        modal.style.display = 'none';
        resetPostForm();
        uploadedMediaUrl = null;
        uploadedMediaType = null;
      }
    });
    
    // Элементы формы
    const mediaInput = document.getElementById('postMedia');
    const mediaGroup = document.getElementById('mediaUploadGroup');
    const typeSelect = document.getElementById('postType');
    
    // Смена типа поста
    typeSelect.onchange = () => {
      const isText = typeSelect.value === 'text';
      if (mediaGroup) mediaGroup.style.display = isText ? 'none' : 'block';
      if (isText) {
        // Если переключились на текстовый — очищаем медиа
        uploadedMediaUrl = null;
        uploadedMediaType = null;
        if (mediaInput) mediaInput.value = '';
        const previewDiv = document.getElementById('uploadPreview');
        if (previewDiv) previewDiv.innerHTML = '';
      }
    };
    
    // Загрузка файла
    mediaInput.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      // Показываем индикатор загрузки
      const previewDiv = document.getElementById('uploadPreview');
      if (previewDiv) previewDiv.innerHTML = '<div class="upload-loading">⏳ Загрузка...</div>';
      
      const result = await API.uploadFile(file);
      if (result.success) {
        uploadedMediaUrl = result.mediaUrl;
        uploadedMediaType = result.mediaType;
        if (previewDiv) previewDiv.innerHTML = `<div class="upload-success">✓ Файл загружен: ${escapeHtml(result.originalName)}</div>`;
      } else {
        showNotification('Ошибка загрузки файла');
        uploadedMediaUrl = null;
        uploadedMediaType = null;
        if (previewDiv) previewDiv.innerHTML = '<div class="upload-error">❌ Ошибка загрузки</div>';
      }
    };
    
    // Отправка поста
    document.getElementById('submitPostBtn').onclick = async () => {
      const type = typeSelect.value;
      const title = document.getElementById('postTitle').value;
      const content = document.getElementById('postContent').value;
      const tags = document.getElementById('postTags').value;
      
      // Для текстовых постов игнорируем медиа
      let finalMediaUrl = null;
      let finalMediaType = null;
      
      if (type !== 'text') {
        finalMediaUrl = uploadedMediaUrl;
        finalMediaType = uploadedMediaType;
      }
      
      // Валидация
      if (type !== 'text' && !finalMediaUrl && !content) {
        showNotification('Добавьте контент или медиафайл');
        return;
      }
      
      if (type === 'text' && !content) {
        showNotification('Добавьте текст поста');
        return;
      }
      
      // Блокируем кнопку на время отправки
      const submitBtn = document.getElementById('submitPostBtn');
      const originalText = submitBtn.innerHTML;
      submitBtn.innerHTML = '⏳ Публикация...';
      submitBtn.disabled = true;
      
      try {
        await API.createPost(type, title, content, finalMediaUrl, finalMediaType, tags);
        modal.style.display = 'none';
        resetPostForm();
        uploadedMediaUrl = null;
        uploadedMediaType = null;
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
  
  const hamburger = document.getElementById('hamburgerBtn');
  const sideMenu = document.getElementById('sideMenu');
  const overlay = document.getElementById('menuOverlay');
  if (hamburger && sideMenu && overlay) hamburger.onclick = () => { 
    sideMenu.classList.toggle('open'); 
    overlay.style.display = 'block';
    hamburger.classList.toggle('active');
  };
  
  overlay.onclick = () => { 
    sideMenu.classList.remove('open'); 
    overlay.style.display = 'none';
    hamburger.classList.remove('active');
  };
  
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
}

function resetPostForm() {
  // Очищаем поля формы
  const titleInput = document.getElementById('postTitle');
  const contentInput = document.getElementById('postContent');
  const tagsInput = document.getElementById('postTags');
  const mediaInput = document.getElementById('postMedia');
  const previewDiv = document.getElementById('uploadPreview');
  const typeSelect = document.getElementById('postType');
  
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

}

async function start() {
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
