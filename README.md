# Corporate IS — интернет-магазин на Django

Интернет-магазин (витрина) и CRM в одном проекте: каталог с полнотекстовым поиском,
корзина, заказы с промокодами, личный кабинет, панель менеджера и REST API с JWT.
Внутренняя часть — отделы и сотрудники (`employees`), учётные записи (`accounts`).

Запускается в двух режимах: **окружение разработки** (`docker-compose.yml`) и
**прод-подобный стенд** (`docker-compose.prod.yml`: gunicorn + nginx + HTTPS).

## Стек

- Python 3.12, Django 5.1
- PostgreSQL 16 (Docker Compose)
- Django REST Framework + SimpleJWT
- Celery + Redis (фоновые письма)
- gunicorn, nginx
- psycopg2-binary, django-environ, django-debug-toolbar, django-filter, Pillow

## Запуск окружения разработки

```
cp .env.example .env        # и заполнить SECRET_KEY, пароли
docker compose up -d --build
docker compose exec web python manage.py migrate
docker compose exec web python manage.py seed_catalog --images
docker compose exec web python manage.py setup_groups
docker compose exec web python manage.py createsuperuser
```

Сайт: http://127.0.0.1:8000/, admin panel: http://127.0.0.1:8000/admin/
Почта (Mailpit): http://localhost:8025

> Используйте `127.0.0.1`, а не `localhost`: стенд (см. ниже) отдаёт заголовок HSTS
> на имя `localhost`, и браузер минуту будет открывать его только по HTTPS.

Для разработки (IDE, pre-commit) на хосте:

```
python -m venv venv && source venv/bin/activate
pip install -r requirements/dev.txt
pre-commit install
```

## Запуск прод-подобного стенда

Стенд — это отдельный набор контейнеров (`name: shop-prod`) со своей базой, статикой и
media. Наружу открыты только 80 и 443 у nginx; база и приложение доступны лишь внутри
docker-сети.

```
cp .env.prod.example .env.prod      # заполнить SECRET_KEY и пароли
mkdir -p nginx/certs                # сертификата в репозитории нет — он секрет
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout nginx/certs/localhost.key -out nginx/certs/localhost.crt \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod exec web python manage.py seed_catalog --images
docker compose -f docker-compose.prod.yml --env-file .env.prod exec web python manage.py setup_groups
docker compose -f docker-compose.prod.yml --env-file .env.prod exec web python manage.py createsuperuser
```

Стенд: https://localhost/ (сертификат самоподписанный — браузер предупредит),
проверка живости: https://localhost/healthz/, почта: http://localhost:8026

Полезные команды:

```
docker compose -f docker-compose.prod.yml --env-file .env.prod ps -a
docker compose -f docker-compose.prod.yml --env-file .env.prod exec web python manage.py check --deploy
docker compose -f docker-compose.prod.yml --env-file .env.prod exec web python -c "import debug_toolbar"   # ModuleNotFoundError
docker compose -f docker-compose.prod.yml --env-file .env.prod logs web --tail 20
```

Откат на предыдущую версию. С версии 1.2.0 инфраструктура версионируется вместе с кодом:
у сервиса `nginx` собственный образ `shop-nginx:<версия>`, поэтому одной смены `APP_VERSION`
недостаточно — нужен и compose-файл той версии:

```
git checkout v1.1.0
APP_VERSION=1.1.0 docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
curl -sk https://localhost/healthz/          # 1.1.0
```

Обратно — так же, по тегу:

```
git checkout v1.2.0
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-build
```

Если образа нужной версии на компьютере нет, вместо `--no-build` нужен `--build`.

Почему нельзя откатиться одной переменной: compose-файл от 1.2.0 ищет `shop-nginx:1.1.0`,
которого никогда не было. Compose не отказывается целиком — контейнер `web` он уже
пересоздаёт на `shop-web:1.1.0`, а `nginx` создать не может:

```
Container shop-prod-nginx-1  Error response from daemon: No such image: shop-nginx:1.1.0
```

Стенд остаётся в промежуточном состоянии: старый nginx удалён, сайт отвечает
`502 Bad Gateway`. Возврат — `up -d --no-build` без переопределения версии.

Второе условие безопасного отката — миграции: если новая версия изменила схему базы
несовместимо со старым кодом, откат кода без отката базы сломает сайт. В 1.2.0 миграций нет.

Резервная копия и восстановление:

```
mkdir backups
docker compose -f docker-compose.prod.yml --env-file .env.prod exec db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/shop.dump'
docker compose -f docker-compose.prod.yml --env-file .env.prod cp db:/tmp/shop.dump backups/shop.dump
docker compose -f docker-compose.prod.yml --env-file .env.prod cp backups/shop.dump db:/tmp/restore.dump
docker compose -f docker-compose.prod.yml --env-file .env.prod exec db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists /tmp/restore.dump'
```

## Фронтенд на стенде

На стенде nginx отдаёт собранный React на всех адресах, кроме `/api/`, `/admin/`,
`/healthz/`, `/static/` и `/media/`. Витрина на шаблонах Django на стенде больше не
открывается — интерфейс покупателя теперь React. Адреса совпадают с прежними (`/cart`,
`/orders/5`), поэтому ссылки в письмах о заказе ведут на страницы SPA.

У релиза два образа одной версии: `shop-web:<версия>` (Django) и `shop-nginx:<версия>`
(nginx + сборка React + конфигурация). Откат через `APP_VERSION` откатывает обе половины сразу.

`frontend/Dockerfile` — многоэтапная сборка: на `node:24-slim` выполняется `npm ci` и
`npm run build`, в итоговый образ на `nginx:1.29-alpine` копируется только `dist`.
Конфигурация nginx лежит внутри образа — версия конфигурации совпадает с версией фронтенда.
Свой список исключений — `frontend/Dockerfile.dockerignore`: корневой `.dockerignore`
исключает `frontend/` целиком (он для образа Django).

```
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker images | grep shop-          # shop-web и shop-nginx одной версии
```

### Кэширование и заголовки безопасности

| Что | Заголовок | Почему |
|---|---|---|
| `/assets/*` (с хешем в имени) | `Cache-Control: public, max-age=31536000, immutable` | файл с таким именем не изменится никогда; несуществующий файл отдаёт честный 404, а не `index.html` |
| `index.html` и адреса SPA | `Cache-Control: no-cache` | иначе после релиза браузер возьмёт старую страницу со ссылками на удалённые файлы |

Заголовки безопасности (`Content-Security-Policy`, `X-Frame-Options: DENY`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy`) заданы **только у SPA**: у проксируемых
ответов Django свои, и дублирования нет. CSP — `default-src 'self'` без `unsafe-inline`
и `unsafe-eval`.

Строгая CSP сразу нашла библиотеку, которая выполняет код из строк: Zod 4 проверяет,
можно ли компилировать схемы через `new Function`. Ослаблять CSP не нужно —
в `frontend/src/lib/zod.ts` стоит `z.config({ jitless: true })`, и все схемы импортируют `z`
оттуда. Настройка вынесена в отдельный модуль, иначе Zod попал бы в основной файл
и разбиение кода потеряло бы смысл.

### Разбиение кода

| | До | После |
|---|---|---|
| основной файл | 518.01 kB (gzip 160.27) | 382.73 kB (gzip 120.35) |
| Zod + React Hook Form | в основном файле | `zod-*.js` (124 kB) + `ReviewForm-*.js`, только со страницами форм |
| раздел менеджера | отдельный файл | отдельный файл |

Ленивыми стали маршруты входа, регистрации, оформления, кабинета, заказа и менеджера, а также
форма отзыва. Каталог и карточка товара остались в основном файле: это первое, что видит любой
посетитель, и задерживать их загрузку отдельным файлом не нужно.

Замер: `ANALYZE=1 npm run build` (пишет `dist/stats.html` и `dist/stats.json`), затем
`npm run analyze:bundle` — печатает модули основного файла по размеру. Три самых больших:
`react-dom` (517 kB), `react-router` (175 kB суммарно), `react` (16 kB) — это каркас, без него
не работает ничего, поэтому дальше дробить нечего; реальный выигрыш дали формы и раздел менеджера.

### Предзагрузка ленивых страниц

`src/lib/prefetch.ts` заранее загружает код страницы при наведении или фокусе на ссылке
(«Войти», «Оформить заказ») — переход становится мгновенным, а каталог по-прежнему не тянет
формы при первой загрузке.

### Проверка живости nginx

У сервиса `nginx` в `docker-compose.prod.yml` есть healthcheck: он запрашивает `/healthz/`
через сам nginx, то есть проверяет всю цепочку — nginx, gunicorn и базу. Запрос идёт на
`127.0.0.1` с явным `Host: localhost`: `localhost` внутри контейнера резолвится в IPv6,
а nginx слушает IPv4.

## Фронтенд (React + TypeScript)

Витрина на React живёт в `frontend/` того же репозитория: изменение API и интерфейса,
который его использует, попадают в один Pull Request и один релиз.

При разработке запросы идут так:

```
Браузер ── http://localhost:5173/… ──▶ frontend (Vite): index.html, модули React
Браузер ── http://localhost:5173/api/… ──▶ Vite ──прокси──▶ web:8000 (Django)
```

Для браузера страница и API приходят с одного источника (`localhost:5173`), поэтому CORS не нужен.

Запуск:

```
docker compose up -d frontend
docker compose logs -f frontend          # дождаться «VITE … ready»
curl -s "http://localhost:5173/api/catalog/products/?page=1" | head -c 200
```

Витрина: http://localhost:5173/ · Swagger UI: http://127.0.0.1:8000/api/docs/ ·
схема OpenAPI: http://127.0.0.1:8000/api/schema/

На компьютере (нужен Node.js 24) — для редактора и быстрых проверок:

```
cd frontend
npm install
npm run api:types     # перегенерировать src/api/schema.d.ts (Django должен быть запущен)
npm run typecheck && npm run lint && npm test
```

Типы API не пишутся руками: их генерирует `openapi-typescript` из схемы drf-spectacular.
`src/api/schema.d.ts` коммитится — без него не соберётся фронтенд, а изменения в нём
на code review показывают, как изменился контракт API.

`VITE_USE_POLLING=1` в `.env` нужен на Windows, если файлы проекта лежат вне файловой
системы WSL2: события изменения файлов не доходят до контейнера, и Vite переходит на опрос.

### Что умеет витрина

- Каталог: дерево категорий, фильтры и сортировка в адресе (`/?category=books&ordering=-price`),
  поиск с задержкой 300 мс, страницы, заготовки при загрузке, ошибка с кнопкой повтора.
- Карточка товара: хлебные крошки по цепочке родителей категории, отзывы, форма отзыва
  (оценка звёздами, работает с клавиатуры) для вошедших.
- Предзагрузка карточки при наведении на название (`prefetchQuery`).
- Подсказка при опечатке: если по запросу ничего не нашлось, API отдаёт `suggestion`
  (похожий товар через `TrigramWordSimilarity`), а витрина показывает ссылку «Возможно, вы искали».
- Задержка ввода — общий механизм для всех текстовых полей фильтра (поиск, цена от, цена до).
- Вход и регистрация по JWT, обновление access-токена одним запросом на всё приложение.
- Корзина гостя в `localStorage` (цены — снимок на момент добавления) переносится на сервер
  при входе через `POST /api/cart/merge/`; количество меняется оптимистично, с откатом при ошибке.
- Оформление заказа на React Hook Form + Zod: ошибки сервера раскладываются по полям,
  общие — в корень формы. Промокод, остатки и цены проверяет сервер.
- Кабинет: список заказов с постраничным выводом, заказ с историей статусов, отмена по `can_cancel`.
- Раздел менеджера (загружается лениво): фильтр по статусу в адресе, кнопки переходов строятся
  по `allowed_transitions` из API, действие подтверждается модальным окном с комментарием.

### Защита маршрутов

Проверка входа — в загрузчиках маршрутов, до отрисовки страницы: гость на `/checkout` попадает
на `/login?next=/checkout`, а покупатель в `/manager/orders` получает 403 от загрузчика и видит
«Нет доступа». Это удобство, а не безопасность: права всё равно проверяет сервер.

### Схема API

`manage.py spectacular --validate --fail-on-warn` проходит **без предупреждений и ошибок** —
это проверяет контрактный тест `orders/tests/test_spa_api.py`. Исправлены неточности схемы:

1. `in_stock`, `discount_percent`, `rating` — аннотации типов, иначе схема обещала строку.
2. `Category.parent` — `allow_null=True`: у категории верхнего уровня родителя нет.
3. `GET /api/catalog/products/{slug}/reviews/` — `many=True` и `pagination_class=None`:
   действие отдаёт массив, а схема заворачивала его в постраничный ответ.
4. Корзина и заказы — `GenericAPIView` с `serializer_class` и `@extend_schema` вместо `APIView`
   (было «unable to guess serializer»), `swagger_fake_view` в `get_queryset` заказов,
   `ENUM_NAME_OVERRIDES` для одного набора статусов заказа.

## Переменные окружения

| Файл | Для чего | Переменные |
|---|---|---|
| `.env` (из `.env.example`) | окружение разработки | `SECRET_KEY`, `ALLOWED_HOSTS`, `POSTGRES_*`, `DATABASE_URL`, `EMAIL_*`, `JWT_*`, `LOG_LEVEL`, `CELERY_BROKER_URL`, `FRONTEND_HOST_PORT`, `VITE_USE_POLLING` |
| `.env.prod` (из `.env.prod.example`) | прод-стенд | `APP_VERSION`, `SECRET_KEY`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `POSTGRES_*`, `GUNICORN_WORKERS`, `LOG_LEVEL` |

Оба файла в репозиторий не коммитятся; в репозитории только `.example`-версии.

## Доработки контрольной точки №1

Номер в списке группы — **N = 9**, поэтому по формуле из задания
(первая: `(N mod 12) + 1 = 10`, вторая: `((N + 5) mod 12) + 1 = 3`) сделаны доработки **10** и **3**.
Обе выпущены в релизе **1.1.0**.

### Доработка 10. Фоновая отправка писем через Celery

- Сервисы `redis` (брокер) и `worker` (`celery -A config worker`) — **в обоих** compose-файлах.
- `orders/tasks.py`: `send_order_placed_task` и `send_status_changed_task` с `autoretry_for=(OSError,)`,
  `retry_backoff=True`, `max_retries=5` — при недоступном SMTP задача повторяется с растущей паузой.
- Постановка задачи — через `transaction.on_commit(... .delay())`: откат транзакции не отправляет письмо.
- Ошибка SMTP логируется (`orders.notifications`) и пробрасывается, чтобы сработал повтор.
- В тестах `CELERY_TASK_ALWAYS_EAGER = True` — синхронно, без брокера.
- *Приёмка:* при остановленном Mailpit заказ оформляется сразу, письмо приходит после его запуска;
  в `docker compose logs worker` видно отправку.

### Доработка 3. Варианты товара

- `catalog.ProductVariant`: артикул, цена и остаток у каждого варианта; уникальна пара «товар + название».
- В корзину и заказ кладётся **вариант**: `CartItem.variant`, `OrderItem.variant` + снимок `variant_name`.
- Остатки списываются и возвращаются по варианту в той же транзакции (`select_for_update` по `pk`).
- `Product.stock` — агрегат по активным вариантам (для фильтра «в наличии» и карточки каталога).
- Варианты редактируются inline в админке товара (`ProductVariantInline`).
- *Приёмка:* нельзя купить больше остатка конкретного варианта, когда у других вариантов товар есть;
  снимок в позиции заказа содержит название варианта; варианты редактируются inline.

## Демонстрационные учётные записи

| Роль | Логин | Пароль | Что может |
|---|---|---|---|
| Администратор | `admin` | `admin12345` | всё, суперпользователь |
| Менеджер магазина | `manager` | `manager12345` | заказы и промокоды, товары и отзывы; `is_staff`, группа «Менеджеры магазина», привязан к карточке сотрудника |
| Покупатель | регистрируется на сайте | — | каталог, корзина, заказы, отзывы |

## Тесты и покрытие

```
docker compose exec web python manage.py test --settings=config.settings.test
docker compose exec web coverage run manage.py test --settings=config.settings.test
docker compose exec web coverage report
```

Фронтенд (нужен Node.js 24):

```
cd frontend
npm run typecheck && npm run lint && npm test
npx playwright install chromium      # один раз
npm run e2e                          # магазин должен быть запущен
```

Vitest + Testing Library + MSW: **40 тестов** — разбор адреса в параметры запроса, дерево и
цепочка категорий, каталог (загрузка, фильтры из адреса, сортировка, ошибка с повтором,
подсказка при опечатке, задержка ввода), хлебные крошки, корзина гостя, схема оформления,
обновление JWT одним запросом, сессия и защита маршрутов, форма отзыва, модальное окно менеджера,
компонент из части 9.

Playwright: **4 e2e-теста** против запущенного магазина (разработка или стенд) — «гость собирает
корзину, входит и оформляет заказ», «менеджер подтверждает новый заказ», «покупатель не попадает
в раздел менеджера» и «консоль на страницах с формами чистая» (проверяет, что строгая CSP не
ругается на Zod). Они меняют данные базы: оформляют и подтверждают заказы.

На стенде те же тесты идут против собранного фронтенда:

```
cd frontend
E2E_BASE_URL=https://localhost npm run e2e
```

`config/settings/test.py` подменяет хешер паролей на быстрый MD5 — в тестах медленный
PBKDF2 не нужен. Тестовый раннер сам подменяет почту на хранение в памяти, поэтому
Mailpit для тестов не требуется.

**Текущее покрытие: 86 %** (45 тестов). Самый важный слой проверен лучше всего:
`orders/services.py` — 96 %, `orders/models.py` — 96 %, `catalog/models.py` — 90 %,
`cart/services.py` — 94 %, `cart/models.py` — 94 %.
Не покрыты: `seed_catalog` (0 % — демо-данные), ветки ошибок в `cart/views.py`,
`orders/views.py` и `cart/api.py`, а также `orders/admin.py` (действия менеджера).

Процент покрытия — не цель сам по себе: 100 % строк, выполненных без единой проверки
результата, ничего не гарантируют.

## Ветки и релизы

`main` — только релизы (каждый с тегом), `develop` — разработка, задачи — `feature/*`
от `develop`. Релизы выпускаются через `release/X.Y.Z`, срочные исправления — через
`hotfix/X.Y.Z` от `main`. Журнал изменений — [CHANGELOG.md](CHANGELOG.md).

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
