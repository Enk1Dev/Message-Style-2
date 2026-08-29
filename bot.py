# bot.py - Исправленная логика бота СтильБот

import threading
import time
from datetime import datetime
import random
from bot_answers import get_bot_response, bot_qa, special_commands

class StyleBot:
    def __init__(self, socketio_instance, app_instance):
        self.socketio = socketio_instance
        self.app = app_instance
        self.bot_username = "стильбот"
        self.bot_name = "СтильБот"
        self.bot_avatar = "🤖"
        self.is_typing = False
        self.typing_delay = random.uniform(1, 3)  # Задержка перед ответом
        
    def send_message(self, text, reply_to=None):
        """
        Отправить сообщение от имени бота
        """
        message_data = {
            'username': self.bot_username,
            'name': self.bot_name,
            'avatar': self.bot_avatar,
            'text': text,
            'file_data': None,
            'file_type': None,
            'file_name': None,
            'time': datetime.now().strftime('%H:%M'),
            'is_verified': True,  # Бот верифицирован
            'is_banned': False
        }
        
        # Имитация набора текста
        def send_with_typing():
            try:
                # Симулируем набор текста
                self.socketio.emit('user_typing', {
                    'username': self.bot_username,
                    'name': self.bot_name,
                    'is_typing': True
                }, to=None, namespace='/')
                
                # Задержка перед отправкой
                time.sleep(self.typing_delay)
                
                # Отправляем сообщение
                self.socketio.emit('new_message', message_data, namespace='/')
                
                # Отключаем индикатор набора
                self.socketio.emit('user_typing', {
                    'username': self.bot_username,
                    'name': self.bot_name,
                    'is_typing': False
                }, to=None, namespace='/')
            except Exception as e:
                print(f"Error in bot send_with_typing: {e}")
                # Если ошибка, отправляем без индикатора набора
                try:
                    self.socketio.emit('new_message', message_data, namespace='/')
                except:
                    pass
        
        # Запускаем в отдельном потоке, чтобы не блокировать основное приложение
        thread = threading.Thread(target=send_with_typing)
        thread.daemon = True
        thread.start()
        
        return message_data
    
    def handle_mention(self, message_text, user_message):
        """
        Обработка упоминания бота (@стильбот)
        """
        # Убираем упоминание из текста
        clean_text = message_text.lower().replace(f"@{self.bot_username}", "").strip()
        
        if not clean_text:
            # Если просто упомянули без текста
            response = f"Привет! Я {self.bot_name} 🤖 Чем могу помочь? Напиши @{self.bot_username} [вопрос] или используй команды:\n"
            for cmd in special_commands.keys():
                if cmd in ["/time", "/date", "/help", "/about", "/joke"]:
                    response += f"{cmd}\n"
            return response
        
        # Получаем ответ на вопрос
        return get_bot_response(clean_text)
    
    def handle_private_message(self, message_text):
        """
        Обработка личных сообщений боту
        """
        return get_bot_response(message_text)
    
    def should_respond(self, message_text, username):
        """
        Проверка, должен ли бот ответить на сообщение
        """
        # Не отвечаем на свои сообщения
        if username == self.bot_username:
            return False
        
        message_lower = message_text.lower()
        
        # Отвечаем если:
        # 1. Упомянули бота
        if f"@{self.bot_username}" in message_lower:
            return True
        
        # 2. Спросили у бота (с вопросительным знаком и обращением)
        if "?" in message_lower and any(word in message_lower for word in ["бот", "стильбот", self.bot_username]):
            return True
        
        # 3. Приветствие в начале сообщения
        if any(greeting in message_lower for greeting in ["привет бот", "здарова бот", "hello бот"]):
            return True
        
        # 4. Команды
        if message_lower.startswith("/"):
            return True
        
        return False
    
    def respond_to_message(self, message_text, username):
        """
        Основной метод для ответа на сообщения
        """
        try:
            message_lower = message_text.lower() if message_text else ""
            
            # Если упомянули бота
            if f"@{self.bot_username}" in message_lower:
                response = self.handle_mention(message_text, None)
                self.send_message(response)
                return True
            
            # Обычный ответ
            if self.should_respond(message_text, username):
                response = get_bot_response(message_text)
                self.send_message(response)
                return True
            
            return False
        except Exception as e:
            print(f"Error in bot respond_to_message: {e}")
            return False

# Создаем глобальный экземпляр бота
bot_instance = None

def init_bot(socketio_instance, app_instance):
    global bot_instance
    bot_instance = StyleBot(socketio_instance, app_instance)
    
    # Отправляем приветственное сообщение при запуске
    def send_welcome():
        try:
            time.sleep(2)  # Ждём 2 секунды после запуска
            bot_instance.send_message("🤖 СтильБот онлайн! Я здесь, чтобы помочь и поддержать беседу! Напишите @стильбот [вопрос] или используйте команды: /help")
        except Exception as e:
            print(f"Error sending welcome message: {e}")
    
    welcome_thread = threading.Thread(target=send_welcome)
    welcome_thread.daemon = True
    welcome_thread.start()
    
    return bot_instance

def get_bot():
    return bot_instance