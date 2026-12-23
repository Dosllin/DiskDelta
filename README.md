<p align="center">
  <img src="docs/images/banner.svg" width="100%" alt="DiskDelta — Folder size maps and snapshot comparisons">
</p>

<p align="center">
  <a href="https://www.python.org/"><img src="docs/images/badges/python.svg" height="27" alt="Python 3.14"></a>
  <a href="https://fastapi.tiangolo.com/"><img src="docs/images/badges/fastapi.svg" height="27" alt="FastAPI 0.165"></a>
  <a href="https://www.postgresql.org/"><img src="docs/images/badges/postgresql.svg" height="27" alt="PostgreSQL 18"></a>
  <a href="https://www.sqlalchemy.org/"><img src="docs/images/badges/sqlalchemy.svg" height="27" alt="SQLAlchemy 2.1"></a>
  <a href="https://docs.docker.com/compose/"><img src="docs/images/badges/docker-compose.svg" height="27" alt="Docker Compose"></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.ru.md">Русский</a> &nbsp;·&nbsp;
  <a href="#start">Quick start</a> &nbsp;·&nbsp;
  <a href="#demo">Walkthrough</a> &nbsp;·&nbsp;
  <a href="#dev">Development</a> &nbsp;·&nbsp;
  <a href=".github/workflows/ci.yml">CI</a>
</p>

---

See which files grew, which disappeared, and how much space you gained or lost between two folder scans.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/compare-light.png">
  <img src="docs/images/compare.png" alt="Studio grew by 200 MiB overall. The growth map shows 800 MiB of new data, including 320 MiB in Renders.">
</picture>

**Why does the map show +800 MiB when the folder grew by just 200 MiB?** In this video project, new footage and larger renders accounted for much of the growth. Meanwhile, deleting two archives and an audio draft and shrinking a preview freed 600 MiB.

The header shows the net change. The two map views separate growth from reclaimed space. Open `Audio` to see why this matters. Its files grew by 128 MiB, but removing a 100 MiB draft left the folder just 28 MiB larger.

<a id="start"></a>
## Quick start

From a checkout of this repository, copy [`.env.example`](.env.example) to `.env`. If you already have one, keep it and fill in the missing values.

- `SESSION_SECRET` signs session cookies.
- `POSTGRES_PASSWORD` sets the password for the database created by Compose.

Generate a different random value for each. Run `openssl rand -hex 32` twice, or use `[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")` twice in PowerShell.

Start both services from the repository root with Docker Compose v2 or later.

```sh
docker compose up -d --build --wait
```

Open [DiskDelta](http://127.0.0.1:8000) or the [interactive API docs](http://127.0.0.1:8000/docs). The interface is in Russian. If port 8000 is busy, set `WEB_PORT=8001` in `.env`, rerun the command and use port 8001.

Compose uses its own database in the `pgdata` volume. It ignores the local `DATABASE_URL` and keeps the PostgreSQL port private. The following commands show the web logs and stop the stack. `docker compose down` keeps saved snapshots.

```sh
docker compose logs -f web
docker compose down
```

<a id="demo"></a>
## Walkthrough

1. Drop a folder onto **Обзор** (Overview) or click **Выбрать папку**. Explore the size map without signing in.
2. Sign in, choose a collection if you want one, then click **Сохранить замер** (Save snapshot).
3. After the folder changes, scan it again and save another snapshot.
4. In **Избранное** (Favorites), select two snapshots and click **Сравнить**. DiskDelta puts the older snapshot first.

![Scanning Studio, opening Renders, saving a snapshot and comparing changes in dark and light mode](docs/images/demo.gif)

<details>
<summary>Open the size map and snapshot library at full resolution</summary>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/sizes-light.png">
  <img src="docs/images/sizes.png" alt="Studio size map with nested previews of renders, footage and audio">
</picture>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/library-light.png">
  <img src="docs/images/library.png" alt="Two Studio snapshots selected in Favorites">
</picture>

</details>

### What leaves your device?

The browser builds the first map locally. Saving a snapshot sends the folder name, relative paths and byte counts to your server. File contents stay on your device. You don’t need to mount a host folder in Docker.

DiskDelta matches files by relative path. A rename appears as a removal and an addition. A same-size edit at the same path goes unnoticed. Empty directories have no file entries and are omitted.

### Share a snapshot

In Favorites, choose **··· → Скачать JSON**. Importing the export with **Импорт JSON** creates a fresh snapshot without the original date or collection. Check the names for sensitive information before sharing. Here’s a two-file sample you can import.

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
## Development

The browser reads file metadata and draws the treemap. FastAPI compares snapshots by path, Jinja2 renders the comparison page, and SQLAlchemy stores the snapshot history.

```mermaid
flowchart LR
    A["Browser"] -->|Folder, paths and sizes| B["FastAPI"]
    B --> C["Compare by path"]
    B <-->|SQLAlchemy| D[("PostgreSQL")]
    C --> E["Treemap and change tables"]
```

<details>
<summary>Database schema</summary>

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

Saved snapshots use the session cookie from `POST /api/auth/login`. To try a comparison without an account, send two snapshot objects as `before` and `after` in the same JSON body.

| Method | URL | Purpose |
| --- | --- | --- |
| `POST` | `/api/snapshots/` | Save one snapshot |
| `GET` | `/api/snapshots/` | List your snapshots and totals |
| `POST` | `/api/snapshots/compare` | Compare two snapshots without saving them |
| `GET` | `/api/snapshots/export?snapshot_id=3` | Download snapshot 3 as JSON |
| `POST` | `/api/snapshots/import` | Upload JSON as the multipart field `file` |

### Run without Docker

Use Python 3.14 or newer and an empty PostgreSQL database. Set `SESSION_SECRET` and `DATABASE_URL` in `.env`, for example `postgresql+psycopg://user:password@127.0.0.1:5432/diskdelta`. On Windows, run the following in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m app.db.create_tables
python -m uvicorn app.main:app --reload
```

On Linux and macOS, activate the environment with `source .venv/bin/activate`. `app.db.create_tables` creates missing tables and can run repeatedly. It does not migrate existing tables. The web container runs it on startup.

### Tests and dependencies

[requirements-runtime.txt](requirements-runtime.txt) contains the packages used by the running app. [requirements.txt](requirements.txt) includes those packages plus `pytest` and `httpx2` for API tests. Tests use temporary SQLite databases.

```sh
python -m pytest -q
```

To use the same test image as CI, run these commands from the repository root.

```sh
docker build --target test -t diskdelta-test .
docker run --rm diskdelta-test
```

[GitHub Actions](.github/workflows/ci.yml) runs the tests on pull requests and pushes to `main`, starts the Compose stack with temporary credentials, then checks the HTTP endpoints and all four PostgreSQL tables.

<details>
<summary>Create the first administrator</summary>

Register a user and open PostgreSQL with `docker compose exec db psql -U diskdelta -d diskdelta`. Replace `alice` with your username.

```sql
UPDATE users SET role = 'admin' WHERE username = 'alice' RETURNING username, role;
```

Reload Favorites. **Аккаунты** (Accounts) lets administrators block and unblock other users.

</details>
