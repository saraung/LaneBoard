import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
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


def test_create_and_list_only_member_projects(client, db_session):
    alice = _create_user(db_session, "alice@laneboard.dev", "Alice Admin")
    bob = _create_user(db_session, "bob@laneboard.dev", "Bob Outsider")

    create_res = client.post(
        "/api/projects",
        headers=_auth_headers(alice),
        json={
            "name": "Payments Core",
            "key": "pay",
            "description": "Billing and checkout service",
        },
    )
    assert create_res.status_code == 201
    project = create_res.json()
    assert project["name"] == "Payments Core"
    assert project["key"] == "PAY"
    assert project["my_role"] == "admin"
    assert project["member_count"] == 1

    # Duplicate key is rejected
    dup_res = client.post(
        "/api/projects",
        headers=_auth_headers(bob),
        json={"name": "Another Pay", "key": "PAY", "description": ""},
    )
    assert dup_res.status_code == 409

    # Invalid key is rejected with 400
    bad_key = client.post(
        "/api/projects",
        headers=_auth_headers(alice),
        json={"name": "Bad Key", "key": "123", "description": ""},
    )
    assert bad_key.status_code == 400

    # Alice sees her project; Bob does not
    alice_list = client.get("/api/projects", headers=_auth_headers(alice))
    assert alice_list.status_code == 200
    assert [p["key"] for p in alice_list.json()] == ["PAY"]

    bob_list = client.get("/api/projects", headers=_auth_headers(bob))
    assert bob_list.status_code == 200
    assert bob_list.json() == []


def test_non_member_receives_404_without_leaking_project(client, db_session):
    alice = _create_user(db_session, "alice@laneboard.dev", "Alice Admin")
    outsider = _create_user(db_session, "outsider@laneboard.dev", "Eve Outsider")

    res = client.post(
        "/api/projects",
        headers=_auth_headers(alice),
        json={"name": "Secret Ops", "key": "OPS", "description": "Private"},
    )
    project_id = res.json()["id"]

    # Non-member sees identical 404 for existing and nonexistent project IDs
    for target_id in (project_id, 99999):
        assert (
            client.get(
                f"/api/projects/{target_id}",
                headers=_auth_headers(outsider),
            ).status_code
            == 404
        )
        assert (
            client.patch(
                f"/api/projects/{target_id}",
                headers=_auth_headers(outsider),
                json={"name": "Hacked"},
            ).status_code
            == 404
        )
        assert (
            client.get(
                f"/api/projects/{target_id}/members",
                headers=_auth_headers(outsider),
            ).status_code
            == 404
        )
        assert (
            client.post(
                f"/api/projects/{target_id}/members",
                headers=_auth_headers(outsider),
                json={"user_id": outsider.id, "role": "admin"},
            ).status_code
            == 404
        )


def test_role_permissions_viewer_member_and_admin(client, db_session):
    admin_user = _create_user(db_session, "admin@laneboard.dev", "Alice Admin")
    member_user = _create_user(db_session, "member@laneboard.dev", "Bob Member")
    viewer_user = _create_user(db_session, "viewer@laneboard.dev", "Cara Viewer")
    extra_user = _create_user(db_session, "extra@laneboard.dev", "Dan Extra")

    proj_res = client.post(
        "/api/projects",
        headers=_auth_headers(admin_user),
        json={"name": "Core Board", "key": "CORE", "description": "Main"},
    )
    project_id = proj_res.json()["id"]

    # Admin adds member by email and viewer by user_id
    add_member_res = client.post(
        f"/api/projects/{project_id}/members",
        headers=_auth_headers(admin_user),
        json={"email": "MEMBER@laneboard.dev", "role": "member"},
    )
    assert add_member_res.status_code == 201
    assert add_member_res.json()["role"] == "member"

    add_viewer_res = client.post(
        f"/api/projects/{project_id}/members",
        headers=_auth_headers(admin_user),
        json={"user_id": viewer_user.id, "role": "viewer"},
    )
    assert add_viewer_res.status_code == 201
    assert add_viewer_res.json()["role"] == "viewer"

    # Viewer and member can read project and member list
    for user, expected_role in ((viewer_user, "viewer"), (member_user, "member")):
        detail = client.get(
            f"/api/projects/{project_id}",
            headers=_auth_headers(user),
        )
        assert detail.status_code == 200
        assert detail.json()["my_role"] == expected_role

        members = client.get(
            f"/api/projects/{project_id}/members",
            headers=_auth_headers(user),
        )
        assert members.status_code == 200
        assert len(members.json()) == 3

        # Neither viewer nor member can update project or manage members
        assert (
            client.patch(
                f"/api/projects/{project_id}",
                headers=_auth_headers(user),
                json={"name": "Renamed"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/projects/{project_id}/members",
                headers=_auth_headers(user),
                json={"user_id": extra_user.id, "role": "viewer"},
            ).status_code
            == 403
        )
        assert (
            client.patch(
                f"/api/projects/{project_id}/members/{viewer_user.id}",
                headers=_auth_headers(user),
                json={"role": "admin"},
            ).status_code
            == 403
        )
        assert (
            client.delete(
                f"/api/projects/{project_id}/members/{viewer_user.id}",
                headers=_auth_headers(user),
            ).status_code
            == 403
        )

    # Admin can update project info
    patch_res = client.patch(
        f"/api/projects/{project_id}",
        headers=_auth_headers(admin_user),
        json={"name": "Core Platform", "description": "Updated desc"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["name"] == "Core Platform"
    assert patch_res.json()["description"] == "Updated desc"


def test_admin_member_validation_and_last_admin_guard(client, db_session):
    alice = _create_user(db_session, "alice@laneboard.dev", "Alice Admin")
    bob = _create_user(db_session, "bob@laneboard.dev", "Bob Member")

    proj_res = client.post(
        "/api/projects",
        headers=_auth_headers(alice),
        json={"name": "Infra", "key": "INF", "description": ""},
    )
    project_id = proj_res.json()["id"]

    # Invalid role rejected with 400
    bad_role = client.post(
        f"/api/projects/{project_id}/members",
        headers=_auth_headers(alice),
        json={"email": bob.email, "role": "superadmin"},
    )
    assert bad_role.status_code == 400

    # Add Bob as member; duplicate add returns 409
    assert (
        client.post(
            f"/api/projects/{project_id}/members",
            headers=_auth_headers(alice),
            json={"email": bob.email, "role": "member"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/projects/{project_id}/members",
            headers=_auth_headers(alice),
            json={"email": bob.email, "role": "viewer"},
        ).status_code
        == 409
    )

    # Invalid role on PATCH rejected with 400
    assert (
        client.patch(
            f"/api/projects/{project_id}/members/{bob.id}",
            headers=_auth_headers(alice),
            json={"role": "owner"},
        ).status_code
        == 400
    )

    # Cannot demote or remove the last admin
    demote_last = client.patch(
        f"/api/projects/{project_id}/members/{alice.id}",
        headers=_auth_headers(alice),
        json={"role": "member"},
    )
    assert demote_last.status_code == 400

    remove_last = client.delete(
        f"/api/projects/{project_id}/members/{alice.id}",
        headers=_auth_headers(alice),
    )
    assert remove_last.status_code == 400

    # Promote Bob to admin, then Alice can be demoted and Bob removed if needed
    promote_bob = client.patch(
        f"/api/projects/{project_id}/members/{bob.id}",
        headers=_auth_headers(alice),
        json={"role": "admin"},
    )
    assert promote_bob.status_code == 200
    assert promote_bob.json()["role"] == "admin"

    demote_alice = client.patch(
        f"/api/projects/{project_id}/members/{alice.id}",
        headers=_auth_headers(bob),
        json={"role": "member"},
    )
    assert demote_alice.status_code == 200
    assert demote_alice.json()["role"] == "member"

    delete_alice = client.delete(
        f"/api/projects/{project_id}/members/{alice.id}",
        headers=_auth_headers(bob),
    )
    assert delete_alice.status_code == 204
