import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import anyio
from fastapi import Depends, FastAPI, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import check_db_connection, engine, get_db

logger = logging.getLogger(__name__)


def _is_db_connected(db: Session) -> bool:
    """Return True if a lightweight query against PostgreSQL succeeds."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return False
    return True


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Verify database connectivity on startup and dispose engine on shutdown."""
    try:
        await anyio.to_thread.run_sync(check_db_connection)
        logger.info("Database connection established.")
    except SQLAlchemyError as exc:
        logger.warning("Database connection check failed on startup: %s", exc)
    yield
    engine.dispose()


app = FastAPI(title=settings.PROJECT_NAME, lifespan=lifespan)


@app.get("/")
def health_check(db: Session = Depends(get_db)):
    """Return API status and PostgreSQL connection state."""
    db_status = "connected" if _is_db_connected(db) else "disconnected"
    return {"status": "ok", "database": db_status}


@app.get("/health")
def health_strict(db: Session = Depends(get_db)):
    """Verify application and PostgreSQL database connectivity."""
    if not _is_db_connected(db):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        )
    return {"status": "ok", "database": "connected"}
