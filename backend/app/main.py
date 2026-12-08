import logging
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import anyio
from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.routes.auth import router as auth_router
from app.api.routes.projects import router as projects_router
from app.api.routes.tickets import router as tickets_router
from app.core.config import settings
from app.db.database import check_db_connection, engine, get_db
from app.db.init_db import init_db

if not logging.getLogger().handlers:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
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
    """Verify database connectivity, initialize schema/seed on startup, and dispose on shutdown."""
    try:
        await anyio.to_thread.run_sync(check_db_connection)
        await anyio.to_thread.run_sync(init_db)
        logger.info("Database connection established and schema initialized.")
    except SQLAlchemyError as exc:
        logger.warning("Database initialization skipped on startup: %s", exc)
    yield
    engine.dispose()


app = FastAPI(title=settings.PROJECT_NAME, lifespan=lifespan)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    """Log HTTP method, path, status code, and latency in milliseconds."""
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        logger.exception(
            "%s %s -> 500 (%.2fms)",
            request.method,
            request.url.path,
            elapsed_ms,
        )
        raise

    elapsed_ms = (time.perf_counter() - start) * 1000.0
    logger.info(
        "%s %s -> %s (%.2fms)",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
    )
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(projects_router)
app.include_router(tickets_router)


@app.exception_handler(OperationalError)
def database_operational_error_handler(
    _request: Request, _exc: OperationalError
) -> JSONResponse:
    """Return a clear 503 response instead of a 500 traceback when DB is down."""
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": "Database unavailable. Make sure PostgreSQL is running (docker compose up -d db)."
        },
    )


@app.get("/")
def root_health_check(db: Session = Depends(get_db)):
    """Return API status and PostgreSQL connection state."""
    db_status = "connected" if _is_db_connected(db) else "disconnected"
    return {"status": "ok", "database": db_status}


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    """Verify application and PostgreSQL database connectivity."""
    if not _is_db_connected(db):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        )
    return {"status": "ok", "database": "connected"}
