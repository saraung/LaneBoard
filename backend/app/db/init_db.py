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


def init_db(session_factory: sessionmaker[Session] = SessionLocal) -> None:
    """Create database tables and seed initial data."""
    _ensure_stage3_columns()
    Base.metadata.create_all(bind=engine)
    with session_factory() as db:
        seed_demo_user(db)


if __name__ == "__main__":
    init_db()
