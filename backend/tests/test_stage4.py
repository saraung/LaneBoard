from datetime import date
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, insert, select, type_coerce
from sqlalchemy.dialects import postgresql
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.security import create_access_token, hash_password
from app.db.database import Base, get_db
import app.main as main_module
from app.main import app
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
    return {"Authorization": f"Bearer {create_access_token(str(user.id))}"}


def _setup_project(client, db_session):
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


def test_comments_permissions_and_author_ownership(client, db_session):
    project_id, admin, member, viewer, outsider = _setup_project(client, db_session)

    ticket = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        json={"title": "Investigate webhook retries"},
    ).json()
    tid = ticket["id"]

    # Member adds a comment
    c1_res = client.post(
        f"/api/projects/{project_id}/tickets/{tid}/comments",
        headers=_auth_headers(member),
        json={"body": "Reproduced locally on staging payload."},
    )
    assert c1_res.status_code == 201
    c1 = c1_res.json()
    assert c1["author"]["id"] == member.id
    assert c1["body"] == "Reproduced locally on staging payload."

    # Viewer can read comments, but cannot add/edit/delete (403)
    list_viewer = client.get(
        f"/api/projects/{project_id}/tickets/{tid}/comments",
        headers=_auth_headers(viewer),
    )
    assert list_viewer.status_code == 200
    assert len(list_viewer.json()) == 1

    assert (
        client.post(
            f"/api/projects/{project_id}/tickets/{tid}/comments",
            headers=_auth_headers(viewer),
            json={"body": "Viewer comment"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/projects/{project_id}/tickets/{tid}/comments/{c1['id']}",
            headers=_auth_headers(viewer),
            json={"body": "Viewer edit"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/projects/{project_id}/tickets/{tid}/comments/{c1['id']}",
            headers=_auth_headers(viewer),
        ).status_code
        == 403
    )

    # Another user (even admin) cannot edit or delete someone else's comment (403)
    assert (
        client.patch(
            f"/api/projects/{project_id}/tickets/{tid}/comments/{c1['id']}",
            headers=_auth_headers(admin),
            json={"body": "Admin edit"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/projects/{project_id}/tickets/{tid}/comments/{c1['id']}",
            headers=_auth_headers(admin),
        ).status_code
        == 403
    )

    # Non-member receives 404
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets/{tid}/comments",
            headers=_auth_headers(outsider),
        ).status_code
        == 404
    )

    # Author can edit and delete their own comment
    edit_res = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}/comments/{c1['id']}",
        headers=_auth_headers(member),
        json={"body": "Updated: root cause is missing idempotency key."},
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["body"] == "Updated: root cause is missing idempotency key."

    del_res = client.delete(
        f"/api/projects/{project_id}/tickets/{tid}/comments/{c1['id']}",
        headers=_auth_headers(member),
    )
    assert del_res.status_code == 204
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets/{tid}/comments",
            headers=_auth_headers(member),
        ).json()
        == []
    )


def test_activity_history_records_create_updates_subtasks_and_comments(
    client, db_session
):
    project_id, admin, member, viewer, outsider = _setup_project(client, db_session)

    ticket = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        json={"title": "Add invoice PDF export", "priority": "Low"},
    ).json()
    tid = ticket["id"]

    # Update multiple fields; keep title identical so no spurious title entry
    upd_res = client.patch(
        f"/api/projects/{project_id}/tickets/{tid}",
        headers=_auth_headers(admin),
        json={
            "version": 1,
            "title": "Add invoice PDF export",
            "priority": "High",
            "status": "In Progress",
            "assignee_id": member.id,
            "labels": ["billing", "pdf"],
            "due_date": "2026-12-20",
        },
    )
    assert upd_res.status_code == 200

    # Add and toggle a sub-task
    sub = client.post(
        f"/api/projects/{project_id}/tickets/{tid}/subtasks",
        headers=_auth_headers(member),
        json={"title": "Design template"},
    ).json()
    client.patch(
        f"/api/projects/{project_id}/tickets/{tid}/subtasks/{sub['id']}",
        headers=_auth_headers(member),
        json={"is_done": True},
    )

    # Add a comment
    client.post(
        f"/api/projects/{project_id}/tickets/{tid}/comments",
        headers=_auth_headers(admin),
        json={"body": "Looks good to ship."},
    )

    # Viewer can read activity; outsider gets 404
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets/{tid}/activity",
            headers=_auth_headers(outsider),
        ).status_code
        == 404
    )

    act_res = client.get(
        f"/api/projects/{project_id}/tickets/{tid}/activity",
        headers=_auth_headers(viewer),
    )
    assert act_res.status_code == 200
    logs = act_res.json()

    fields = [entry["field_name"] for entry in logs]
    assert "created" in fields
    assert "title" not in fields
    assert "priority" in fields
    assert "status" in fields
    assert "assignee" in fields
    assert "labels" in fields
    assert "due_date" in fields
    assert "subtask" in fields
    assert "comment" in fields

    priority_entry = next(e for e in logs if e["field_name"] == "priority")
    assert priority_entry["old_value"] == "Low"
    assert priority_entry["new_value"] == "High"
    assert priority_entry["actor"]["id"] == admin.id


def test_filtering_search_sorting_pagination_and_project_isolation(
    client, db_session
):
    project_id, admin, member, _viewer, outsider = _setup_project(client, db_session)

    # Outsider creates a separate project that members of PAY cannot access
    other_proj_id = client.post(
        "/api/projects",
        headers=_auth_headers(outsider),
        json={"name": "Mobile", "key": "MOB", "description": ""},
    ).json()["id"]
    client.post(
        f"/api/projects/{other_proj_id}/tickets",
        headers=_auth_headers(outsider),
        json={"title": "Secret checkout crash", "priority": "High"},
    )

    t1 = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(admin),
        json={
            "title": "Checkout 500 error",
            "description": "Occurs when coupon is empty",
            "type": "Bug",
            "priority": "High",
            "assignee_id": member.id,
            "labels": ["checkout", "p0"],
            "due_date": "2026-12-10",
        },
    ).json()
    t2 = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(admin),
        json={
            "title": "Refactor checkout telemetry",
            "description": "Emit timing metrics",
            "type": "Task",
            "priority": "Low",
            "assignee_id": admin.id,
            "labels": ["checkout"],
            "due_date": "2026-12-25",
        },
    ).json()
    t3 = client.post(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(admin),
        json={
            "title": "Refund button alignment",
            "description": "100% width on mobile",
            "type": "Story",
            "priority": "Medium",
            "assignee_id": member.id,
            "labels": ["ui"],
            "due_date": "2026-12-15",
        },
    ).json()

    # Move t1 to In Progress
    client.patch(
        f"/api/projects/{project_id}/tickets/{t1['id']}",
        headers=_auth_headers(member),
        json={"version": 1, "status": "In Progress"},
    )

    # Combined AND filters: status + priority + type + assignee + label + due range + q
    res = client.get(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        params={
            "status": "In Progress",
            "priority": "High",
            "type": "Bug",
            "assignee_id": member.id,
            "label": "checkout",
            "due_date_from": "2026-12-01",
            "due_date_to": "2026-12-12",
            "q": "coupon",
        },
    )
    assert res.status_code == 200
    assert res.json()["total"] == 1
    assert [item["key"] for item in res.json()["items"]] == [t1["key"]]

    # Search q with literal '%' does not match everything
    pct_res = client.get(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        params={"q": "100%"},
    )
    assert pct_res.status_code == 200
    assert [item["key"] for item in pct_res.json()["items"]] == [t3["key"]]

    # Priority sort desc -> High (t1), Medium (t3), Low (t2)
    sorted_res = client.get(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        params={"sort_by": "priority", "sort_dir": "desc"},
    )
    assert sorted_res.status_code == 200
    assert [item["key"] for item in sorted_res.json()["items"]] == [
        t1["key"],
        t3["key"],
        t2["key"],
    ]

    # Pagination
    p1 = client.get(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        params={"sort_by": "ticket_number", "sort_dir": "asc", "page": 1, "page_size": 2},
    ).json()
    p2 = client.get(
        f"/api/projects/{project_id}/tickets",
        headers=_auth_headers(member),
        params={"sort_by": "ticket_number", "sort_dir": "asc", "page": 2, "page_size": 2},
    ).json()
    assert p1["total"] == 3
    assert p1["total_pages"] == 2
    assert [i["key"] for i in p1["items"]] == [t1["key"], t2["key"]]
    assert [i["key"] for i in p2["items"]] == [t3["key"]]

    # Project isolation: member cannot view or search outsider's project
    assert (
        client.get(
            f"/api/projects/{other_proj_id}/tickets",
            headers=_auth_headers(member),
            params={"q": "checkout"},
        ).status_code
        == 404
    )

    # Invalid sort/filter values rejected cleanly with 400
    assert (
        client.get(
            f"/api/projects/{project_id}/tickets",
            headers=_auth_headers(member),
            params={"sort_by": "DROP TABLE tickets"},
        ).status_code
        == 400
    )


def test_filtered_query_performance_under_300ms_with_10000_tickets(
    tmp_path, monkeypatch
):
    db_file = tmp_path / "perf_10k.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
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
        with SessionFactory() as db:
            user = _create_user(db, "perf@laneboard.dev", "Perf User")
            headers = _auth_headers(user)

        with TestClient(app) as test_client:
            project_id = test_client.post(
                "/api/projects",
                headers=headers,
                json={"name": "Scale", "key": "SCL", "description": ""},
            ).json()["id"]

            statuses = ("In Progress", "To Do", "In Review", "Done")
            priorities = ("High", "Low", "Medium")
            types = ("Bug", "Task", "Story")
            rows = [
                {
                    "project_id": project_id,
                    "ticket_number": i,
                    "key": f"SCL-{i}",
                    "title": f"Scale issue {i} {'gateway' if i % 20 == 0 else 'worker'}",
                    "description": f"Benchmark payload {i}",
                    "type": types[i % 5] if i % 5 < 3 else "Task",
                    "priority": priorities[i % 3],
                    "status": statuses[i % 4],
                    "assignee_id": user.id if i % 2 == 0 else None,
                    "reporter_id": user.id,
                    "labels": ["perf", "payments"] if i % 10 == 0 else ["general"],
                    "due_date": date(2026, 12, (i % 28) + 1),
                    "version": 1,
                }
                for i in range(1, 10001)
            ]

            with SessionFactory() as db:
                db.execute(insert(Ticket), rows)
                db.commit()

            start = time.perf_counter()
            res = test_client.get(
                f"/api/projects/{project_id}/tickets",
                headers=headers,
                params={
                    "status": "In Progress",
                    "priority": "High",
                    "type": "Bug",
                    "assignee_id": user.id,
                    "q": "gateway",
                    "sort_by": "due_date",
                    "sort_dir": "asc",
                    "page": 1,
                    "page_size": 25,
                },
            )
            elapsed_ms = (time.perf_counter() - start) * 1000.0

            assert res.status_code == 200
            assert res.json()["total"] > 0
            assert len(res.json()["items"]) <= 25
            assert elapsed_ms < 300.0, f"Query took {elapsed_ms:.1f}ms (>= 300ms)"
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def test_postgresql_label_filter_compiles_to_jsonb_contains():
    stmt = select(Ticket.id).where(
        type_coerce(Ticket.labels, JSONB).contains(["payments"])
    )
    compiled = str(stmt.compile(dialect=postgresql.dialect()))
    assert "@>" in compiled
    assert "LIKE" not in compiled
