# bot_commands.py - Расширенные команды для бота

import random
import datetime
import requests
import json

# Дополнительные функции для бота
class BotExtensions:
    
    @staticmethod
    def get_random_fact():
        """Случайный интересный факт"""
        facts = [
            "🐱 Кошки спят 70% своей жизни!",
            "🐝 Пчелы могут узнавать человеческие лица!",
            "🌊 Океаны покрывают 71% поверхности Земли, но мы исследовали только 5%!",
            "💡 Человеческий мозг генерирует достаточно электричества, чтобы зажечь лампочку!",
            "🦒 Жирафы спят всего 30 минут в день!",
            "🍕 Самая дорогая пицца в мире стоит $12,000!",
            "🎵 Пение улучшает иммунитет!",
            "📱 Люди проводят в среднем 6 лет жизни в соцсетях!"
        ]
        return random.choice(facts)
    
    @staticmethod
    def get_motivation():
        """Мотивационная цитата"""
        quotes = [
            "💪 Не бойся ошибаться - бойся повторять ошибки!",
            "✨ Ты способен на большее, чем думаешь!",
            "🌟 Каждый день - это новая возможность!",
            "🚀 Верь в себя и у тебя всё получится!",
            "💎 Ты уникален и неповторим!",
            "🎯 Маленькие шаги ведут к большим целям!"
        ]
        return random.choice(quotes)
    
    @staticmethod
    def get_weather_mock(city="твоём городе"):
        """Заглушка для погоды (можно подключить реальное API)"""
        weather_types = ["солнечно ☀️", "облачно ☁️", "дождливо 🌧️", "снежно ❄️"]
        temps = ["+25°C", "+20°C", "+15°C", "+10°C", "+5°C"]
        return f"В {city} сейчас {random.choice(weather_types)}, температура {random.choice(temps)}"
    
    @staticmethod
    def calculate(expression):
        """Простой калькулятор"""
        try:
            # Удаляем опасные символы
            allowed = set("0123456789+-*/(). ")
            clean = ''.join(c for c in expression if c in allowed)
            result = eval(clean)
            return f"🧮 Результат: {result}"
        except:
            return "❌ Не могу вычислить. Используй числа и операции +, -, *, /"
    
    @staticmethod
    def get_advice():
        """Полезный совет"""
        advices = [
            "💡 Пей больше воды - это полезно для здоровья!",
            "💤 Спи не менее 7-8 часов для хорошего самочувствия!",
            "📚 Читай книги - они расширяют кругозор!",
            "🏃 Делай зарядку по утрам - это бодрит!",
            "😊 Улыбайся чаще - это улучшает настроение!"
        ]
        return random.choice(advices)

# Расширяем словарь команд
extended_commands = {
    "/fact": lambda: BotExtensions.get_random_fact(),
    "/motivate": lambda: BotExtensions.get_motivation(),
    "/advice": lambda: BotExtensions.get_advice(),
    "/calc": lambda expr=None: BotExtensions.calculate(expr) if expr else "Используй: /calc 2+2",
    "/weather": lambda city=None: BotExtensions.get_weather_mock(city or "твоём городе")
}