# LaneBoard Backend

FastAPI + PostgreSQL API for the LaneBoard workspace.

## Running Locally

```powershell
# From repository root: start PostgreSQL
docker compose up -d db

# From backend/: run API server
uv run uvicorn app.main:app --reload
```

## Database Seed Command (Idempotent)

Populate 2 projects (`PAY`, `WEB`), 6 users across `admin`, `member`, and `viewer` roles, and 200 tickets (`PAY-1..PAY-100`, `WEB-1..WEB-100`) with sub-tasks, comments, and activity history:

```powershell
# From backend/
uv run python -m app.db.seed
```

Or inside Docker Compose:

```powershell
docker compose exec backend python -m app.db.seed
```

Re-running the command skips existing records without creating duplicates and keeps `projects.next_ticket_number` synchronized so subsequent ticket creation continues cleanly (`PAY-101`, `WEB-101`).

### Seeded Login Credentials & Project Roles

| Email | Password | Full Name | `PAY` Role | `WEB` Role |
| --- | --- | --- | --- | --- |
| `demo@laneboard.dev` | `DemoPass123!` | Demo User | `admin` | `admin` |
| `alice@laneboard.dev` | `AlicePass123!` | Alice Rivera | `admin` | `member` |
| `bob@laneboard.dev` | `BobPass123!` | Bob Chen | `member` | `admin` |
| `maya@laneboard.dev` | `MayaPass123!` | Maya Patel | `member` | `member` |
| `liam@laneboard.dev` | `LiamPass123!` | Liam O'Connor | `viewer` | `member` |
| `zoe@laneboard.dev` | `ZoePass123!` | Zoe Park | `viewer` | `viewer` |

## Running Tests

```powershell
uv run pytest -v
```
