from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401 - ensures SQLAlchemy registers all models
from app.core.config import settings
from app.core.security import hash_password
from app.db.database import Base, SessionLocal, engine
from app.models.user import User


def seed_demo_user(db: Session) -> None:
    """Create the default Stage 1 demo user if it does not already exist."""
    if not settings.SEED_DEMO_USER:
        return

    email = settings.DEMO_USER_EMAIL.strip().lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        return

    demo_user = User(
        email=email,
        full_name=settings.DEMO_USER_FULL_NAME,
        password_hash=hash_password(settings.DEMO_USER_PASSWORD),
        is_active=True,
    )
    db.add(demo_user)
    db.commit()


def _ensure_stage3_columns() -> None:
    """Add Stage 3 columns when running against an existing Stage 2 database."""
    inspector = inspect(engine)
    if "projects" not in inspector.get_table_names():
        return
    columns = {col["name"] for col in inspector.get_columns("projects")}
    if "next_ticket_number" not in columns:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "ALTER TABLE projects ADD COLUMN next_ticket_number INTEGER NOT NULL DEFAULT 0"
                )
            )


def _ensure_stage4_indexes() -> None:
    """Create Stage 4 ticket indexes on existing databases if not yet present."""
    inspector = inspect(engine)
    if "tickets" not in inspector.get_table_names():
        return

    existing_indexes = {idx["name"] for idx in inspector.get_indexes("tickets")}
    statements = [
        ("ix_tickets_project_ticket_number", "CREATE INDEX IF NOT EXISTS ix_tickets_project_ticket_number ON tickets (project_id, ticket_number)"),
        ("ix_tickets_project_status", "CREATE INDEX IF NOT EXISTS ix_tickets_project_status ON tickets (project_id, status)"),
        ("ix_tickets_project_assignee", "CREATE INDEX IF NOT EXISTS ix_tickets_project_assignee ON tickets (project_id, assignee_id)"),
        ("ix_tickets_project_priority", "CREATE INDEX IF NOT EXISTS ix_tickets_project_priority ON tickets (project_id, priority)"),
        ("ix_tickets_project_type", "CREATE INDEX IF NOT EXISTS ix_tickets_project_type ON tickets (project_id, type)"),
        ("ix_tickets_project_due_date", "CREATE INDEX IF NOT EXISTS ix_tickets_project_due_date ON tickets (project_id, due_date)"),
        ("ix_tickets_project_created_at", "CREATE INDEX IF NOT EXISTS ix_tickets_project_created_at ON tickets (project_id, created_at)"),
        ("ix_tickets_project_updated_at", "CREATE INDEX IF NOT EXISTS ix_tickets_project_updated_at ON tickets (project_id, updated_at)"),
    ]
    with engine.begin() as conn:
        for name, ddl in statements:
            if name not in existing_indexes:
                conn.execute(text(ddl))
        if engine.dialect.name == "postgresql":
            if "ix_tickets_labels_gin" not in existing_indexes:
                conn.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_tickets_labels_gin ON tickets USING gin (labels)"
                    )
                )
            try:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
                conn.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_tickets_title_trgm ON tickets USING gin (title gin_trgm_ops)"
                    )
                )
                conn.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_tickets_description_trgm ON tickets USING gin (description gin_trgm_ops)"
                    )
                )
            except Exception:
                # Extension privileges may be restricted in some environments;
                # composite B-tree indexes still cover project-scoped queries.
                pass


def init_db(session_factory: sessionmaker[Session] = SessionLocal) -> None:
    """Create database tables and seed initial data."""
    _ensure_stage3_columns()
    Base.metadata.create_all(bind=engine)
    _ensure_stage4_indexes()
    with session_factory() as db:
        seed_demo_user(db)


if __name__ == "__main__":
    init_db()
