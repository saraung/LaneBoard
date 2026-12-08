from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.security import create_access_token, hash_password
from app.db.database import Base, get_db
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


def _create_user(db_session, email: str, full_name: str) -> User:
    user = User(
        email=email,
        full_name=full_name,
        password_hash=hash_password("Pass1234!"),
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def _auth_headers(user: User) -> dict[str, str]:
    token = create_access_token(str(user.id))
    return {"Authorization": f"Bearer {token}"}


def _setup_project_with_roles(client, db_session):
    admin = _create_user(db_session, "admin@laneboard.dev", "Alice Admin")
    member = _create_user(db_session, "member@laneboard.dev", "Bob Member")
    viewer = _create_user(db_session, "viewer@laneboard.dev", "Cara Viewer")
    outsider = _create_user(db_session, "outsider@laneboard.dev", "Eve Outsider")

    proj_res = client.post(
        "/api/projects",
        headers=_auth_headers(admin),
        json={"name": "Payments", "key": "PAY", "description": "Core"},
    )
    assert proj_res.status_code == 201
    project_id = proj_res.json()["id"]

    assert (
        client.post(
            f"/api/projects/{project_id}/members",
            headers=_auth_headers(admin),
            json={"user_id": member.id, "role": "member"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/projects/{project_id}/members",
            headers=_auth_headers(admin),
            json={"user_id": viewer.id, "role": "viewer"},
        ).status_code
        == 201
    )

    return project_id, admin, member, viewer, outsider


def test_ticket_crud_and_assignee_validation(client, db_session):
    project_id, admin, member, _viewer, outsider = _setup_project_with_roles(
        client, db_session
    )

    # Member can create a ticket with labels, due_date, assignee
    create_res = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        json={
            "title": "Fix checkout timeout",
            "description": "Investigate gateway latency",
            "type": "Bug",
            "priority": "High",
            "assignee_id": member.id,
            "labels": ["payments", " urgent ", "payments"],
            "due_date": "2026-12-31",
        },
    )
    assert create_res.status_code == 201
    ticket = create_res.json()
    assert ticket["ticket_number"] == 1
    assert ticket["key"] == "PAY-1"
    assert ticket["type"] == "Bug"
    assert ticket["priority"] == "High"
    assert ticket["status"] == "To Do"
    assert ticket["version"] == 1
    assert ticket["reporter_id"] == member.id
    assert ticket["assignee_id"] == member.id
    assert ticket["labels"] == ["payments", "urgent"]
    assert ticket["due_date"] == "2026-12-31"

    # Non-member cannot be assigned
    bad_assignee = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(admin),
        json={"title": "Invalid assignee", "assignee_id": outsider.id},
    )
    assert bad_assignee.status_code == 400

    # List and fetch ticket
    list_res = client.get(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
    )
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1
    assert [t["key"] for t in list_res.json()["items"]] == ["PAY-1"]

    get_res = client.get(
        f"/api/projects/{project_id}/tickets/{ticket['id']}",
        headers=_auth_headers(member),
    )
    assert get_res.status_code == 200
    assert get_res.json()["key"] == "PAY-1"

    by_key_res = client.get(
        f"/api/projects/{project_id}/tickets/by-key/pay-1",
        headers=_auth_headers(member),
    )
    assert by_key_res.status_code == 200
    assert by_key_res.json()["id"] == ticket["id"]

    assert (
        client.get(
            f"/api/projects/{project_id}/tickets/by-key/PAY-999",
            headers=_auth_headers(member),
        ).status_code
        == 404
    )

    # Clear assignee via PATCH
    patch_res = client.patch(
        f"/api/projects/{project_id}/tickets/{ticket['id']}",
        headers=_auth_headers(member),
        json={"version": 1, "title": "Fix checkout latency", "assignee_id": None},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["version"] == 2
    assert patch_res.json()["title"] == "Fix checkout latency"
    assert patch_res.json()["assignee_id"] is None

    # Member cannot delete ticket (403); admin can delete (204)
    assert (
        client.delete(
            f"/api/projects/{project_id}/tickets/{ticket['id']}",
            headers=_auth_headers(member),
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/projects/{project_id}/tickets/{ticket['id']}",
            headers=_auth_headers(admin),
        ).status_code
        == 204
    )


def test_workflow_transitions_subtasks_and_reopen_permissions(client, db_session):
    project_id, admin, member, _viewer, _outsider = _setup_project_with_roles(
        client, db_session
    )

    ticket = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        json={"title": "Implement webhook signature", "type": "Story"},
    ).json()
    tid = ticket["id"]

    # Add two sub-tasks
    sub1 = client.post(
        f"/api/projects/{project_id}/tickets/{tid}/subtasks",
        headers=_auth_headers(member),
        json={"title": "Verify HMAC header"},
    )
    assert sub1.status_code == 201
    sub2 = client.post(
        f"/api/projects/{project_id}/tickets/{tid}/subtasks",
        headers=_auth_headers(member),
        json={"title": "Add replay check"},
    )
    assert sub2.status_code == 201
    sub1_id = sub1.json()["id"]
    sub2_id = sub2.json()["id"]

    # Invalid jumps from To Do -> In Review or Done are rejected (400)
    for invalid_target in ("In Review", "Done"):
        res = client.patch(
            f"/api/projects/{project_id}/tickets/{tid}",
            headers=_auth_headers(member),
            json={"version": 1, "status": invalid_target},
        )
        assert res.status_code == 400

    # To Do -> In Progress (v1 -> v2)
    res = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 1, "status": "In Progress"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "In Progress"
    assert res.json()["version"] == 2

    # In Progress -> Done jump blocked (400)
    assert (
        client.patch(
            f"/api/projects/{project_id}/tickets/{tid}",
            headers=_auth_headers(member),
            json={"version": 2, "status": "Done"},
        ).status_code
        == 400
    )

    # In Progress -> To Do (back 1 step) allowed, then back to In Progress -> In Review
    res = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 2, "status": "To Do"},
    )
    assert res.status_code == 200
    res = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 3, "status": "In Progress"},
    )
    assert res.status_code == 200
    res = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 4, "status": "In Review"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "In Review"

    # Mark only 1 of 2 sub-tasks done -> moving In Review -> Done blocked (400)
    assert (
        client.patch(
            f"/api/projects/{project_id}/tickets/{tid}/subtasks/{sub1_id}",
            headers=_auth_headers(member),
            json={"is_done": True},
        ).status_code
        == 200
    )
    blocked_done = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 5, "status": "Done"},
    )
    assert blocked_done.status_code == 400

    # Complete remaining sub-task -> In Review -> Done succeeds
    assert (
        client.patch(
            f"/api/projects/{project_id}/tickets/{tid}/subtasks/{sub2_id}",
            headers=_auth_headers(member),
            json={"is_done": True},
        ).status_code
        == 200
    )
    done_res = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 5, "status": "Done"},
    )
    assert done_res.status_code == 200
    assert done_res.json()["status"] == "Done"
    assert done_res.json()["version"] == 6

    # Non-admin member cannot reopen ticket out of Done (403)
    member_reopen = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 6, "status": "In Review"},
    )
    assert member_reopen.status_code == 403

    # Admin cannot jump Done -> To Do (400)
    admin_jump = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(admin),
        json={"version": 6, "status": "To Do"},
    )
    assert admin_jump.status_code == 400

    # Admin can reopen Done -> In Review (v6 -> v7)
    admin_reopen = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(admin),
        json={"version": 6, "status": "In Review"},
    )
    assert admin_reopen.status_code == 200
    assert admin_reopen.json()["status"] == "In Review"
    assert admin_reopen.json()["version"] == 7


def test_optimistic_locking_returns_409_on_stale_version(client, db_session):
    project_id, _admin, member, _viewer, _outsider = _setup_project_with_roles(
        client, db_session
    )

    ticket = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        json={"title": "Initial title"},
    ).json()
    tid = ticket["id"]

    first = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 1, "title": "Updated once"},
    )
    assert first.status_code == 200
    assert first.json()["version"] == 2

    # Stale update using version=1 must fail with 409
    stale = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
        json={"version": 1, "title": "Stale overwrite"},
    )
    assert stale.status_code == 409

    # Verify DB still holds the first update
    latest = client.get(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(member),
    ).json()
    assert latest["title"] == "Updated once"
    assert latest["version"] == 2


def test_viewer_and_non_member_restrictions(client, db_session):
    project_id, _admin, member, viewer, outsider = _setup_project_with_roles(
        client, db_session
    )

    ticket = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        json={"title": "Viewer visibility test"},
    ).json()
    tid = ticket["id"]
    sub = client.post(
        f"/api/projects/{project_id}/tickets/{tid}/subtasks",
        headers=_auth_headers(member),
        json={"title": "Sub 1"},
    ).json()
    sid = sub["id"]

    # Viewer can read tickets list and detail
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets",
            headers=_auth_headers(viewer),
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets/{tid}",
            headers=_auth_headers(viewer),
        ).status_code
        == 200
    )

    # Viewer gets 403 on all ticket and subtask mutations
    assert (
        client.post(
            f"/api/projects/{project_id}/tickets",
            headers=_auth_headers(viewer),
            json={"title": "Blocked"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/projects/{project_id}/tickets/{tid}",
            headers=_auth_headers(viewer),
            json={"version": 1, "title": "Blocked"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/projects/{project_id}/tickets/{tid}/subtasks",
            headers=_auth_headers(viewer),
            json={"title": "Blocked"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/projects/{project_id}/tickets/{tid}/subtasks/{sid}",
            headers=_auth_headers(viewer),
            json={"is_done": True},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/projects/{project_id}/tickets/{tid}/subtasks/{sid}",
            headers=_auth_headers(viewer),
        ).status_code
        == 403
    )

    # Non-member gets 404 everywhere
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets",
            headers=_auth_headers(outsider),
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets/{tid}",
            headers=_auth_headers(outsider),
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/projects/{project_id}/tickets",
            headers=_auth_headers(outsider),
            json={"title": "Blocked"},
        ).status_code
        == 404
    )


def test_50_parallel_ticket_creations_produce_unique_keys(tmp_path, monkeypatch):
    db_file = tmp_path / "parallel_tickets.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False, "timeout": 30},
    )

    @event.listens_for(engine, "connect")
    def _configure_sqlite(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=30000")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _begin_immediate(conn):
        # Prevent SQLite deferred read-to-write lock upgrade deadlocks under threads.
        conn.exec_driver_sql("BEGIN IMMEDIATE")

    SessionFactory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = SessionFactory()
        try:
            yield db
        finally:
            db.close()

    def skip_startup_db():
        raise OperationalError("SELECT 1", {}, Exception("skipped in unit test"))

    monkeypatch.setattr(main_module, "check_db_connection", skip_startup_db)
    app.dependency_overrides[get_db] = override_get_db

    try:
        with SessionFactory() as seed_db:
            user = _create_user(seed_db, "concurrent@laneboard.dev", "Parallel User")
            headers = _auth_headers(user)

        with TestClient(app) as setup_client:
            proj_res = setup_client.post(
                "/api/projects",
                headers=headers,
                json={"name": "Concurrency", "key": "CON", "description": ""},
            )
            assert proj_res.status_code == 201
            project_id = proj_res.json()["id"]

        def create_one(idx: int):
            with TestClient(app) as thread_client:
                return thread_client.post(
                    f"/api/projects/{project_id}/tickets",
                    headers=headers,
                    json={"title": f"Parallel ticket {idx}"},
                )

        with ThreadPoolExecutor(max_workers=16) as pool:
            responses = list(pool.map(create_one, range(50)))

        assert all(r.status_code == 201 for r in responses)
        payloads = [r.json() for r in responses]
        ticket_numbers = sorted(item["ticket_number"] for item in payloads)
        keys = {item["key"] for item in payloads}

        assert ticket_numbers == list(range(1, 51))
        assert len(keys) == 50
        assert keys == {f"CON-{i}" for i in range(1, 51)}
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
