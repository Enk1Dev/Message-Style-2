from flask import Flask, send_file, request, session, jsonify
from flask_socketio import SocketIO, emit
import hashlib
import secrets
from datetime import datetime
import sqlite3
import os
import base64
import threading

app = Flask(__name__)
app.secret_key = secrets.token_hex(16)
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

os.makedirs('uploads', exist_ok=True)

def init_db():
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        email TEXT NOT NULL,
        name TEXT NOT NULL,
        avatar TEXT DEFAULT '🐕',
        is_admin INTEGER DEFAULT 0,
        is_verified INTEGER DEFAULT 0,
        is_banned INTEGER DEFAULT 0,
        ban_reason TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')
    
    c.execute('''CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        text TEXT,
        file_data TEXT,
        file_type TEXT,
        file_name TEXT,
        time TEXT NOT NULL,
        voice_duration INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')
    
    c.execute('''CREATE TABLE IF NOT EXISTS private_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        from_username TEXT NOT NULL,
        to_username TEXT NOT NULL,
        text TEXT,
        file_data TEXT,
        file_type TEXT,
        file_name TEXT,
        time TEXT NOT NULL,
        voice_duration INTEGER DEFAULT 0,
        is_read INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')
    
    for col in ['is_admin', 'is_verified', 'is_banned', 'ban_reason']:
        try:
            c.execute(f'ALTER TABLE users ADD COLUMN {col} INTEGER DEFAULT 0')
        except: pass
    try:
        c.execute('ALTER TABLE users ADD COLUMN ban_reason TEXT DEFAULT ""')
    except: pass
    try:
        c.execute('ALTER TABLE messages ADD COLUMN voice_duration INTEGER DEFAULT 0')
    except: pass
    
    c.execute('SELECT * FROM users WHERE username = ?', ('admin',))
    if not c.fetchone():
        c.execute('''INSERT INTO users (username, password, email, name, avatar, is_admin, is_verified) 
                     VALUES (?, ?, ?, ?, ?, ?, ?)''',
                  ('admin', hashlib.sha256('admin123'.encode()).hexdigest(), 
                   'admin@messenger.com', 'Администратор', '👑', 1, 1))
    conn.commit()
    conn.close()

init_db()

online_users = {}
bot_instance = None

def get_user(username):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('SELECT username, password, email, name, avatar, is_admin, is_verified, is_banned, ban_reason FROM users WHERE username = ?', (username,))
    user = c.fetchone()
    conn.close()
    if user:
        return {
            'username': user[0], 'password': user[1], 'email': user[2], 'name': user[3],
            'avatar': user[4], 'is_admin': user[5], 'is_verified': user[6],
            'is_banned': user[7], 'ban_reason': user[8]
        }
    return None

def create_user(username, password, email, name, avatar):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    try:
        c.execute('INSERT INTO users (username, password, email, name, avatar) VALUES (?, ?, ?, ?, ?)',
                  (username, password, email, name, avatar))
        conn.commit()
        conn.close()
        return True
    except:
        conn.close()
        return False

def save_message(username, name, avatar, text, file_data, file_type, file_name, time, voice_duration=None):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('''INSERT INTO messages (username, name, avatar, text, file_data, file_type, file_name, time, voice_duration) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)''',
              (username, name, avatar, text, file_data, file_type, file_name, time, voice_duration or 0))
    conn.commit()
    conn.close()

def save_private_message(from_user, to_user, text, file_data, file_type, file_name, time, voice_duration=0):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('''INSERT INTO private_messages (from_username, to_username, text, file_data, file_type, file_name, time, voice_duration)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)''',
              (from_user, to_user, text, file_data, file_type, file_name, time, voice_duration))
    conn.commit()
    conn.close()

def get_private_messages(user1, user2, limit=100):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('''SELECT from_username, to_username, text, file_data, file_type, file_name, time, voice_duration, created_at
                 FROM private_messages 
                 WHERE (from_username = ? AND to_username = ?) OR (from_username = ? AND to_username = ?)
                 ORDER BY created_at ASC LIMIT ?''',
              (user1, user2, user2, user1, limit))
    rows = c.fetchall()
    conn.close()
    return [{
        'from_username': r[0], 'to_username': r[1], 'text': r[2],
        'file_data': r[3], 'file_type': r[4], 'file_name': r[5],
        'time': r[6], 'voice_duration': r[7], 'created_at': r[8]
    } for r in rows]

def get_user_conversations(username):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('''SELECT DISTINCT 
                   CASE WHEN from_username = ? THEN to_username ELSE from_username END as other_user,
                   MAX(created_at) as last_time
                 FROM private_messages
                 WHERE from_username = ? OR to_username = ?
                 GROUP BY other_user
                 ORDER BY last_time DESC''', (username, username, username))
    convs = c.fetchall()
    result = []
    for other, _ in convs:
        c.execute('''SELECT text, file_data, file_type, from_username, time, is_read
                     FROM private_messages
                     WHERE (from_username = ? AND to_username = ?) OR (from_username = ? AND to_username = ?)
                     ORDER BY created_at DESC LIMIT 1''', (username, other, other, username))
        last = c.fetchone()
        unread = 0
        if last and last[3] != username:
            c.execute('SELECT COUNT(*) FROM private_messages WHERE from_username = ? AND to_username = ? AND is_read = 0', (other, username))
            unread = c.fetchone()[0]
        result.append({
            'username': other,
            'last_message': last[0] if last and last[0] else ('[Файл]' if last and last[1] else ''),
            'last_time': last[4] if last else '',
            'unread': unread
        })
    conn.close()
    return result

def mark_conversation_read(current_user, other_user):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('UPDATE private_messages SET is_read = 1 WHERE from_username = ? AND to_username = ?', (other_user, current_user))
    conn.commit()
    conn.close()

def get_messages(limit=100):
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('SELECT username, name, avatar, text, file_data, file_type, file_name, time, voice_duration FROM messages ORDER BY id DESC LIMIT ?', (limit,))
    messages = c.fetchall()
    conn.close()
    result = []
    for m in messages:
        user = get_user(m[0])
        is_verified = user['is_verified'] if user else 0
        is_banned = user['is_banned'] if user else 0
        avatar = '🚫' if is_banned else m[2]
        result.append({
            'username': m[0], 'name': m[1], 'avatar': avatar, 'text': m[3],
            'file_data': m[4], 'file_type': m[5], 'file_name': m[6], 'time': m[7],
            'voice_duration': m[8] if len(m) > 8 else 0,
            'is_verified': is_verified, 'is_banned': is_banned
        })
    return list(reversed(result))

def get_all_users():
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('SELECT id, username, name, avatar, is_admin, is_verified, is_banned, ban_reason, created_at, email FROM users ORDER BY name')
    users = c.fetchall()
    conn.close()
    user_list = [{
        'id': u[0], 'username': u[1], 'name': u[2], 'avatar': '🚫' if u[6] else u[3],
        'is_admin': u[4], 'is_verified': u[5], 'is_banned': u[6], 'ban_reason': u[7],
        'created_at': u[8], 'email': u[9]
    } for u in users]
    if not any(u['username'] == 'стильбот' for u in user_list):
        user_list.append({
            'id': 999999, 'username': 'стильбот', 'name': 'СтильБот', 'avatar': '🤖',
            'is_admin': 0, 'is_verified': 1, 'is_banned': 0, 'ban_reason': '',
            'created_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S'), 'email': 'bot@messenger.com'
        })
    return user_list

def get_stats():
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('SELECT COUNT(*) FROM users'); total_users = c.fetchone()[0]
    c.execute('SELECT COUNT(*) FROM messages'); total_messages = c.fetchone()[0]
    c.execute('SELECT COUNT(*) FROM users WHERE is_banned = 1'); banned_users = c.fetchone()[0]
    c.execute('SELECT COUNT(*) FROM users WHERE is_verified = 1'); verified_users = c.fetchone()[0]
    c.execute('SELECT COUNT(*) FROM users WHERE is_admin = 1'); admins = c.fetchone()[0]
    c.execute('SELECT COUNT(*) FROM messages WHERE date(created_at) = date("now")'); today_messages = c.fetchone()[0]
    c.execute('SELECT username, COUNT(*) as msg_count FROM messages GROUP BY username ORDER BY msg_count DESC LIMIT 5')
    top_chatters = c.fetchall()
    conn.close()
    return {
        'total_users': total_users, 'total_messages': total_messages, 'banned_users': banned_users,
        'verified_users': verified_users, 'admins': admins, 'today_messages': today_messages,
        'top_chatters': [{'username': t[0], 'count': t[1]} for t in top_chatters]
    }

# ------------------ Routes ------------------
@app.route('/')
def home():
    if 'username' in session:
        user = get_user(session['username'])
        if user and user['is_admin']:
            return send_file('admin.html')
        return send_file('index.html')
    return send_file('auth.html')

@app.route('/style.css')
@app.route('/auth.css')
@app.route('/script.js')
@app.route('/auth.js')
@app.route('/admin.css')
@app.route('/admin.js')
def serve_static():
    return send_file(request.path[1:])

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    password = hashlib.sha256(data.get('password').encode()).hexdigest()
    email = data.get('email')
    name = data.get('name')
    avatar = data.get('avatar', '🐕')
    if get_user(username):
        return jsonify({'success': False, 'error': 'Пользователь уже существует'})
    if create_user(username, password, email, name, avatar):
        return jsonify({'success': True})
    return jsonify({'success': False, 'error': 'Ошибка при создании'})

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = hashlib.sha256(data.get('password').encode()).hexdigest()
    user = get_user(username)
    if not user:
        return jsonify({'success': False, 'error': 'Пользователь не найден'})
    if user['password'] != password:
        return jsonify({'success': False, 'error': 'Неверный пароль'})
    if user['is_banned']:
        return jsonify({'success': False, 'error': f'Ваш аккаунт заблокирован. Причина: {user["ban_reason"]}'})
    session['username'] = username
    session['name'] = user['name']
    session['avatar'] = user['avatar']
    session['is_admin'] = user['is_admin']
    session['is_verified'] = user['is_verified']
    return jsonify({'success': True, 'username': username, 'name': user['name'], 'avatar': user['avatar'],
                    'is_admin': user['is_admin'], 'is_verified': user['is_verified']})

@app.route('/api/logout')
def logout():
    username = session.get('username')
    if username and username in online_users:
        del online_users[username]
        emit('user_offline', {'username': username}, broadcast=True, namespace='/')
    session.clear()
    return jsonify({'success': True})

@app.route('/api/messages')
def get_messages_api():
    return jsonify({'messages': get_messages(100)})

@app.route('/api/users')
def get_users_api():
    return jsonify({'users': get_all_users()})

@app.route('/api/online')
def get_online():
    return jsonify({'online': list(online_users.values())})

@app.route('/api/current_user')
def get_current_user():
    if 'username' in session:
        user = get_user(session['username'])
        return jsonify({
            'username': session['username'],
            'name': session.get('name', session['username']),
            'avatar': '🚫' if user and user['is_banned'] else session.get('avatar', '🐕'),
            'is_admin': session.get('is_admin', False),
            'is_verified': session.get('is_verified', False),
            'is_banned': user['is_banned'] if user else False
        })
    return jsonify({'error': 'Not logged in'}, 401)

# Admin routes (unchanged, but ensure they work)
@app.route('/api/admin/stats')
def admin_stats():
    if 'username' not in session: return jsonify({'error': 'Unauthorized'}, 401)
    user = get_user(session['username'])
    if not user or not user['is_admin']: return jsonify({'error': 'Forbidden'}, 403)
    return jsonify(get_stats())

@app.route('/api/admin/users')
def admin_users():
    if 'username' not in session: return jsonify({'error': 'Unauthorized'}, 401)
    user = get_user(session['username'])
    if not user or not user['is_admin']: return jsonify({'error': 'Forbidden'}, 403)
    return jsonify({'users': get_all_users()})

@app.route('/api/admin/set_verified', methods=['POST'])
def admin_set_verified():
    if 'username' not in session: return jsonify({'error': 'Unauthorized'}, 401)
    admin = get_user(session['username'])
    if not admin or not admin['is_admin']: return jsonify({'error': 'Forbidden'}, 403)
    data = request.json
    username = data.get('username')
    is_verified = data.get('is_verified', 0)
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('UPDATE users SET is_verified = ? WHERE username = ?', (is_verified, username))
    conn.commit()
    conn.close()
    if username in online_users:
        online_users[username]['is_verified'] = is_verified
    return jsonify({'success': True})

@app.route('/api/admin/set_banned', methods=['POST'])
def admin_set_banned():
    if 'username' not in session: return jsonify({'error': 'Unauthorized'}, 401)
    admin = get_user(session['username'])
    if not admin or not admin['is_admin']: return jsonify({'error': 'Forbidden'}, 403)
    data = request.json
    username = data.get('username')
    is_banned = data.get('is_banned', 0)
    ban_reason = data.get('ban_reason', '')
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('UPDATE users SET is_banned = ?, ban_reason = ? WHERE username = ?', (is_banned, ban_reason, username))
    conn.commit()
    conn.close()
    if is_banned and username in online_users:
        del online_users[username]
        emit('user_banned', {'username': username, 'reason': ban_reason}, broadcast=True, namespace='/')
    if username in online_users:
        online_users[username]['is_banned'] = is_banned
        online_users[username]['avatar'] = '🚫' if is_banned else online_users[username].get('original_avatar', '🐕')
    return jsonify({'success': True})

@app.route('/api/admin/set_admin', methods=['POST'])
def admin_set_admin():
    if 'username' not in session: return jsonify({'error': 'Unauthorized'}, 401)
    admin = get_user(session['username'])
    if not admin or not admin['is_admin']: return jsonify({'error': 'Forbidden'}, 403)
    data = request.json
    username = data.get('username')
    is_admin = data.get('is_admin', 0)
    if username == session['username']:
        return jsonify({'success': False, 'error': 'Нельзя изменить свой статус администратора'})
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('UPDATE users SET is_admin = ? WHERE username = ?', (is_admin, username))
    conn.commit()
    conn.close()
    if username in online_users:
        online_users[username]['is_admin'] = is_admin
    return jsonify({'success': True})

@app.route('/api/admin/clear_messages', methods=['POST'])
def admin_clear_messages():
    if 'username' not in session: return jsonify({'error': 'Unauthorized'}, 401)
    user = get_user(session['username'])
    if not user or not user['is_admin']: return jsonify({'error': 'Forbidden'}, 403)
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    c.execute('DELETE FROM messages')
    conn.commit()
    conn.close()
    return jsonify({'success': True})

# ------------------ Private messages API ------------------
@app.route('/api/private/send', methods=['POST'])
def private_send():
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}, 401)
    data = request.json
    to_user = data.get('to')
    text = data.get('text', '')
    file_data = data.get('file_data')
    file_type = data.get('file_type')
    file_name = data.get('file_name')
    voice_duration = data.get('voice_duration', 0)
    from_user = session['username']
    if from_user == to_user:
        return jsonify({'error': 'Нельзя отправить сообщение самому себе'})
    user = get_user(from_user)
    if user and user['is_banned']:
        return jsonify({'error': 'Вы заблокированы'})
    time_str = datetime.now().strftime('%H:%M')
    save_private_message(from_user, to_user, text, file_data, file_type, file_name, time_str, voice_duration)
    if to_user in online_users:
        socketio.emit('new_private_message', {
            'from': from_user, 'to': to_user, 'text': text,
            'file_data': file_data, 'file_type': file_type,
            'file_name': file_name, 'time': time_str,
            'voice_duration': voice_duration
        }, namespace='/')
    if to_user == 'стильбот' and bot_instance:
        bot_instance.respond_to_private_message(from_user, text)
    return jsonify({'success': True})

@app.route('/api/private/conversation/<username>')
def private_conversation(username):
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}, 401)
    current = session['username']
    messages = get_private_messages(current, username)
    mark_conversation_read(current, username)
    enriched = []
    for msg in messages:
        sender_info = get_user(msg['from_username'])
        enriched.append({
            'from_username': msg['from_username'], 'to_username': msg['to_username'],
            'text': msg['text'], 'file_data': msg['file_data'], 'file_type': msg['file_type'],
            'file_name': msg['file_name'], 'time': msg['time'], 'voice_duration': msg['voice_duration'],
            'name': sender_info['name'] if sender_info else msg['from_username'],
            'avatar': sender_info['avatar'] if sender_info else '🐕',
            'is_verified': sender_info['is_verified'] if sender_info else 0
        })
    return jsonify({'messages': enriched})

@app.route('/api/private/chats')
def private_chats():
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}, 401)
    current = session['username']
    convs = get_user_conversations(current)
    for conv in convs:
        user = get_user(conv['username'])
        if user:
            conv['name'] = user['name']
            conv['avatar'] = user['avatar']
            conv['is_verified'] = user['is_verified']
        else:
            conv['name'] = conv['username']
            conv['avatar'] = '👤'
            conv['is_verified'] = 0
    return jsonify({'chats': convs})

# ------------------ Socket.IO ------------------
@socketio.on('connect')
def handle_connect():
    if 'username' in session:
        username = session['username']
        user = get_user(username)
        if user and user['is_banned']:
            return False
        online_users[username] = {
            'username': username, 'name': session.get('name', username),
            'avatar': session.get('avatar', '🐕'), 'is_admin': session.get('is_admin', False),
            'is_verified': session.get('is_verified', False), 'is_banned': False
        }
        emit('user_online', online_users[username], broadcast=True, namespace='/')
        emit('online_list', {'users': list(online_users.values())}, namespace='/')

@socketio.on('disconnect')
def handle_disconnect():
    if 'username' in session:
        username = session['username']
        if username in online_users:
            del online_users[username]
            emit('user_offline', {'username': username}, broadcast=True, namespace='/')

@socketio.on('send_message')
def handle_message(data):
    username = session.get('username')
    if not username: return
    user = get_user(username)
    if not user or user['is_banned']: return
    avatar = '🚫' if user['is_banned'] else user['avatar']
    voice_duration = data.get('voice_duration')
    message = {
        'username': username, 'name': user['name'], 'avatar': avatar,
        'text': data.get('text', ''), 'file_data': data.get('file_data'),
        'file_type': data.get('file_type'), 'file_name': data.get('file_name'),
        'time': datetime.now().strftime('%H:%M'), 'voice_duration': voice_duration,
        'is_verified': user['is_verified'], 'is_banned': user['is_banned']
    }
    save_message(username, user['name'], avatar, message['text'], message['file_data'],
                 message['file_type'], message['file_name'], message['time'], voice_duration)
    emit('new_message', message, broadcast=True, namespace='/')

@socketio.on('user_typing')
def handle_typing(data):
    username = session.get('username')
    if username:
        user = get_user(username)
        if user and not user['is_banned']:
            emit('user_typing', {
                'username': username, 'name': session.get('name', username),
                'is_typing': data['is_typing']
            }, broadcast=True, namespace='/', include_self=False)

# ------------------ Bot initialization ------------------
from bot import init_bot
bot_instance = init_bot(socketio, app)

if __name__ == '__main__':
    socketio.run(app, debug=True, port=5000, allow_unsafe_werkzeug=True)