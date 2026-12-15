from .base import *  # noqa: F401,F403

# Настоящий хешер паролей специально медленный. В тестах это лишние минуты
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Задачи Celery выполняются синхронно, в том же процессе: брокер в тестах не нужен
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = False
