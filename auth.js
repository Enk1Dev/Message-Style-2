const AVATARS = ["🐕", "🐈", "🐁", "🐘", "🦒", "🐧", "🦊", "🐻", "🐼", "🐨", "🐵", "🦄", "🐙", "🦋", "🐳", "🐯", "🦁", "🐸", "🐙"];

// Заполняем сетку аватарок
const avatarsGrid = document.getElementById('avatars-grid');
if (avatarsGrid) {
    AVATARS.forEach(emoji => {
        const div = document.createElement('div');
        div.className = 'avatar-option';
        div.textContent = emoji;
        div.onclick = () => {
            document.querySelectorAll('.avatar-option').forEach(opt => opt.classList.remove('selected'));
            div.classList.add('selected');
            document.getElementById('selected-avatar').value = emoji;
        };
        avatarsGrid.appendChild(div);
    });
    if (avatarsGrid.firstChild) {
        avatarsGrid.firstChild.classList.add('selected');
    }
}

// Переключение табов
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const tab = btn.dataset.tab;
        document.querySelectorAll('.auth-form').forEach(form => form.classList.remove('active'));
        document.getElementById(`${tab}-form`).classList.add('active');
        document.getElementById('error-message').classList.remove('show');
    });
});

// Вход
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    
    if (!username || !password) {
        showError('Введите username и пароль');
        return;
    }
    
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        
        const result = await res.json();
        if (result.success) {
            window.location.href = '/';
        } else {
            // Проверяем, не забанен ли пользователь
            if (result.error.includes('заблокирован')) {
                const bannedMsg = document.getElementById('banned-message');
                const bannedReason = document.getElementById('banned-reason');
                if (bannedMsg && bannedReason) {
                    bannedReason.textContent = result.error;
                    bannedMsg.style.display = 'block';
                    setTimeout(() => {
                        bannedMsg.style.display = 'none';
                    }, 5000);
                }
            }
            showError(result.error);
        }
    } catch(e) {
        showError('Ошибка соединения');
    }
});

// Регистрация
document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const username = document.getElementById('reg-username').value.trim();
    const password = document.getElementById('reg-password').value;
    const email = document.getElementById('reg-email').value.trim();
    const name = document.getElementById('reg-name').value.trim();
    const avatar = document.getElementById('selected-avatar').value;
    
    if (!username || !password || !email || !name) {
        showError('Заполните все поля');
        return;
    }
    
    if (password.length < 3) {
        showError('Пароль должен быть не менее 3 символов');
        return;
    }
    
    const data = { username, password, email, name, avatar };
    
    try {
        const res = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await res.json();
        if (result.success) {
            const loginRes = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const loginResult = await loginRes.json();
            if (loginResult.success) {
                window.location.href = '/';
            } else {
                showError(loginResult.error);
            }
        } else {
            showError(result.error);
        }
    } catch(e) {
        showError('Ошибка соединения');
    }
});

// Вход
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    
    if (!username || !password) {
        showError('Введите username и пароль');
        return;
    }
    
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        
        const result = await res.json();
        if (result.success) {
            window.location.href = '/';
        } else {
            showError(result.error);
        }
    } catch(e) {
        showError('Ошибка соединения');
    }
});

function showError(msg) {
    const errorDiv = document.getElementById('error-message');
    errorDiv.textContent = msg;
    errorDiv.classList.add('show');
    setTimeout(() => errorDiv.classList.remove('show'), 3000);
}