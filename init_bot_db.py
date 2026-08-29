# init_bot_db.py - Добавление бота в базу данных

import sqlite3
import hashlib

def add_bot_to_db():
    conn = sqlite3.connect('messenger.db')
    c = conn.cursor()
    
    # Проверяем, есть ли уже бот
    c.execute('SELECT * FROM users WHERE username = ?', ('стильбот',))
    bot = c.fetchone()
    
    if not bot:
        # Создаем бота в БД
        bot_password = hashlib.sha256('bot_password'.encode()).hexdigest()
        c.execute('''INSERT INTO users (username, password, email, name, avatar, is_admin, is_verified, is_banned) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)''',
                  ('стильбот', bot_password, 'bot@messenger.com', 'СтильБот', '🤖', 0, 1, 0))
        print("✅ Бот добавлен в базу данных!")
    else:
        print("🤖 Бот уже существует в базе данных!")
    
    conn.commit()
    conn.close()

if __name__ == '__main__':
    add_bot_to_db()