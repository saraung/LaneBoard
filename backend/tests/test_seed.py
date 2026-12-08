import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.security import verify_password
from app.db.database import Base, get_db
from app.db.seed import SEED_USERS, format_seed_report, seed_sample_data
import app.main as main_module
from app.main import app
from app.models.activity_log import ActivityLog
from app.models.comment import Comment
from app.models.project import Project
from app.models.project_member import ProjectMember
from app.models.subtask import Subtask
from app.models.ticket import Ticket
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


def _table_counts(db) -> dict[str, int]:
    return {
        "users": int(db.scalar(select(func.count(User.id))) or 0),
        "projects": int(db.scalar(select(func.count(Project.id))) or 0),
        "members": int(db.scalar(select(func.count(ProjectMember.id))) or 0),
        "tickets": int(db.scalar(select(func.count(Ticket.id))) or 0),
        "subtasks": int(db.scalar(select(func.count(Subtask.id))) or 0),
        "comments": int(db.scalar(select(func.count(Comment.id))) or 0),
        "activities": int(db.scalar(select(func.count(ActivityLog.id))) or 0),
    }


def test_seed_populates_expected_data_and_is_idempotent(db_session):
    first = seed_sample_data(db_session)
    assert first.users_created == 6
    assert first.projects_created == 2
    assert first.memberships_created == 12
    assert first.tickets_created == 200
    assert first.subtasks_created > 0
    assert first.comments_created > 0
    assert first.activities_created > 0

    counts_after_first = _table_counts(db_session)
    assert counts_after_first["users"] == 6
    assert counts_after_first["projects"] == 2
    assert counts_after_first["members"] == 12
    assert counts_after_first["tickets"] == 200

    # Verify passwords are hashed (Argon2) and verify cleanly
    for spec in SEED_USERS:
        user = db_session.scalar(select(User).where(User.email == spec.email))
        assert user is not None
        assert user.password_hash.startswith("$argon2")
        assert verify_password(spec.password, user.password_hash)

    # Verify all 3 roles exist across memberships
    roles = set(db_session.scalars(select(ProjectMember.role)).all())
    assert roles == {"admin", "member", "viewer"}

    # Verify Done tickets have no incomplete sub-tasks
    done_incomplete = db_session.scalar(
        select(func.count(Subtask.id))
        .join(Ticket, Ticket.id == Subtask.ticket_id)
        .where(Ticket.status == "Done", Subtask.is_done.is_(False))
    )
    assert done_incomplete == 0

    # Re-run multiple times (simulating repeated container restarts) -> strictly idempotent
    for _attempt in range(2):
        repeat = seed_sample_data(db_session)
        assert repeat.users_created == 0
        assert repeat.users_existing == 6
        assert repeat.projects_created == 0
        assert repeat.projects_existing == 2
        assert repeat.memberships_created == 0
        assert repeat.tickets_created == 0
        assert repeat.tickets_existing == 200
        assert repeat.subtasks_created == 0
        assert repeat.comments_created == 0
        assert repeat.activities_created == 0
        assert _table_counts(db_session) == counts_after_first

    # Verify exact PAY-1..100 / WEB-1..100 keys and synchronized next_ticket_number counters
    for key in ("PAY", "WEB"):
        proj = db_session.scalar(select(Project).where(Project.key == key))
        assert proj is not None
        assert proj.next_ticket_number == 100
        proj_keys = db_session.scalars(
            select(Ticket.key).where(Ticket.project_id == proj.id)
        ).all()
        assert len(proj_keys) == 100
        assert set(proj_keys) == {f"{key}-{i}" for i in range(1, 101)}

    report = format_seed_report(repeat)
    for spec in SEED_USERS:
        assert spec.email in report
        assert spec.password in report


def test_seeded_users_login_and_ticket_counters_do_not_collide(
    client, db_session
):
    seed_sample_data(db_session)

    # Every seeded user can log in via API
    tokens: dict[str, str] = {}
    for spec in SEED_USERS:
        login_res = client.post(
            "/api/auth/login",
            json={"email": spec.email, "password": spec.password},
        )
        assert login_res.status_code == 200
        tokens[spec.email] = login_res.json()["access_token"]

    admin_headers = {"Authorization": f"Bearer {tokens['demo@laneboard.dev']}"}
    projects = client.get("/api/projects", headers=admin_headers).json()
    by_key = {proj["key"]: proj for proj in projects}
    assert set(by_key.keys()) == {"PAY", "WEB"}

    # Subsequent ticket creations get PAY-101 and WEB-101 without key collisions
    pay_101 = client.post(
        f"/api/projects/{by_key['PAY']['id']}/tickets",
        headers=admin_headers,
        json={"title": "Post-seed PAY ticket"},
    )
    assert pay_101.status_code == 201
    assert pay_101.json()["key"] == "PAY-101"
    assert pay_101.json()["ticket_number"] == 101

    web_101 = client.post(
        f"/api/projects/{by_key['WEB']['id']}/tickets",
        headers=admin_headers,
        json={"title": "Post-seed WEB ticket"},
    )
    assert web_101.status_code == 201
    assert web_101.json()["key"] == "WEB-101"
    assert web_101.json()["ticket_number"] == 101

    # Re-running seed after creating PAY-101 keeps next_ticket_number at >= 101
    seed_sample_data(db_session)
    pay_102 = client.post(
        f"/api/projects/{by_key['PAY']['id']}/tickets",
        headers=admin_headers,
        json={"title": "Post-reseed PAY ticket"},
    )
    assert pay_102.status_code == 201
    assert pay_102.json()["key"] == "PAY-102"
    assert pay_102.json()["ticket_number"] == 102
