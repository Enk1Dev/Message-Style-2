const socket = io();
let currentUser = null;
let typingTimeout = null;

// Режим чата
let currentChatMode = 'public';
let currentChatPartner = null;
let currentChatPartnerName = '';
let currentChatPartnerAvatar = '';
let currentChatPartnerVerified = false;

// Для файлов и голоса
let pendingFileData = null;
let pendingFileType = null;
let pendingFileName = null;
let pendingVoiceDuration = 0;

// Эмодзи
const emojis = [
    "😀", "😃", "😄", "😁", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉",
    "😌", "😍", "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😝", "😜", "🤪",
    "🤨", "🧐", "🤓", "😎", "🤩", "🥳", "😏", "😒", "😞", "😔", "😟", "😕",
    "🙁", "☹️", "😣", "😖", "😫", "😩", "🥺", "😢", "😭", "😤", "😠", "😡",
    "🤬", "🤯", "😳", "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗", "🤔",
    "🤭", "🤫", "🤥", "😶", "😐", "😑", "😬", "🙄", "😯", "😦", "😧", "😮",
    "😲", "🥱", "😴", "🤤", "😪", "😵", "🤐", "🥴", "🤢", "🤮", "🤧", "😷",
    "🤒", "🤕", "🤑", "🤠", "😈", "👿", "👹", "👺", "🤡", "💩", "👻", "💀",
    "☠️", "👽", "👾", "🤖", "🎃", "😺", "😸", "😹", "😻", "😼", "😽", "🙀",
    "😿", "😾", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔",
    "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "🎉", "✨", "⭐", "🌟",
    "💫", "🔥", "💧", "❄️", "🌈", "☀️", "☁️", "⚡", "🍕", "🍔", "🍟", "🎵",
    "🎶", "💻", "📱", "❤️‍🔥", "👍", "👎", "👏", "🙌", "🤝", "✌️", "🤞", "🤟",
    "🤘", "👌", "👈", "👉", "👆", "👇", "☝️", "✋", "🖐️", "🖖", "💪", "🦵",
    "🦶", "👀", "👂", "🦻", "👃", "🧠", "🦷", "🦴", "👶", "🧒", "👦", "👧",
    "🧑", "👨", "👩", "🧔", "👴", "👵", "🙏", "💅", "💍", "💄", "👑", "🎒"
];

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

// Эмодзи панель
const emojiBtn = document.getElementById('emoji-btn');
const emojiPicker = document.getElementById('emoji-picker');
const emojiList = document.querySelector('.emoji-list');
if (emojiList) {
    emojis.forEach(emoji => {
        const span = document.createElement('span');
        span.textContent = emoji;
        span.style.cursor = 'pointer';
        span.style.fontSize = '24px';
        span.style.padding = '5px';
        span.onclick = () => {
            document.getElementById('message-input').value += emoji;
            emojiPicker.style.display = 'none';
            document.getElementById('message-input').focus();
        };
        emojiList.appendChild(span);
    });
}
if (emojiBtn) {
    emojiBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        emojiPicker.style.display = emojiPicker.style.display === 'none' ? 'flex' : 'none';
    });
}
document.addEventListener('click', (e) => {
    if (emojiPicker && emojiBtn && !emojiBtn.contains(e.target) && !emojiPicker.contains(e.target)) {
        emojiPicker.style.display = 'none';
    }
});

// Прикрепление файлов
const attachBtn = document.getElementById('attach-btn');
const fileInput = document.getElementById('file-input');
if (attachBtn) {
    attachBtn.addEventListener('click', () => fileInput.click());
}
if (fileInput) {
    fileInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        for (const file of files) {
            if (file.size > 50 * 1024 * 1024) {
                alert('Файл слишком большой (макс 50MB)');
                continue;
            }
            const reader = new FileReader();
            reader.onload = (event) => {
                pendingFileData = event.target.result.split(',')[1];
                pendingFileType = file.type;
                pendingFileName = file.name;
                sendMessage();
            };
            reader.readAsDataURL(file);
        }
        fileInput.value = '';
    });
}

// ========== ГОЛОСОВЫЕ СООБЩЕНИЯ ==========
let mediaRecorder = null;
let audioChunks = [];
let recordingStartTime = null;
let recordingTimer = null;
let audioStream = null;
const voiceBtn = document.getElementById('voice-btn');
const voiceModal = document.getElementById('voice-modal');
const voiceTimer = document.getElementById('voice-timer');
const voiceCancel = document.getElementById('voice-cancel');
const voiceSend = document.getElementById('voice-send');

async function startRecording() {
    try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(audioStream);
        audioChunks = [];
        mediaRecorder.ondataavailable = (event) => audioChunks.push(event.data);
        mediaRecorder.start(100);
        recordingStartTime = Date.now();
        let seconds = 0;
        recordingTimer = setInterval(() => {
            seconds++;
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            voiceTimer.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
            if (seconds >= 60) stopRecording();
        }, 1000);
        return true;
    } catch (error) {
        alert('Не удалось получить доступ к микрофону');
        return false;
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        clearInterval(recordingTimer);
        if (audioStream) audioStream.getTracks().forEach(track => track.stop());
    }
}

function cancelRecording() {
    voiceModal.classList.remove('active');
    voiceBtn.classList.remove('recording');
    voiceBtn.textContent = '🎤';
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        clearInterval(recordingTimer);
        if (audioStream) audioStream.getTracks().forEach(track => track.stop());
    }
    audioChunks = [];
}

function sendVoiceMessage() {
    if (audioChunks.length === 0) return;
    const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
    const duration = Math.floor((Date.now() - recordingStartTime) / 1000);
    const reader = new FileReader();
    reader.onloadend = () => {
        pendingFileData = reader.result.split(',')[1];
        pendingFileType = 'audio/webm';
        pendingFileName = `voice_${Date.now()}.webm`;
        pendingVoiceDuration = duration;
        sendMessage();
        voiceModal.classList.remove('active');
        voiceBtn.classList.remove('recording');
        voiceBtn.textContent = '🎤';
        audioChunks = [];
        pendingVoiceDuration = 0;
    };
    reader.readAsDataURL(audioBlob);
}

if (voiceBtn) voiceBtn.onclick = () => voiceModal.classList.add('active');
if (voiceCancel) voiceCancel.onclick = cancelRecording;
if (voiceSend) {
    voiceSend.onclick = async () => {
        await startRecording();
        voiceSend.disabled = true;
        voiceCancel.textContent = 'Остановить';
        voiceCancel.onclick = () => {
            stopRecording();
            voiceSend.disabled = false;
            voiceCancel.textContent = 'Отмена';
            voiceCancel.onclick = cancelRecording;
            setTimeout(() => {
                if (audioChunks.length > 0) sendVoiceMessage();
                else cancelRecording();
            }, 100);
        };
    };
}

// ========== ОСНОВНЫЕ ФУНКЦИИ ==========
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function scrollToBottom() {
    const area = document.getElementById('messages-area');
    if (area) area.scrollTop = area.scrollHeight;
}

async function logout() {
    await fetch('/api/logout');
    window.location.href = '/';
}

// ========== ПУБЛИЧНЫЙ ЧАТ ==========
function addMessageToChat(message) {
    const messagesArea = document.getElementById('messages-area');
    if (!messagesArea) return;
    const welcome = messagesArea.querySelector('.welcome-message');
    if (welcome) welcome.remove();
    const isOwn = currentUser && message.username === currentUser.username;
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'message-own' : 'message-other'}`;
    let content = '';
    if (message.text && message.text.trim()) {
        content += `<div class="message-bubble">${escapeHtml(message.text)}</div>`;
    }
    if (message.file_data && message.file_type && message.file_type.startsWith('audio/')) {
        const audioId = `audio_${Date.now()}_${Math.random()}`;
        const duration = message.voice_duration || 5;
        const minutes = Math.floor(duration / 60);
        const seconds = duration % 60;
        const durationText = `${minutes}:${seconds.toString().padStart(2, '0')}`;
        content += `
            <div class="message-voice" data-audio-id="${audioId}">
                <button class="voice-play-btn" onclick="toggleVoicePlayback('${audioId}')">▶️</button>
                <div class="voice-info">
                    <div class="voice-duration">${durationText}</div>
                    <div class="voice-progress-bar">
                        <div class="voice-progress" id="progress_${audioId}"></div>
                    </div>
                </div>
                <audio id="${audioId}" src="data:${message.file_type};base64,${message.file_data}" preload="auto"></audio>
            </div>
        `;
    } else if (message.file_data && !message.file_type?.startsWith('audio/')) {
        const fileData = `data:${message.file_type};base64,${message.file_data}`;
        if (message.file_type && message.file_type.startsWith('image/')) {
            content += `<img class="message-image" src="${fileData}" alt="image" onclick="window.open('${fileData}')">`;
        } else if (message.file_type && message.file_type.startsWith('video/')) {
            content += `<video class="message-video" controls><source src="${fileData}" type="${message.file_type}"></video>`;
        } else {
            const fileIcon = message.file_type && message.file_type.includes('pdf') ? '📄' : '📎';
            content += `<div class="message-file"><a href="${fileData}" download="${escapeHtml(message.file_name)}">${fileIcon} ${escapeHtml(message.file_name)}</a></div>`;
        }
    }
    const verifiedBadge = message.is_verified ? '<span class="verified-badge">✅</span>' : '';
    messageDiv.innerHTML = `
        <div class="message-avatar">${escapeHtml(message.avatar)}</div>
        <div class="message-content">
            <div class="message-header">
                <span class="message-name">${escapeHtml(message.name)}${verifiedBadge}</span>
                <span class="message-time">${escapeHtml(message.time)}</span>
            </div>
            ${content}
        </div>
    `;
    messagesArea.appendChild(messageDiv);
    scrollToBottom();
}

async function loadMessages() {
    if (currentChatMode !== 'public') return;
    try {
        const res = await fetch('/api/messages');
        const data = await res.json();
        const messagesArea = document.getElementById('messages-area');
        if (messagesArea) {
            messagesArea.innerHTML = '';
            if (data.messages.length === 0) {
                messagesArea.innerHTML = `<div class="welcome-message"><span>💬</span><p>Добро пожаловать в Style Messenger!</p><p style="font-size:12px;">Напишите первое сообщение...</p></div>`;
            } else {
                data.messages.forEach(msg => addMessageToChat(msg));
            }
            scrollToBottom();
        }
    } catch(e) { console.error(e); }
}

function sendPublicMessage() {
    const input = document.getElementById('message-input');
    const text = input.value.trim();
    if (!text && !pendingFileData) return;
    if (currentUser && currentUser.is_banned) {
        alert('Вы заблокированы');
        return;
    }
    socket.emit('send_message', {
        text: text,
        file_data: pendingFileData || null,
        file_type: pendingFileType || null,
        file_name: pendingFileName || null,
        voice_duration: pendingVoiceDuration || 0
    });
    input.value = '';
    pendingFileData = null;
    pendingFileType = null;
    pendingFileName = null;
    pendingVoiceDuration = 0;
}

// ========== ПРИВАТНЫЙ ЧАТ ==========
async function openPrivateChat(username, name, avatar, isVerified = false) {
    if (username === currentUser.username) {
        alert('Нельзя начать чат с самим собой');
        return;
    }
    currentChatMode = 'private';
    currentChatPartner = username;
    currentChatPartnerName = name;
    currentChatPartnerAvatar = avatar;
    currentChatPartnerVerified = isVerified;
    
    let headerDiv = document.getElementById('chat-header');
    if (!headerDiv) {
        const messagesArea = document.getElementById('messages-area');
        headerDiv = document.createElement('div');
        headerDiv.id = 'chat-header';
        headerDiv.className = 'chat-header';
        messagesArea.parentNode.insertBefore(headerDiv, messagesArea);
    }
    headerDiv.innerHTML = `
        <div class="chat-header-content">
            <button class="back-to-public" id="back-to-public">← Назад в общий чат</button>
            <div class="private-chat-info">
                <span class="private-avatar">${escapeHtml(avatar)}</span>
                <span class="private-name">${escapeHtml(name)}${isVerified ? ' ✅' : ''}</span>
                <span class="private-username">@${escapeHtml(username)}</span>
            </div>
        </div>
    `;
    document.getElementById('back-to-public')?.addEventListener('click', switchToPublicChat);
    
    const messagesArea = document.getElementById('messages-area');
    messagesArea.innerHTML = '';
    await loadPrivateMessages();
    await markConversationRead(username);
    await loadUsers();
}

function switchToPublicChat() {
    currentChatMode = 'public';
    currentChatPartner = null;
    const headerDiv = document.getElementById('chat-header');
    if (headerDiv) headerDiv.remove();
    loadMessages();
}

async function loadPrivateMessages() {
    if (!currentChatPartner) return;
    try {
        const res = await fetch(`/api/private/conversation/${encodeURIComponent(currentChatPartner)}`);
        const data = await res.json();
        const messagesArea = document.getElementById('messages-area');
        if (messagesArea) {
            messagesArea.innerHTML = '';
            if (data.messages.length === 0) {
                messagesArea.innerHTML = `<div class="welcome-message">💬 Напишите первое сообщение в приватный чат с ${escapeHtml(currentChatPartnerName)}</div>`;
            } else {
                data.messages.forEach(msg => addPrivateMessageToChat(msg));
            }
            scrollToBottom();
        }
    } catch(e) { console.error(e); }
}

function addPrivateMessageToChat(message) {
    const messagesArea = document.getElementById('messages-area');
    if (!messagesArea) return;
    const isOwn = message.from_username === currentUser.username;
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'message-own' : 'message-other'}`;
    let content = '';
    if (message.text && message.text.trim()) {
        content += `<div class="message-bubble">${escapeHtml(message.text)}</div>`;
    }
    if (message.file_data && message.file_type && message.file_type.startsWith('audio/')) {
        const audioId = `audio_${Date.now()}_${Math.random()}`;
        const duration = message.voice_duration || 5;
        const minutes = Math.floor(duration / 60);
        const seconds = duration % 60;
        const durationText = `${minutes}:${seconds.toString().padStart(2, '0')}`;
        content += `
            <div class="message-voice" data-audio-id="${audioId}">
                <button class="voice-play-btn" onclick="toggleVoicePlayback('${audioId}')">▶️</button>
                <div class="voice-info">
                    <div class="voice-duration">${durationText}</div>
                    <div class="voice-progress-bar">
                        <div class="voice-progress" id="progress_${audioId}"></div>
                    </div>
                </div>
                <audio id="${audioId}" src="data:${message.file_type};base64,${message.file_data}" preload="auto"></audio>
            </div>
        `;
    } else if (message.file_data && !message.file_type?.startsWith('audio/')) {
        const fileData = `data:${message.file_type};base64,${message.file_data}`;
        if (message.file_type && message.file_type.startsWith('image/')) {
            content += `<img class="message-image" src="${fileData}" alt="image" onclick="window.open('${fileData}')">`;
        } else if (message.file_type && message.file_type.startsWith('video/')) {
            content += `<video class="message-video" controls><source src="${fileData}" type="${message.file_type}"></video>`;
        } else {
            const fileIcon = message.file_type && message.file_type.includes('pdf') ? '📄' : '📎';
            content += `<div class="message-file"><a href="${fileData}" download="${escapeHtml(message.file_name)}">${fileIcon} ${escapeHtml(message.file_name)}</a></div>`;
        }
    }
    const verifiedBadge = message.is_verified ? '<span class="verified-badge">✅</span>' : '';
    const senderName = isOwn ? currentUser.name : (message.name || message.from_username);
    const senderAvatar = isOwn ? currentUser.avatar : (message.avatar || '🐕');
    messageDiv.innerHTML = `
        <div class="message-avatar">${escapeHtml(senderAvatar)}</div>
        <div class="message-content">
            <div class="message-header">
                <span class="message-name">${escapeHtml(senderName)}${verifiedBadge}</span>
                <span class="message-time">${escapeHtml(message.time)}</span>
            </div>
            ${content}
        </div>
    `;
    messagesArea.appendChild(messageDiv);
    scrollToBottom();
}

async function sendPrivateMessage() {
    const input = document.getElementById('message-input');
    const text = input.value.trim();
    if (!text && !pendingFileData) return;
    if (currentUser && currentUser.is_banned) {
        alert('Вы заблокированы');
        return;
    }
    try {
        const payload = {
            to: currentChatPartner,
            text: text,
            file_data: pendingFileData || null,
            file_type: pendingFileType || null,
            file_name: pendingFileName || null,
            voice_duration: pendingVoiceDuration || 0
        };
        const res = await fetch('/api/private/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            input.value = '';
            const tempMsg = {
                from_username: currentUser.username,
                to_username: currentChatPartner,
                text: text,
                file_data: payload.file_data,
                file_type: payload.file_type,
                file_name: payload.file_name,
                time: new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}),
                voice_duration: payload.voice_duration,
                name: currentUser.name,
                avatar: currentUser.avatar,
                is_verified: currentUser.is_verified
            };
            addPrivateMessageToChat(tempMsg);
            pendingFileData = null;
            pendingFileType = null;
            pendingFileName = null;
            pendingVoiceDuration = 0;
        } else {
            console.error('Send private failed');
        }
    } catch(e) { console.error(e); }
}

async function markConversationRead(otherUser) {
    await fetch(`/api/private/conversation/${encodeURIComponent(otherUser)}`);
}

// ========== ОБЩИЕ ФУНКЦИИ ==========
function sendMessage() {
    if (currentChatMode === 'private') sendPrivateMessage();
    else sendPublicMessage();
}

async function loadUsers() {
    try {
        const [usersRes, chatsRes] = await Promise.all([
            fetch('/api/users'),
            fetch('/api/private/chats')
        ]);
        const usersData = await usersRes.json();
        const chatsData = await chatsRes.json();
        const unreadMap = new Map();
        chatsData.chats.forEach(chat => {
            if (chat.unread > 0) unreadMap.set(chat.username, chat.unread);
        });
        const allUsersList = document.getElementById('all-users-list');
        if (allUsersList) {
            allUsersList.innerHTML = '';
            usersData.users.forEach(user => {
                if (currentUser && user.username === currentUser.username) return;
                const verifiedBadge = user.is_verified ? '<span style="color:#3498db; margin-left:4px;">✅</span>' : '';
                const unreadBadge = unreadMap.has(user.username) ? '<span class="unread-badge">🔵</span>' : '';
                const userDiv = document.createElement('div');
                userDiv.className = 'user-item';
                userDiv.onclick = () => openPrivateChat(user.username, user.name, user.avatar, user.is_verified);
                userDiv.innerHTML = `
                    <div class="user-avatar">${escapeHtml(user.avatar)}</div>
                    <div class="user-info">
                        <div class="user-name">${escapeHtml(user.name)}${verifiedBadge} ${unreadBadge}</div>
                        <div class="user-username">@${escapeHtml(user.username)}</div>
                    </div>
                `;
                allUsersList.appendChild(userDiv);
            });
        }
        const onlineRes = await fetch('/api/online');
        const onlineData = await onlineRes.json();
        const onlineList = document.getElementById('online-users-list');
        if (onlineList) {
            onlineList.innerHTML = '';
            onlineData.online.forEach(user => {
                if (currentUser && user.username === currentUser.username) return;
                const verifiedBadge = user.is_verified ? '<span style="color:#3498db; margin-left:4px;">✅</span>' : '';
                const unreadBadge = unreadMap.has(user.username) ? '<span class="unread-badge">🔵</span>' : '';
                const userDiv = document.createElement('div');
                userDiv.className = 'user-item';
                userDiv.onclick = () => openPrivateChat(user.username, user.name, user.avatar, user.is_verified);
                userDiv.innerHTML = `
                    <div class="user-avatar">${escapeHtml(user.avatar)}</div>
                    <div class="user-info">
                        <div class="user-name">${escapeHtml(user.name)}${verifiedBadge} <span class="online-badge"></span> ${unreadBadge}</div>
                        <div class="user-username">@${escapeHtml(user.username)}</div>
                    </div>
                `;
                onlineList.appendChild(userDiv);
            });
        }
    } catch(e) { console.error(e); }
}

function updateOnlineUsers(onlineUsers) {
    const onlineList = document.getElementById('online-users-list');
    const onlineCount = document.getElementById('online-count');
    if (onlineCount) onlineCount.textContent = onlineUsers.length;
    if (!onlineList) return;
    onlineList.innerHTML = '';
    onlineUsers.forEach(user => {
        if (currentUser && user.username === currentUser.username) return;
        const verifiedBadge = user.is_verified ? '<span style="color:#3498db;">✅</span>' : '';
        const userDiv = document.createElement('div');
        userDiv.className = 'user-item';
        userDiv.onclick = () => openPrivateChat(user.username, user.name, user.avatar, user.is_verified);
        userDiv.innerHTML = `
            <div class="user-avatar">${escapeHtml(user.avatar)}</div>
            <div class="user-info">
                <div class="user-name">${escapeHtml(user.name)}${verifiedBadge} <span class="online-badge"></span></div>
                <div class="user-username">@${escapeHtml(user.username)}</div>
            </div>
        `;
        onlineList.appendChild(userDiv);
    });
}

async function loadCurrentUser() {
    try {
        const res = await fetch('/api/current_user');
        if (res.ok) {
            currentUser = await res.json();
            const profileDiv = document.getElementById('user-profile');
            if (profileDiv) {
                profileDiv.innerHTML = `
                    <div class="user-profile-avatar">${escapeHtml(currentUser.avatar)}</div>
                    <div class="user-profile-name">${escapeHtml(currentUser.name)}</div>
                    <div class="user-profile-username">@${escapeHtml(currentUser.username)}</div>
                `;
            }
        }
    } catch(e) { console.error(e); }
}

// ========== ГОЛОСОВОЙ ПЛЕЙЕР ==========
window.currentAudio = null;
window.currentProgressInterval = null;
window.toggleVoicePlayback = function(audioId) {
    const audio = document.getElementById(audioId);
    const playBtn = document.querySelector(`[data-audio-id="${audioId}"] .voice-play-btn`);
    if (!audio || !playBtn) return;
    if (window.currentAudio && window.currentAudio !== audio) {
        window.currentAudio.pause();
        window.currentAudio.currentTime = 0;
        const oldBtn = document.querySelector(`[data-audio-id="${window.currentAudio.id}"] .voice-play-btn`);
        if (oldBtn) oldBtn.textContent = '▶️';
        if (window.currentProgressInterval) clearInterval(window.currentProgressInterval);
    }
    if (audio.paused) {
        audio.play();
        playBtn.textContent = '⏸️';
        window.currentAudio = audio;
        const progressBar = document.getElementById(`progress_${audioId}`);
        if (progressBar) {
            window.currentProgressInterval = setInterval(() => {
                if (!audio.paused) {
                    const progress = (audio.currentTime / audio.duration) * 100;
                    progressBar.style.width = `${progress}%`;
                }
                if (audio.ended) {
                    playBtn.textContent = '▶️';
                    progressBar.style.width = '0%';
                    clearInterval(window.currentProgressInterval);
                    window.currentProgressInterval = null;
                    window.currentAudio = null;
                }
            }, 100);
        }
    } else {
        audio.pause();
        playBtn.textContent = '▶️';
        if (window.currentProgressInterval) clearInterval(window.currentProgressInterval);
        window.currentAudio = null;
    }
    audio.onended = () => {
        playBtn.textContent = '▶️';
        const progressBar = document.getElementById(`progress_${audioId}`);
        if (progressBar) progressBar.style.width = '0%';
        if (window.currentProgressInterval) clearInterval(window.currentProgressInterval);
        window.currentAudio = null;
    };
};

// ========== SOCKET EVENTS ==========
socket.on('connect', () => console.log('Connected'));
socket.on('new_message', (message) => {
    if (currentChatMode === 'public') addMessageToChat(message);
});
socket.on('new_private_message', (data) => {
    if (currentChatMode === 'private' && currentChatPartner === data.from) {
        const enrichedMsg = {
            from_username: data.from,
            to_username: data.to,
            text: data.text,
            file_data: data.file_data,
            file_type: data.file_type,
            file_name: data.file_name,
            time: data.time,
            voice_duration: data.voice_duration,
            name: data.from === currentUser.username ? currentUser.name : currentChatPartnerName,
            avatar: data.from === currentUser.username ? currentUser.avatar : currentChatPartnerAvatar,
            is_verified: currentChatPartnerVerified
        };
        addPrivateMessageToChat(enrichedMsg);
        markConversationRead(data.from);
    } else {
        loadUsers();
        if (Notification.permission === 'granted') {
            new Notification(`Новое сообщение от ${data.from}`, { body: data.text || 'Голосовое/файл' });
        } else if (Notification.permission !== 'denied') {
            Notification.requestPermission();
        }
    }
});
socket.on('user_online', () => loadUsers());
socket.on('user_offline', () => loadUsers());
socket.on('online_list', (data) => updateOnlineUsers(data.users));
socket.on('user_typing', (data) => {
    const indicator = document.getElementById('typing-indicator');
    if (indicator) {
        if (data.is_typing) indicator.innerHTML = `✏️ ${escapeHtml(data.name)} печатает...`;
        else indicator.innerHTML = '';
    }
});
socket.on('user_banned', (data) => {
    if (currentUser && currentUser.username === data.username) {
        alert(`Ваш аккаунт заблокирован!\nПричина: ${data.reason}`);
        logout();
    }
});

// ========== UI EVENT LISTENERS ==========
const sendBtn = document.getElementById('send-btn');
const messageInput = document.getElementById('message-input');
if (sendBtn) sendBtn.addEventListener('click', sendMessage);
if (messageInput) {
    messageInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') sendMessage(); });
    messageInput.addEventListener('input', () => {
        socket.emit('user_typing', { is_typing: true });
        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(() => socket.emit('user_typing', { is_typing: false }), 1000);
    });
}

// Мобильное меню
const mobileMenuBtn = document.getElementById('mobile-menu-btn');
const mobileOverlay = document.getElementById('mobile-overlay');
const sidebar = document.getElementById('sidebar');
if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
        sidebar?.classList.toggle('open');
        mobileOverlay?.classList.toggle('show');
    });
}
if (mobileOverlay) {
    mobileOverlay.addEventListener('click', () => {
        sidebar?.classList.remove('open');
        mobileOverlay.classList.remove('show');
    });
}

// Инициализация
async function init() {
    await loadCurrentUser();
    await loadMessages();
    await loadUsers();
    const onlineRes = await fetch('/api/online');
    const onlineData = await onlineRes.json();
    updateOnlineUsers(onlineData.online);
}
init();