<p align="center">
  <img src="docs/images/banner-ru.svg" width="100%" alt="DiskDelta — Анализ папок и сравнение замеров">
</p>

<p align="center">
  <a href="https://www.python.org/"><img src="docs/images/badges/python.svg" height="27" alt="Python 3.14"></a>
  <a href="https://fastapi.tiangolo.com/"><img src="docs/images/badges/fastapi.svg" height="27" alt="FastAPI 0.165"></a>
  <a href="https://www.postgresql.org/"><img src="docs/images/badges/postgresql.svg" height="27" alt="PostgreSQL 18"></a>
  <a href="https://www.sqlalchemy.org/"><img src="docs/images/badges/sqlalchemy.svg" height="27" alt="SQLAlchemy 2.1"></a>
  <a href="https://docs.docker.com/compose/"><img src="docs/images/badges/docker-compose.svg" height="27" alt="Docker Compose"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Русский</b> &nbsp;·&nbsp;
  <a href="#start">Быстрый старт</a> &nbsp;·&nbsp;
  <a href="#demo">Демонстрация</a> &nbsp;·&nbsp;
  <a href="#dev">Разработка</a> &nbsp;·&nbsp;
  <a href=".github/workflows/ci.yml">CI</a>
</p>

---

Сравните два замера папки и узнайте, какие файлы выросли, что исчезло и сколько места освободилось.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/compare-light.png">
  <img src="docs/images/compare.png" alt="Папка Studio выросла на 200 МиБ. На карте видны 800 МиБ прироста, из них 320 МиБ в Renders.">
</picture>

**Почему на карте +800 МиБ, если папка выросла всего на 200 МиБ?** В проекте Studio появились новые видео и выросли файлы рендеров. За это же время автор удалил два архива и черновую аудиодорожку, а ещё сжал превью. Так освободилось 600 МиБ.

Вверху показана итоговая разница. Карта позволяет отдельно увидеть, что выросло и что уменьшилось. Например, в `Audio` на новые и выросшие файлы пришлось 128 МиБ. После удаления черновика на 100 МиБ папка стала тяжелее всего на 28 МиБ.

<a id="start"></a>
## Быстрый старт

Скопируйте [`.env.example`](.env.example) в `.env` в корне репозитория. Если файл уже есть, добавьте только недостающие переменные.

- `SESSION_SECRET` — ключ для подписи сессий.
- `POSTGRES_PASSWORD` — пароль для базы, которую создаст Compose.

Для каждого значения нужна отдельная случайная строка. Дважды выполните `openssl rand -hex 32` или, в PowerShell, `[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")`.

Запустите приложение и базу из корня проекта. Понадобится Docker Compose v2 или новее.

```sh
docker compose up -d --build --wait
```

Откройте [DiskDelta](http://127.0.0.1:8000) или [документацию API](http://127.0.0.1:8000/docs). Если порт занят, задайте `WEB_PORT=8001` в `.env`, повторите запуск и откройте сайт на порту 8001.

Compose хранит свою базу в томе `pgdata`. Локальный `DATABASE_URL` при таком запуске не используется. Порт PostgreSQL доступен только внутри сети Compose. Первая команда ниже показывает журнал приложения, вторая останавливает сервисы с сохранением замеров.

```sh
docker compose logs -f web
docker compose down
```

<a id="demo"></a>
## Демонстрация

1. На странице **«Обзор»** перетащите папку из проводника или нажмите **«Выбрать папку»**. Карту размеров можно изучить без регистрации.
2. Войдите в аккаунт, при желании выберите коллекцию и нажмите **«Сохранить замер»**.
3. Когда содержимое папки изменится, отсканируйте её ещё раз и сохраните второй замер.
4. В **«Избранном»** отметьте два замера и нажмите **«Сравнить»**. Более ранний замер автоматически станет исходным.

![Сканирование Studio, переход в Renders, сохранение замера и сравнение в тёмной и светлой темах](docs/images/demo.gif)

<details>
<summary>Посмотреть карту размеров и избранное в полном разрешении</summary>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/sizes-light.png">
  <img src="docs/images/sizes.png" alt="Карта размеров Studio с миниатюрами вложенных папок">
</picture>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/library-light.png">
  <img src="docs/images/library.png" alt="Два замера Studio выбраны для сравнения в избранном">
</picture>

</details>

### Какие данные попадают на сервер?

Первую карту браузер строит локально. При сохранении замера на сервер уходят имя папки, относительные пути и размеры файлов в байтах. Содержимое остаётся на устройстве. Подключать папку к контейнеру Docker не нужно.

DiskDelta сопоставляет файлы по относительному пути. Переименование выглядит как удаление и добавление. Если у файла изменилось только содержимое, а путь и размер остались прежними, сравнение этого не покажет. Пустые каталоги в замер не попадают.

### Как поделиться замером

В «Избранном» откройте меню **··· → Скачать JSON**. Кнопка **«Импорт JSON»** создаст новый замер. Дата и коллекция в экспорт не входят. Перед отправкой проверьте, нет ли личных данных в названиях. Для пробы можно импортировать этот пример с двумя файлами.

```json
{
  "root_name": "Studio",
  "files": [
    { "path": "Renders/scene.mp4", "size_bytes": 278921216 },
    { "path": "title.psd", "size_bytes": 94371840 }
  ]
}
```

<a id="dev"></a>
## Разработка

Браузер считывает метаданные файлов и рисует карту. FastAPI сравнивает замеры по путям, Jinja2 формирует страницу сравнения, а SQLAlchemy сохраняет историю в базе.

```mermaid
flowchart LR
    A["Браузер"] -->|Папка, пути и размеры| B["FastAPI"]
    B --> C["Сравнение по путям"]
    B <-->|SQLAlchemy| D[("PostgreSQL")]
    C --> E["Карта и таблицы изменений"]
```

<details>
<summary>Схема базы данных</summary>

```mermaid
erDiagram
    users ||--o{ snapshots : owns
    users ||--o{ collections : owns
    collections o|--o{ snapshots : groups
    snapshots ||--o{ snapshot_files : contains

    users {
        int id PK
        text username UK
        text password_hash
        text role
        bool is_blocked
    }
    collections {
        int id PK
        int user_id FK
        text name
        bool is_deleted
    }
    snapshots {
        int id PK
        int user_id FK
        int collection_id FK
        text root_name
        timestamp created_at
        bool is_deleted
    }
    snapshot_files {
        int id PK
        int snapshot_id FK
        text path
        bigint size_bytes
    }
```

</details>

### API

Для доступа к сохранённым замерам нужна cookie сессии после `POST /api/auth/login`. Сравнение доступно без регистрации. Передайте два объекта замера в полях `before` и `after` одного JSON-запроса.

| Метод | URL | Действие |
| --- | --- | --- |
| `POST` | `/api/snapshots/` | Сохранить замер |
| `GET` | `/api/snapshots/` | Получить список своих замеров и итоговые размеры |
| `POST` | `/api/snapshots/compare` | Сравнить два замера без сохранения |
| `GET` | `/api/snapshots/export?snapshot_id=3` | Скачать замер № 3 в JSON |
| `POST` | `/api/snapshots/import` | Загрузить JSON через поле `file` формы multipart |

### Запуск без Docker

Понадобятся Python 3.14 или новее и пустая база PostgreSQL. В `.env` задайте `SESSION_SECRET` и `DATABASE_URL`, например `postgresql+psycopg://user:password@127.0.0.1:5432/diskdelta`. На Windows выполните команды в PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m app.db.create_tables
python -m uvicorn app.main:app --reload
```

На Linux и macOS активируйте окружение командой `source .venv/bin/activate`. Команда `app.db.create_tables` создаёт недостающие таблицы. Её можно запускать повторно. Структуру существующих таблиц нужно обновлять отдельно. В Docker инициализация запускается автоматически.

### Тесты и зависимости

В [requirements-runtime.txt](requirements-runtime.txt) перечислены библиотеки, необходимые приложению. [requirements.txt](requirements.txt) подключает этот список и добавляет `pytest` и `httpx2` для тестов API. Тесты работают на временных базах SQLite.

```sh
python -m pytest -q
```

Чтобы запустить тесты в том же образе, что и в CI, выполните команды из корня проекта.

```sh
docker build --target test -t diskdelta-test .
docker run --rm diskdelta-test
```

[GitHub Actions](.github/workflows/ci.yml) при открытии и обновлении pull request и при отправке изменений в `main` запускает тесты, поднимает сервисы Compose с временными паролями и проверяет HTTP-ответы приложения и доступность четырёх таблиц PostgreSQL.

<details>
<summary>Первый администратор</summary>

Зарегистрируйте аккаунт и подключитесь к базе через `docker compose exec db psql -U diskdelta -d diskdelta`. Подставьте свой логин вместо `alice`.

```sql
UPDATE users SET role = 'admin' WHERE username = 'alice' RETURNING username, role;
```

Обновите «Избранное». Администратор может блокировать и разблокировать других пользователей через кнопку «Аккаунты».

</details>
