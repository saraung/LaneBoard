import re

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.project import Project
from app.models.project_member import ProjectMember, ProjectRole, VALID_PROJECT_ROLES

PROJECT_KEY_PATTERN = re.compile(r"^[A-Z][A-Z0-9]{1,9}$")


def normalize_project_key(raw_key: str) -> str:
    """Normalize and validate an uppercase short project key (e.g. PAY)."""
    key = raw_key.strip().upper()
    if not PROJECT_KEY_PATTERN.match(key):
        raise ValueError(
            "Project key must be 2 to 10 uppercase letters/numbers starting with a letter."
        )
    return key


def validate_project_role(raw_role: str) -> ProjectRole:
    """Validate and convert a role string into ProjectRole."""
    normalized = raw_role.strip().lower()
    if normalized not in VALID_PROJECT_ROLES:
        raise ValueError("Role must be one of: admin, member, viewer.")
    return ProjectRole(normalized)


def create_project_with_admin(
    db: Session,
    *,
    name: str,
    key: str,
    description: str,
    creator_user_id: int,
) -> Project:
    """Create a new project and assign its creator as an admin member."""
    normalized_key = normalize_project_key(key)
    project = Project(
        name=name.strip(),
        key=normalized_key,
        description=description.strip(),
    )
    db.add(project)
    db.flush()

    membership = ProjectMember(
        project_id=project.id,
        user_id=creator_user_id,
        role=ProjectRole.ADMIN.value,
    )
    db.add(membership)
    db.commit()
    db.refresh(project)
    return project


def add_project_member(
    db: Session,
    *,
    project_id: int,
    user_id: int,
    role: ProjectRole | str,
) -> ProjectMember:
    """Add an existing user to a project with the specified role."""
    validated_role = validate_project_role(str(role))
    membership = ProjectMember(
        project_id=project_id,
        user_id=user_id,
        role=validated_role.value,
    )
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return membership


def count_project_admins(db: Session, project_id: int) -> int:
    """Return the number of admin members currently assigned to a project."""
    count = db.scalar(
        select(func.count())
        .select_from(ProjectMember)
        .where(
            ProjectMember.project_id == project_id,
            ProjectMember.role == ProjectRole.ADMIN.value,
        )
    )
    return int(count or 0)
