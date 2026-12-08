# LaneBoard — Mini Jira Clone

A streamlined project ticket tracker built with **FastAPI**, **PostgreSQL**, **React (Vite + Tailwind CSS)**, and **Docker Compose**. Teams can manage projects with role-based permissions, track tickets across a strict workflow on a Kanban board or paginated list view, enforce sub-task completion rules, resolve concurrent edits with optimistic locking, comment, and inspect full field-level activity history.

---

## Tech Stack

- **Backend**: Python 3.14 (`uv`), FastAPI, SQLAlchemy 2, Pydantic Settings, PostgreSQL 17 (`psycopg` v3), Argon2id (`argon2-cffi`), PyJWT
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `lucide-react`, `oxlint`
- **Infrastructure**: Docker Compose (`db`, `backend`, `frontend` served by Nginx; no Redis or message queues)

---

## Quick Start (1 Command)

### Option A: Docker Compose (Recommended)

```powershell
# Build and start PostgreSQL, auto-seed demo data, and launch FastAPI + React UI
docker compose up -d --build
```

Once running:
- **Frontend UI**: http://localhost:5173
- **Backend API & Swagger Docs**: http://localhost:8000/docs
- **Health Check**: http://localhost:8000/health

> Backend container startup automatically runs `python -m app.db.seed` (`SEED_ON_STARTUP=true` by default) once PostgreSQL passes its `pg_isready` health check. Seeding is strictly idempotent and safe across restarts and rebuilds: existing users, projects, memberships, tickets, sub-tasks, comments, and activity logs are skipped without creating duplicates, and `projects.next_ticket_number` stays synchronized so new tickets continue cleanly (`PAY-101`, `WEB-101`). Set `SEED_ON_STARTUP=false` in the environment if you want to skip startup seeding.

### Option B: Local Development

```powershell
# 1. Start PostgreSQL
docker compose up -d db

# 2. Backend (from backend/)
uv sync
uv run python -m app.db.seed
uv run uvicorn app.main:app --reload

# 3. Frontend (from frontend/, in another terminal)
npm install
npm run dev
```

---

## Running Tests & Frontend Checks (1 Command Each)

```powershell
# Run the full backend automated test suite (from backend/)
uv run pytest -v
```

```powershell
# Lint and build the frontend production bundle (from frontend/)
npm run lint && npm run build
```

The backend test suite runs against isolated in-memory/temporary SQLite databases with zero external services required (`25` automated tests covering auth, Argon2id hashing, request logging middleware, RBAC & project isolation, 50-thread parallel ticket key uniqueness, workflow transition rules, optimistic locking `409 Conflict`, comments, activity history, combined AND filtering/search/sorting/pagination, seed idempotency, and 10k-ticket query timing).

---

## Seeded Demo Accounts & Roles

| Email | Password | Full Name | `PAY` Role | `WEB` Role |
| --- | --- | --- | --- | --- |
| `demo@laneboard.dev` | `DemoPass123!` | Demo User | `admin` | `admin` |
| `alice@laneboard.dev` | `AlicePass123!` | Alice Rivera | `admin` | `member` |
| `bob@laneboard.dev` | `BobPass123!` | Bob Chen | `member` | `admin` |
| `maya@laneboard.dev` | `MayaPass123!` | Maya Patel | `member` | `member` |
| `liam@laneboard.dev` | `LiamPass123!` | Liam O'Connor | `viewer` | `member` |
| `zoe@laneboard.dev` | `ZoePass123!` | Zoe Park | `viewer` | `viewer` |

**Seeded Projects**:
- `PAY` — **Payments Platform** (`PAY-1` .. `PAY-100`)
- `WEB` — **Web Experience** (`WEB-1` .. `WEB-100`)

---

## Data Model & Performance Indexes

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ project_members : "joins"
    projects ||--o{ project_members : "has"
    projects ||--o{ tickets : "contains"
    users ||--o{ tickets : "reports / assigned"
    tickets ||--o{ subtasks : "breaks into"
    tickets ||--o{ comments : "has"
    tickets ||--o{ activity_logs : "records"

    users {
        int id PK
        string email UK
        string full_name
        string password_hash
        bool is_active
        datetime created_at
    }
    projects {
        int id PK
        string name
        string key UK
        text description
        int next_ticket_number
        datetime created_at
    }
    project_members {
        int id PK
        int project_id FK
        int user_id FK
        string role
        datetime created_at
    }
    tickets {
        int id PK
        int project_id FK
        int ticket_number
        string key
        string title
        text description
        string type
        string priority
        string status
        int assignee_id FK
        int reporter_id FK
        jsonb labels
        date due_date
        int version
        datetime created_at
        datetime updated_at
    }
    subtasks {
        int id PK
        int ticket_id FK
        string title
        bool is_done
        datetime created_at
    }
    comments {
        int id PK
        int ticket_id FK
        int author_id FK
        text body
        datetime created_at
        datetime updated_at
    }
    activity_logs {
        int id PK
        int ticket_id FK
        int actor_id FK
        string field_name
        text old_value
        text new_value
        datetime created_at
    }
```

### Database Indexes (`backend/app/models/` & `backend/app/db/init_db.py`)

| Table | Index | Purpose |
| --- | --- | --- |
| `tickets` | `uq_tickets_project_ticket_number`, `uq_tickets_project_key` | Guarantee per-project unique ticket numbers & keys (`PAY-12`). |
| `tickets` | `ix_tickets_project_ticket_number` `(project_id, ticket_number)` | Default project ticket sorting and pagination. |
| `tickets` | `ix_tickets_project_status`, `ix_tickets_project_assignee`, `ix_tickets_project_priority`, `ix_tickets_project_type`, `ix_tickets_project_due_date` | Project-scoped `AND` filtering across Kanban and list view parameters. |
| `tickets` | `ix_tickets_project_created_at`, `ix_tickets_project_updated_at` | Sorting by creation/update timestamps per project. |
| `tickets` | `ix_tickets_labels_gin` (`GIN (labels)` on PostgreSQL) | Fast JSONB containment queries (`labels @> '["payments"]'`) without table scans. |
| `tickets` | `ix_tickets_title_trgm`, `ix_tickets_description_trgm` (`GIN ... gin_trgm_ops` on PostgreSQL) | Fast case-insensitive `ILIKE '%...%'` text search across 10,000+ rows. |
| `comments` | `ix_comments_ticket_created` `(ticket_id, created_at)` | Chronological comment retrieval per ticket. |
| `activity_logs` | `ix_activity_logs_ticket_created` `(ticket_id, created_at)` | Chronological ticket audit history retrieval. |

### Measured 10,000-Ticket PostgreSQL Benchmark

Tested directly against PostgreSQL 17 (`postgres:17-alpine`) with 10,000 tickets in an isolated project via `GET /api/projects/{project_id}/tickets`:

| Scenario | End-to-End API Time | PostgreSQL `EXPLAIN ANALYZE` Execution |
| --- | --- | --- |
| Combined filters (`status`, `priority`, `type`, `assignee_id`, `label`, `due_date_from..to`, `q`, `sort_by=due_date`, `page_size=25`) | **79.49 ms** | **5.36 ms** |
| Trigram text search (`q=timeout`, `sort_by=priority`, `page_size=25`) | **92.03 ms** | — |
| Default paginated list across 10,000 tickets (`sort_by=ticket_number`, `page_size=50`) | **48.84 ms** | — |

---

## Key Design Decisions, Trade-offs & Assumptions

1. **Unique Per-Project Ticket Numbers (`UPDATE ... RETURNING`)**:
   - Instead of querying `MAX(ticket_number) + 1` (which races under concurrent requests), `create_ticket()` executes an atomic `UPDATE projects SET next_ticket_number = next_ticket_number + 1 WHERE id = :pid RETURNING next_ticket_number, key` backed by unique constraints on `(project_id, ticket_number)` and `(project_id, key)`.
   - **Trade-off**: PostgreSQL holds a brief row-level write lock on that single project row during ticket creation, guaranteeing gap-free sequential keys with zero collisions across 50 concurrent threads. On a much higher write-throughput system, per-project Postgres sequences would trade strict rollbacks/gaps for higher throughput.
2. **Optimistic Locking (`409 Conflict`)**:
   - Every ticket carries a monotonically increasing integer `version`. `PATCH /api/projects/{project_id}/tickets/{ticket_id}` requires `version` and performs a conditional `UPDATE ... WHERE id = :id AND project_id = :pid AND version = :expected_version`. If `rowcount != 1`, the API raises `409 Conflict` rather than silently overwriting concurrent edits.
   - **UI flow**: Both the Kanban board and Ticket Detail page surface a conflict banner with a one-click **Refresh Board** / **Reload Latest** action.
3. **JSONB Containment Filter Coercion**:
   - `Ticket.labels` uses `JSON().with_variant(JSONB(), "postgresql")` so unit tests run cleanly on SQLite while production runs on PostgreSQL `JSONB`. Because `JSON.Comparator.contains()` emits SQL `LIKE` instead of `@>`, `list_filtered_tickets()` explicitly uses `type_coerce(Ticket.labels, JSONB).contains([clean_label])` on PostgreSQL (using `ix_tickets_labels_gin`) and `json_each()` on SQLite.
4. **Access Control & Non-Leaking Isolation**:
   - Non-members receive `404 Not Found` on all project/ticket/sub-task/comment/activity/search endpoints rather than `403` so project existence and IDs are never leaked.
   - Project `viewer`s can read everything in their projects (`200`), and are blocked from all mutations (`403`). Only the comment author can edit or delete their own comments (`403` otherwise).
5. **Assumptions**:
   - **Board View Cap**: `ProjectDetailView` loads up to `page_size=200` tickets for the Kanban board (with an 8-card per-column preview toggle + client quick-filter bar), while the List View provides full server-side filtering and pagination across projects of any size.
   - **Workflow**: Tickets start in `To Do` and move sequentially (`To Do <-> In Progress <-> In Review <-> Done`). Moving to `Done` requires all sub-tasks to be completed (`400` otherwise); moving out of `Done` is restricted to project `admin`s (`403`).

---

## What Was Skipped & Next-Day Improvements

**Intentionally Skipped (per brief scope)**:
- **Manual intra-column card rank ordering**: Kept Kanban column rendering ordered cleanly rather than introducing fractional-index rank columns (`Optional extra` slot was used for Docker Compose setup).
- **Real-time WebSocket/SSE board sync**: A manual refresh/reload updates state from the server.
- **User registration UI & email notifications**: Users are provisioned via the seed script / database; members can be added to projects by email or ID.
- **Extra infrastructure**: No Redis, Celery, or message brokers (keeping stack strictly app + PostgreSQL).

**With Another Day, I Would Add**:
- Alembic database migrations instead of startup schema/index checks in `init_db.py`.
- Full-text / weighted `tsvector` ranking combined with `pg_trgm` for huge ticket backlogs, plus server-backed per-column board pagination when projects exceed 200 active tickets.
- Automated Playwright end-to-end UI tests exercising drag-and-drop and `409` conflict recovery in a real browser.

---

## Where AI Tools Were Used

AI assistance was used selectively during development for:
- Initial FastAPI project scaffolding, Pydantic schema definitions, and SQLAlchemy model boilerplate.
- Designing and iterating on pytest test cases (concurrency, filtering edge cases, and RBAC matrices) and the PostgreSQL 10k benchmark harness.
- Building and refining React + Tailwind CSS UI views (Kanban board, filterable table, two-column Ticket Detail view, warm cream/terracotta/espresso theme, and loading skeletons).
- All business logic, SQL queries, workflow enforcement, Docker configuration, and verification runs were reviewed and tested locally.
