import logging

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.config import settings
from app.core.security import hash_password
from app.db.database import Base, get_db
from app.db.init_db import seed_demo_user
import app.main as main_module
from app.main import app
from app.models.user import User


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db_session, monkeypatch):
    def override_get_db():
        yield db_session

    def skip_startup_db():
        raise OperationalError("SELECT 1", {}, Exception("skipped in unit test"))

    monkeypatch.setattr(main_module, "check_db_connection", skip_startup_db)
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def active_user(db_session):
    user = User(
        email="alice@laneboard.dev",
        full_name="Alice Tester",
        password_hash=hash_password("SecretPass123!"),
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def test_health_ok(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


def test_health_unavailable_when_db_fails(client, db_session, monkeypatch):
    def fail_execute(*_args, **_kwargs):
        raise OperationalError("SELECT 1", {}, Exception("down"))

    monkeypatch.setattr(db_session, "execute", fail_execute)
    response = client.get("/health")
    assert response.status_code == 503


def test_password_is_hashed_with_argon2(active_user):
    assert active_user.password_hash != "SecretPass123!"
    assert active_user.password_hash.startswith("$argon2")


def test_me_requires_authentication(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 401


def test_login_me_refresh_and_logout_flow(client, active_user):
    # Login with uppercase email to verify normalization
    login_res = client.post(
        "/api/auth/login",
        json={"email": "ALICE@LaneBoard.dev", "password": "SecretPass123!"},
    )
    assert login_res.status_code == 200
    data = login_res.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "alice@laneboard.dev"
    assert data["user"]["full_name"] == "Alice Tester"
    assert "password_hash" not in data["user"]

    access_token = data["access_token"]
    refresh_token = data["refresh_token"]

    # Access protected /me endpoint
    me_res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "alice@laneboard.dev"

    # Refresh token cannot be used as access token
    wrong_type_res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {refresh_token}"},
    )
    assert wrong_type_res.status_code == 401

    # Refresh rotates tokens
    refresh_res = client.post(
        "/api/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert refresh_res.status_code == 200
    refreshed = refresh_res.json()
    assert refreshed["access_token"]
    assert refreshed["refresh_token"] != refresh_token

    # Reusing rotated refresh token fails
    reuse_res = client.post(
        "/api/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert reuse_res.status_code == 401

    # Logout revokes the new refresh token
    logout_res = client.post(
        "/api/auth/logout",
        json={"refresh_token": refreshed["refresh_token"]},
    )
    assert logout_res.status_code == 200

    post_logout_refresh = client.post(
        "/api/auth/refresh",
        json={"refresh_token": refreshed["refresh_token"]},
    )
    assert post_logout_refresh.status_code == 401


def test_login_invalid_credentials_and_inactive_user(client, db_session, active_user):
    bad_pw = client.post(
        "/api/auth/login",
        json={"email": "alice@laneboard.dev", "password": "wrong"},
    )
    assert bad_pw.status_code == 401

    user = db_session.scalar(select(User).where(User.id == active_user.id))
    user.is_active = False
    db_session.commit()

    inactive_res = client.post(
        "/api/auth/login",
        json={"email": "alice@laneboard.dev", "password": "SecretPass123!"},
    )
    assert inactive_res.status_code == 401


def test_seed_demo_user_is_idempotent_and_can_login(client, db_session):
    seed_demo_user(db_session)
    seed_demo_user(db_session)

    users = db_session.scalars(select(User)).all()
    assert len(users) == 1
    assert users[0].email == settings.DEMO_USER_EMAIL

    login_res = client.post(
        "/api/auth/login",
        json={
            "email": settings.DEMO_USER_EMAIL,
            "password": settings.DEMO_USER_PASSWORD,
        },
    )
    assert login_res.status_code == 200


def test_login_returns_503_when_database_is_unreachable(
    client, db_session, monkeypatch
):
    def fail_scalar(*_args, **_kwargs):
        raise OperationalError("SELECT 1", {}, Exception("connection timeout"))

    monkeypatch.setattr(db_session, "scalar", fail_scalar)
    res = client.post(
        "/api/auth/login",
        json={"email": "demo@laneboard.dev", "password": "DemoPass123!"},
    )
    assert res.status_code == 503
    assert "Database unavailable" in res.json()["detail"]


def test_request_logging_middleware_logs_method_path_status_and_timing(client, caplog):
    with caplog.at_level(logging.INFO, logger="app.main"):
        res = client.get("/health")
    assert res.status_code == 200
    assert any(
        "GET /health -> 200" in record.message and "ms)" in record.message
        for record in caplog.records
    )
