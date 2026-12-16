# Часть 10. Ревью конфигурации ассистента

Ассистента попросили «Dockerfile и конфигурацию nginx для React-приложения с API на Django». Он выдал:

```dockerfile
FROM node:24
WORKDIR /app
COPY . .
RUN npm install
ARG VITE_API_URL=http://localhost:8000
RUN npm run build
EXPOSE 5173
CMD ["npm", "run", "preview", "--", "--host"]
```

```nginx
server {
    listen 80;
    add_header X-Frame-Options DENY;
    add_header Content-Security-Policy "default-src * 'unsafe-inline' 'unsafe-eval'";
    root /usr/share/nginx/html;

    location / {
        try_files $uri $uri/ =404;
        expires max;
    }

    location /api {
        proxy_pass http://web:8000/;
    }
}
```

## 13 проблем

### Dockerfile

| № | Проблема | Чем обернётся на нашем стенде |
|---|---|---|
| 1 | Один этап сборки | В образе остаются Node.js, исходники и `node_modules` — около 1,5 ГБ вместо 60 МБ. Тяжелее реестр, дольше выкатка, больше поверхность атаки. |
| 2 | `COPY . .` до установки зависимостей | Любая правка кода сбрасывает кэш слоя `npm install`: сборка каждый раз с нуля. |
| 3 | `npm install` вместо `npm ci` | Версии могут не совпасть с `package-lock.json` — на стенде окажется не то, что тестировали. |
| 4 | `ARG VITE_API_URL=http://localhost:8000` | Абсолютный адрес вшивается в сборку: у пользователя это его собственный компьютер. Нужны относительные `/api`, которые nginx проксирует в Django. |
| 5 | `CMD npm run preview` | `vite preview` — сервер для локального просмотра сборки, не для продакшена: нет HTTPS, нет кэширования, нет прокси и заголовков безопасности. |
| 6 | Нет `.dockerignore` | В контекст сборки попадут `node_modules` с компьютера (собранные под другую ОС) и, возможно, `.env` с секретами. |

### nginx

| № | Проблема | Чем обернётся на нашем стенде |
|---|---|---|
| 7 | `try_files $uri $uri/ =404` | Обновление страницы на `/products/bk-001` даёт 404: файла с таким именем нет, а SPA нужен `try_files $uri /index.html`. |
| 8 | `expires max` на `location /` | Кэшируется и `index.html`: после релиза браузер возьмёт старую страницу со ссылками на удалённые файлы — белый экран и `Failed to fetch dynamically imported module`. |
| 9 | CSP `default-src * 'unsafe-inline' 'unsafe-eval'` | Разрешает всё: заголовок есть, защиты нет. Именно так закрывают ошибку CSP от Zod вместо `z.config({ jitless: true })`. |
| 10 | `add_header` на уровне `server` | Не применится там, где в `location` есть свой `add_header` (директивы не наследуются), и навесится на проксируемые ответы Django, продублировав его `X-Frame-Options`. |
| 11 | `location /api` без слеша и `proxy_pass …/` со слешем | Совпадёт и с `/apiary`; слеш на конце `proxy_pass` отрезает префикс — `/api/orders/` уйдёт в Django как `//orders/` и получит 404. |
| 12 | Не передаются `Host`, `X-Forwarded-For`, `X-Forwarded-Proto` | Django ответит `DisallowedHost` (Host будет `web:8000`), построит адреса картинок с `http://` и не узнает адрес клиента. |
| 13 | Нет HTTPS, перенаправления с 80 на 443, `/admin/`, `/static/`, `/media/`, `/healthz/` | Стенд не защищён, админка и картинки товаров недоступны, проверка живости не работает. |

## Что приводит к белой странице у пользователей

Пункты **8** (закэшированный `index.html` со ссылками на удалённые файлы) и **11**
(скрипты уходят в Django и возвращаются 404/HTML). Пункт **7** ломает только обновление
страницы на глубоком адресе, а пункт **9** — не ломает, но создаёт ложное чувство защиты.

## Исправленная конфигурация

`frontend/Dockerfile`, `frontend/Dockerfile.dockerignore` и `nginx/default.conf` в этом репозитории:
многоэтапная сборка (в итоговый образ попадает только `dist`), `npm ci` после копирования
манифестов, конфигурация nginx внутри образа, `try_files $uri /index.html` для SPA,
отдельный блок `/assets/` с годовым кэшем и честным 404, `no-cache` для `index.html`,
строгая CSP и заголовки безопасности только у SPA.
