// client/js/admin.js
let token = null;
let currentUser = null;
let activeTab = 'users';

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
  
  getStats() {
    return this.request('/admin/stats');
  },
  
  getUsers() {
    return this.request('/admin/users');
  },
  
  getInvites() {
    return this.request('/admin/invites');
  },
  
  getPosts() {
    return this.request('/admin/posts');
  },
  
  verifyUser(userId) {
    return this.request(`/admin/users/${userId}/verify`, { method: 'PUT' });
  },
  
  unverifyUser(userId) {
    return this.request(`/admin/users/${userId}/unverify`, { method: 'PUT' });
  },
  
  changeRole(userId, role) {
    return this.request(`/admin/users/${userId}/role`, { method: 'PUT', body: JSON.stringify({ role }) });
  },
  
  deleteUser(userId) {
    return this.request(`/admin/users/${userId}`, { method: 'DELETE' });
  },
  
  createInvite() {
    return this.request('/admin/invites', { method: 'POST' });
  },
  
  deleteInvite(code) {
    return this.request(`/admin/invites/${encodeURIComponent(code)}`, { method: 'DELETE' });
  },
  
  deletePost(postId) {
    return this.request(`/admin/posts/${postId}`, { method: 'DELETE' });
  },
  
  checkAdmin() {
    return this.request('/admin/check');
  }
};

function formatDate(timestamp) {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  return `${date.getDate()}.${date.getMonth()+1}.${date.getFullYear()}`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>]/g, m => m === '&' ? '&amp;' : m === '<' ? '&lt;' : '&gt;');
}

async function renderLogin() {
  const container = document.getElementById('adminApp');
  container.innerHTML = `
    <div class="login-prompt">
      <div class="login-card">
        <h2>Вход в админ-панель</h2>
        <input type="email" id="adminEmail" placeholder="Email">
        <input type="password" id="adminPassword" placeholder="Пароль">
        <button id="adminLoginBtn" class="btn-primary" style="width:100%">Войти</button>
        <div id="loginError" class="error-message"></div>
      </div>
    </div>
  `;
  
  document.getElementById('adminLoginBtn').onclick = async () => {
    const email = document.getElementById('adminEmail').value;
    const password = document.getElementById('adminPassword').value;
    
    try {
      const result = await API.login(email, password);
      token = result.token;
      currentUser = result.user;
      
      // Проверяем, админ ли пользователь
      const adminCheck = await API.checkAdmin();
      if (!adminCheck.isAdmin) {
        throw new Error('У вас нет прав администратора');
      }
      
      localStorage.setItem('adminToken', token);
      renderAdminPanel();
    } catch (error) {
      document.getElementById('loginError').innerText = error.message;
    }
  };
}

async function renderAdminPanel() {
  const container = document.getElementById('adminApp');
  
  // Загружаем данные
  const [stats, users, invites, posts] = await Promise.all([
    API.getStats(),
    API.getUsers(),
    API.getInvites(),
    API.getPosts()
  ]);
  
  container.innerHTML = `
    <div class="admin-container">
      <div class="admin-header">
        <h1>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
            <path d="M12 11l4-2-4-2-4 2 4 2zm0 0v4"/>
          </svg>
          Админ-панель
        </h1>
        <a href="/" class="admin-back-link">← Вернуться в сообщество</a>
      </div>
      
      <div class="admin-stats">
        <div class="stat-card"><div class="stat-number">${stats.totalUsers}</div><div class="stat-label">Пользователей</div></div>
        <div class="stat-card"><div class="stat-number">${stats.verifiedUsers}</div><div class="stat-label">Верифицированы</div></div>
        <div class="stat-card"><div class="stat-number">${stats.totalPosts}</div><div class="stat-label">Постов</div></div>
        <div class="stat-card"><div class="stat-number">${stats.totalInvites}</div><div class="stat-label">Инвайтов</div></div>
      </div>
      
      <div class="admin-tabs">
        <button class="tab-btn ${activeTab === 'users' ? 'active' : ''}" data-tab="users">👥 Пользователи</button>
        <button class="tab-btn ${activeTab === 'invites' ? 'active' : ''}" data-tab="invites">📨 Инвайты</button>
        <button class="tab-btn ${activeTab === 'posts' ? 'active' : ''}" data-tab="posts">📝 Посты</button>
      </div>
      
      <div id="tabContent"></div>
    </div>
  `;
  
  // Переключение вкладок
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.onclick = () => {
      activeTab = btn.dataset.tab;
      renderAdminPanel();
    };
  });
  
  // Рендер содержимого вкладки
  const content = document.getElementById('tabContent');
  if (activeTab === 'users') renderUsersTable(content, users);
  else if (activeTab === 'invites') renderInvitesTable(content, invites);
  else if (activeTab === 'posts') renderPostsTable(content, posts);
}

function renderUsersTable(container, users) {
  container.innerHTML = `
    <div class="admin-table">
      <table>
        <thead>
          <tr><th>Пользователь</th><th>Email</th><th>Роль</th><th>Статус</th><th>Действия</th></tr>
        </thead>
        <tbody>
          ${users.map(user => `
            <tr>
              <td><strong>${escapeHtml(user.name)}</strong><br><small>⭐ ${user.rating || 0}</small></td>
              <td>${escapeHtml(user.email)}</td>
              <td><span class="badge-admin">${user.role === 'admin' ? 'Админ' : 'Участник'}</span></td>
              <td><span class="${user.verified ? 'badge-verified' : 'badge-unverified'}">${user.verified ? 'Верифицирован' : 'Не верифицирован'}</span></td>
              <td class="user-actions">
                ${!user.verified ? `<button class="btn-icon btn-verify" data-user-id="${user.id}">Верифицировать</button>` : 
                                   `<button class="btn-icon btn-unverify" data-user-id="${user.id}">Снять</button>`}
                ${user.role !== 'admin' ? 
                  `<button class="btn-icon btn-make-admin" data-user-id="${user.id}">Сделать админом</button>` : 
                  `<button class="btn-icon btn-remove-admin" data-user-id="${user.id}">Убрать админа</button>`}
                <button class="btn-icon btn-delete" data-user-id="${user.id}">Удалить</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
  
  // Обработчики
  attachUserHandlers(container);
}

function attachUserHandlers(container) {
  container.querySelectorAll('.btn-verify').forEach(btn => {
    btn.onclick = async () => {
      await API.verifyUser(btn.dataset.userId);
      renderAdminPanel();
    };
  });
  
  container.querySelectorAll('.btn-unverify').forEach(btn => {
    btn.onclick = async () => {
      await API.unverifyUser(btn.dataset.userId);
      renderAdminPanel();
    };
  });
  
  container.querySelectorAll('.btn-make-admin').forEach(btn => {
    btn.onclick = async () => {
      await API.changeRole(btn.dataset.userId, 'admin');
      renderAdminPanel();
    };
  });
  
  container.querySelectorAll('.btn-remove-admin').forEach(btn => {
    btn.onclick = async () => {
      await API.changeRole(btn.dataset.userId, 'member');
      renderAdminPanel();
    };
  });
  
  container.querySelectorAll('.btn-delete').forEach(btn => {
    btn.onclick = async () => {
      if (confirm('Удалить пользователя?')) {
        await API.deleteUser(btn.dataset.userId);
        renderAdminPanel();
      }
    };
  });
}

function renderInvitesTable(container, invites) {
  container.innerHTML = `
    <button class="create-invite-btn" id="createInviteBtn">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 5v14M5 12h14"/>
      </svg>
      Создать инвайт
    </button>
    <div class="admin-table">
      </table>
        <thead><tr><th>Код</th><th>Создатель</th><th>Использован</th><th>Действия</th></tr></thead>
        <tbody>
          ${invites.map(inv => `
            <tr>
              <td><code class="invite-code">${escapeHtml(inv.code)}</code></td>
              <td>${escapeHtml(inv.created_by_name || inv.created_by)}</td>
              <td>${inv.used_by ? `${escapeHtml(inv.used_by_name)} (${formatDate(inv.used_at)})` : '—'}</td>
              <td><button class="btn-icon btn-delete delete-invite" data-code="${escapeHtml(inv.code)}">Удалить</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
  
  document.getElementById('createInviteBtn').onclick = async () => {
    const result = await API.createInvite();
    alert(`Инвайт создан: ${result.code}`);
    renderAdminPanel();
  };
  
  container.querySelectorAll('.delete-invite').forEach(btn => {
    btn.onclick = async () => {
      if (confirm('Удалить инвайт?')) {
        await API.deleteInvite(btn.dataset.code);
        renderAdminPanel();
      }
    };
  });
}

function renderPostsTable(container, posts) {
  container.innerHTML = `
    <div class="admin-table">
      <table>
        <thead><tr><th>Автор</th><th>Заголовок</th><th>Дата</th><th>Действия</th></tr></thead>
        <tbody>
          ${posts.map(post => `
            <tr>
              <td>${escapeHtml(post.author_name)}</td>
              <td>${escapeHtml(post.title || 'Без заголовка')}</td>
              <td>${formatDate(post.created_at)}</td>
              <td><button class="btn-icon btn-delete delete-post" data-post-id="${post.id}">Удалить</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
  
  container.querySelectorAll('.delete-post').forEach(btn => {
    btn.onclick = async () => {
      if (confirm('Удалить пост?')) {
        await API.deletePost(btn.dataset.postId);
        renderAdminPanel();
      }
    };
  });
}

async function init() {
  const savedToken = localStorage.getItem('adminToken');
  if (savedToken) {
    token = savedToken;
    try {
      await API.checkAdmin();
      renderAdminPanel();
      return;
    } catch (error) {
      localStorage.removeItem('adminToken');
    }
  }
  renderLogin();
}

init();
