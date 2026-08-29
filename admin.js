const socket = io();
let currentUser = null;
let currentEditingUser = null;

// Тема
const themeToggle = document.getElementById('theme-toggle');
const body = document.body;
const savedTheme = localStorage.getItem('theme') || 'light';
body.classList.add(savedTheme);
if (themeToggle) themeToggle.textContent = savedTheme === 'light' ? '🌙' : '☀️';

if (themeToggle) {
    themeToggle.addEventListener('click', () => {
        const isLight = body.classList.contains('light');
        if (isLight) {
            body.classList.remove('light');
            body.classList.add('dark');
            localStorage.setItem('theme', 'dark');
            themeToggle.textContent = '☀️';
        } else {
            body.classList.remove('dark');
            body.classList.add('light');
            localStorage.setItem('theme', 'light');
            themeToggle.textContent = '🌙';
        }
    });
}

// Навигация
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
        document.getElementById(`${tab}-tab`).classList.add('active');
        
        if (tab === 'dashboard') loadStats();
        if (tab === 'users') loadUsers();
        if (tab === 'messages') loadMessages();
    });
});

// Загрузка текущего админа
async function loadCurrentUser() {
    try {
        const res = await fetch('/api/current_user');
        if (res.ok) {
            currentUser = await res.json();
            const profileDiv = document.getElementById('admin-profile');
            if (profileDiv) {
                profileDiv.innerHTML = `
                    <div class="admin-profile-avatar">${escapeHtml(currentUser.avatar)}</div>
                    <div class="admin-profile-name">${escapeHtml(currentUser.name)}</div>
                    <div class="admin-profile-username">@${escapeHtml(currentUser.username)}</div>
                    ${currentUser.is_verified ? '<div style="color:#3498db; font-size:12px;">✅ Верифицирован</div>' : ''}
                `;
            }
        } else {
            window.location.href = '/';
        }
    } catch(e) {
        console.error('Error loading current user:', e);
    }
}

// Загрузка статистики
async function loadStats() {
    try {
        const res = await fetch('/api/admin/stats');
        const stats = await res.json();
        
        document.getElementById('total-users').textContent = stats.total_users;
        document.getElementById('total-messages').textContent = stats.total_messages;
        document.getElementById('verified-users').textContent = stats.verified_users;
        document.getElementById('banned-users').textContent = stats.banned_users;
        document.getElementById('admins-count').textContent = stats.admins;
        document.getElementById('today-messages').textContent = stats.today_messages;
        
        const topChatters = document.getElementById('top-chatters');
        if (topChatters) {
            topChatters.innerHTML = stats.top_chatters.map((chatter, index) => `
                <div class="top-chatter-item">
                    <span class="top-chatter-name">${index + 1}. ${escapeHtml(chatter.username)}</span>
                    <span class="top-chatter-count">${chatter.count} сообщений</span>
                </div>
            `).join('');
        }
    } catch(e) {
        console.error('Error loading stats:', e);
    }
}

// Загрузка пользователей
async function loadUsers() {
    try {
        const res = await fetch('/api/admin/users');
        const data = await res.json();
        const tbody = document.getElementById('users-table-body');
        
        if (tbody) {
            tbody.innerHTML = data.users.map(user => `
                <tr>
                    <td class="user-avatar-cell">${escapeHtml(user.avatar)}</td>
                    <td>
                        ${escapeHtml(user.name)}
                        ${user.is_verified ? '<span class="verified-badge">✅</span>' : ''}
                        ${user.is_admin ? '<span class="admin-badge">Admin</span>' : ''}
                    </td>
                    <td>@${escapeHtml(user.username)}</td>
                    <td>${escapeHtml(user.email)}</td>
                    <td>
                        ${user.is_banned ? '<span class="banned-badge">🚫 Заблокирован</span>' : '<span style="color:#27ae60;">🟢 Активен</span>'}
                    </td>
                    <td>
                        <div class="action-buttons">
                            <button class="edit-user-btn" onclick="editUser('${escapeHtml(user.username)}')">✏️</button>
                        </div>
                    </td>
                </tr>
            `).join('');
        }
        
        // Поиск
        const searchInput = document.getElementById('user-search');
        if (searchInput) {
            searchInput.oninput = (e) => {
                const search = e.target.value.toLowerCase();
                const rows = tbody.querySelectorAll('tr');
                rows.forEach(row => {
                    const text = row.textContent.toLowerCase();
                    row.style.display = text.includes(search) ? '' : 'none';
                });
            };
        }
    } catch(e) {
        console.error('Error loading users:', e);
    }
}

// Загрузка сообщений для админки
async function loadMessages() {
    try {
        const res = await fetch('/api/messages');
        const data = await res.json();
        const container = document.getElementById('admin-messages');
        
        if (container) {
            container.innerHTML = data.messages.slice(-50).reverse().map(msg => `
                <div class="admin-message-item">
                    <div class="admin-message-header">
                        <span><strong>${escapeHtml(msg.name)}</strong> @${escapeHtml(msg.username)}</span>
                        <span>${escapeHtml(msg.time)}</span>
                    </div>
                    <div class="admin-message-text">
                        ${msg.text ? escapeHtml(msg.text) : '<em>[Файл]</em>'}
                    </div>
                </div>
            `).join('');
        }
    } catch(e) {
        console.error('Error loading messages:', e);
    }
}

// Редактирование пользователя
async function editUser(username) {
    try {
        const res = await fetch('/api/admin/users');
        const data = await res.json();
        currentEditingUser = data.users.find(u => u.username === username);
        
        if (currentEditingUser) {
            document.getElementById('user-edit-info').innerHTML = `
                <div class="user-edit-avatar">${escapeHtml(currentEditingUser.avatar)}</div>
                <div class="user-edit-name">${escapeHtml(currentEditingUser.name)}</div>
                <div class="user-edit-username">@${escapeHtml(currentEditingUser.username)}</div>
                <div style="font-size:12px; color:var(--text-muted-light);">ID: ${currentEditingUser.id}</div>
            `;
            
            document.getElementById('edit-verified').checked = currentEditingUser.is_verified === 1;
            document.getElementById('edit-admin').checked = currentEditingUser.is_admin === 1;
            document.getElementById('edit-banned').checked = currentEditingUser.is_banned === 1;
            document.getElementById('edit-ban-reason').value = currentEditingUser.ban_reason || '';
            
            const banReasonGroup = document.getElementById('ban-reason-group');
            banReasonGroup.style.display = currentEditingUser.is_banned ? 'block' : 'none';
            
            document.getElementById('edit-banned').onchange = (e) => {
                banReasonGroup.style.display = e.target.checked ? 'block' : 'none';
            };
            
            document.getElementById('user-modal').classList.add('active');
        }
    } catch(e) {
        console.error('Error editing user:', e);
    }
}

// Сохранение изменений пользователя
async function saveUserChanges() {
    if (!currentEditingUser) return;
    
    const isVerified = document.getElementById('edit-verified').checked ? 1 : 0;
    const isAdmin = document.getElementById('edit-admin').checked ? 1 : 0;
    const isBanned = document.getElementById('edit-banned').checked ? 1 : 0;
    const banReason = document.getElementById('edit-ban-reason').value;
    
    try {
        // Обновление верификации
        await fetch('/api/admin/set_verified', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: currentEditingUser.username, is_verified: isVerified })
        });
        
        // Обновление админа
        await fetch('/api/admin/set_admin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: currentEditingUser.username, is_admin: isAdmin })
        });
        
        // Обновление бана
        await fetch('/api/admin/set_banned', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                username: currentEditingUser.username, 
                is_banned: isBanned,
                ban_reason: banReason
            })
        });
        
        closeUserModal();
        loadUsers();
        loadStats();
        
        // Показываем уведомление
        alert('Изменения сохранены');
    } catch(e) {
        console.error('Error saving user:', e);
        alert('Ошибка при сохранении');
    }
}

// Очистка всех сообщений
async function clearAllMessages() {
    if (confirm('Вы уверены, что хотите удалить ВСЕ сообщения? Это действие необратимо!')) {
        try {
            const res = await fetch('/api/admin/clear_messages', { method: 'POST' });
            if (res.ok) {
                alert('Все сообщения удалены');
                loadStats();
                loadMessages();
            }
        } catch(e) {
            console.error('Error clearing messages:', e);
        }
    }
}

// Закрытие модального окна
function closeUserModal() {
    document.getElementById('user-modal').classList.remove('active');
    currentEditingUser = null;
}

// Выход
async function logout() {
    await fetch('/api/logout');
    window.location.href = '/';
}

// Socket события
socket.on('user_banned', (data) => {
    if (currentUser && currentUser.username === data.username) {
        alert(`Ваш аккаунт был заблокирован!\nПричина: ${data.reason}`);
        logout();
    }
    loadUsers();
    loadStats();
});

socket.on('new_message', () => {
    if (document.querySelector('.nav-btn[data-tab="messages"]').classList.contains('active')) {
        loadMessages();
    }
});

// Инициализация
async function init() {
    await loadCurrentUser();
    await loadStats();
    loadUsers();
    loadMessages();
    
    // Обновляем статистику каждые 30 секунд
    setInterval(() => {
        if (document.querySelector('.nav-btn[data-tab="dashboard"]').classList.contains('active')) {
            loadStats();
        }
    }, 30000);
}

init();

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}