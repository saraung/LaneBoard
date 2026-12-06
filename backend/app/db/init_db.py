from sqlalchemy import select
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


def init_db(session_factory: sessionmaker[Session] = SessionLocal) -> None:
    """Create database tables and seed initial Stage 1 data."""
    Base.metadata.create_all(bind=engine)
    with session_factory() as db:
        seed_demo_user(db)


if __name__ == "__main__":
    init_db()
