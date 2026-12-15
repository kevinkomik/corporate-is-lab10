# Corporate IS — Django + PostgreSQL + DRF

CRM для отдела продаж: Django-проект, подключённый к PostgreSQL (через Docker Compose), с REST API на Django REST Framework.

Модели: `Department` (отделы) и `Employee` (сотрудники), связанные через ForeignKey.

## Стек

- Python 3.12, Django 5.1
- PostgreSQL 16 (Docker Compose)
- Django REST Framework + SimpleJWT
- psycopg2-binary, django-environ, django-debug-toolbar, django-filter, Pillow

## Запуск в Docker

```
cp .env.example .env        # и заполнить SECRET_KEY, пароли
docker compose up -d --build
docker compose exec web python manage.py migrate
docker compose exec web python manage.py createsuperuser
docker compose exec web python manage.py setup_groups
```

Сайт: http://localhost:8000/, admin panel: http://localhost:8000/admin/
Почта (Mailpit): http://localhost:8025

Для разработки (IDE, pre-commit) на хосте:

```
python -m venv venv && source venv/bin/activate
pip install -r requirements/dev.txt
pre-commit install
```

Ветки: `main` — релизы, `develop` — разработка, задачи — `feature/*` от `develop`.

## Тесты и покрытие

```
docker compose exec web python manage.py test --settings=config.settings.test
docker compose exec web coverage run manage.py test --settings=config.settings.test
docker compose exec web coverage report
```

`config/settings/test.py` подменяет хешер паролей на быстрый MD5 — в тестах медленный
PBKDF2 не нужен. Тестовый раннер сам подменяет почту на хранение в памяти, поэтому
Mailpit для тестов не требуется.

**Текущее покрытие: 86 %** (30 тестов). Самый важный слой проверен лучше всего:
`orders/services.py` — 96 %, `orders/models.py` — 96 %, `catalog/models.py` — 98 %.
Не покрыты: `seed_catalog` (0 % — демо-данные), ветки ошибок в `cart/views.py`,
`orders/views.py` и `cart/api.py`, а также `orders/admin.py` (действия менеджера).

Процент покрытия — не цель сам по себе: 100 % строк, выполненных без единой проверки
результата, ничего не гарантируют.

## Ответ на вопрос о счётчике промокода

При отмене заказа `used_count` промокода **не уменьшается**. С точки зрения бизнеса это
скорее правильно: счётчик отражает, сколько раз промокодом **воспользовались**, а не
сколько заказов в итоге доехало. Иначе покупатель мог бы оформлять и отменять заказы
и обходить лимит «2 использования». Если бы лимит считали по фактически оплаченным
заказам, счётчик следовало бы уменьшать в `change_status` при переходе в «Отменён» —
но тогда лимит перестаёт быть защитой от злоупотребления.

## REST API

По умолчанию API закрыт: `DEFAULT_PERMISSION_CLASSES = IsAuthenticated`.
Каталог разрешён явно (`AllowAny`). Анонимный запрос получает **401** (JWT-аутентификация
первая в списке и возвращает `WWW-Authenticate: Bearer`), аутентифицированный без прав — **403**.

| Метод | URL | Действие |
|---|---|---|
| POST | `/api/auth/token/` | получить пару access/refresh по логину и паролю |
| POST | `/api/auth/token/refresh/` | обновить access по refresh |
| GET | `/api/catalog/products/` | каталог (открыт, те же фильтры, что на витрине) |
| GET | `/api/catalog/categories/` | категории (открыт) |
| GET | `/api/cart/` | корзина текущего пользователя |
| POST | `/api/cart/items/` | добавить товар (`{"product": 1, "quantity": 2}`) |
| PATCH | `/api/cart/items/{product_id}/` | изменить количество |
| DELETE | `/api/cart/items/{product_id}/` | убрать товар |
| GET | `/api/orders/` | покупатель — свои заказы, менеджер — все |
| POST | `/api/orders/` | оформить заказ из корзины |
| POST | `/api/orders/{id}/cancel/` | отменить свой новый заказ |
| POST | `/api/orders/{id}/status/` | сменить статус (только менеджер) |
| GET | `/api/employees/` | сотрудники (нужно право `view_employee`) |

Пример цепочки «токен → корзина → заказ»:

```
curl -s -X POST http://localhost:8000/api/auth/token/ \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "<пароль>"}'
```

## Изменение поведения API (лаба №6)

- API для анонимов теперь отвечает **401** вместо **403** (подключена JWT-аутентификация).
- `/api/employees/` требует право `view_employee` — покупателю отдаёт 403
  (`StrictDjangoModelPermissions`, потому что стандартный `DjangoModelPermissions`
  не проверяет чтение).
- Все списки API стали постраничными (`PAGE_SIZE = 20`) ещё в лабе №5.

## Старый раздел (лабы №1–5)

| Метод | URL | Действие |
|---|---|---|
| GET | `/api/employees/` | список сотрудников |
| POST | `/api/employees/` | создать сотрудника |
| GET | `/api/employees/{id}/` | один сотрудник |
| PATCH | `/api/employees/{id}/` | частично обновить |
| DELETE | `/api/employees/{id}/` | удалить |
| GET | `/api/departments/` | список отделов |

Пример создания сотрудника:

```
curl -X POST http://127.0.0.1:8000/api/employees/ \
  -H "Content-Type: application/json" \
  -d '{"full_name": "Иванова Анна", "position": "Менеджер", "hired_at": "2026-09-15", "department": 1}'
```

## Кастомная модель пользователя

Используется собственная модель `accounts.User` (наследует `AbstractUser`), подключённая через `AUTH_USER_MODEL`. К стандартным полям добавлены:

- `phone` — рабочий телефон;
- `employee` — связь OneToOne с карточкой сотрудника (`Employee`), чтобы система знала, под какой учёткой работает сотрудник и из какого он отдела.

### Почему пришлось пересоздать базу

Таблица пользователя — не просто отдельная таблица: на неё ссылаются встроенные приложения (`admin`, `auth`) через внешние ключи. Когда база уже создана со стандартной моделью `auth.User`, таблица `django_admin_log` (журнал действий в админке) уже привязана к `auth_user`. При попытке подключить свою модель пользователя миграция `accounts.0001` должна была бы выполниться раньше миграции `admin.0001`, но та уже применена — Django выдаёт `InconsistentMigrationHistory` и отказывается продолжать. Поэтому кастомную модель пользователя заводят в самом начале проекта, а не после наполнения базы данными.

## Логирование и оптимизация запросов

- Настроен `LOGGING`: создание (INFO) и удаление (WARNING) сотрудника пишутся в консоль. Уровень меняется переменной окружения `LOG_LEVEL` (по умолчанию `INFO`).
- `django-debug-toolbar` подключён только в dev-настройках (`config/settings/dev.py`).
- Устранена проблема N+1 в `/api/employees/`: сериализатор отдаёт `department_name`, и раньше для каждого сотрудника выполнялся отдельный запрос за его отделом.

| | Запросов SQL на `/api/employees/` |
|---|---|
| До исправления (`Employee.objects.all()`) | 14 (1 список + 13 по одному на отдел) |
| После (`select_related("department")`) | 1 (один запрос с JOIN) |

## Идея мини-ИС (итоговый проект)

CRM для отдела продаж: учёт сотрудников, отделов, клиентов и сделок. Уже реализованы отделы (`Department`) и сотрудники (`Employee`) со связью ForeignKey; дальше добавятся клиенты, сделки и аутентификация в API.
