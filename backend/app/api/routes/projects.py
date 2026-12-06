from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import (
    get_current_user,
    get_project_membership,
    require_project_admin,
)
from app.db.database import get_db
from app.models.project import Project
from app.models.project_member import ProjectMember, ProjectRole
from app.models.user import User
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectMemberCreateRequest,
    ProjectMemberResponse,
    ProjectMemberUpdateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
)
from app.services.projects import (
    add_project_member,
    count_project_admins,
    create_project_with_admin,
    normalize_project_key,
    validate_project_role,
)

router = APIRouter(prefix="/api/projects", tags=["projects"])


def _build_project_response(
    db: Session,
    project: Project,
    my_role: str,
    member_count: int | None = None,
) -> ProjectResponse:
    if member_count is None:
        count_val = db.scalar(
            select(func.count())
            .select_from(ProjectMember)
            .where(ProjectMember.project_id == project.id)
        )
        member_count = int(count_val or 0)

    return ProjectResponse(
        id=project.id,
        name=project.name,
        key=project.key,
        description=project.description,
        created_at=project.created_at,
        my_role=ProjectRole(my_role),
        member_count=member_count,
    )


def _build_member_response(member: ProjectMember, user: User) -> ProjectMemberResponse:
    return ProjectMemberResponse(
        id=member.id,
        project_id=member.project_id,
        user_id=member.user_id,
        email=user.email,
        full_name=user.full_name,
        role=ProjectRole(member.role),
        created_at=member.created_at,
    )


@router.get("", response_model=list[ProjectResponse])
def list_my_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List projects where the authenticated user is a member."""
    member_counts = (
        select(
            ProjectMember.project_id,
            func.count(ProjectMember.id).label("member_count"),
        )
        .group_by(ProjectMember.project_id)
        .subquery()
    )

    rows = db.execute(
        select(Project, ProjectMember.role, member_counts.c.member_count)
        .join(ProjectMember, ProjectMember.project_id == Project.id)
        .join(member_counts, member_counts.c.project_id == Project.id)
        .where(ProjectMember.user_id == current_user.id)
        .order_by(Project.created_at.desc(), Project.id.desc())
    ).all()

    return [
        _build_project_response(
            db,
            project,
            role,
            member_count=int(count),
        )
        for project, role, count in rows
    ]


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a project and assign the authenticated creator as project admin."""
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project name cannot be empty",
        )

    try:
        normalized_key = normalize_project_key(payload.key)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    existing = db.scalar(select(Project).where(Project.key == normalized_key))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Project key '{normalized_key}' is already in use",
        )

    project = create_project_with_admin(
        db,
        name=clean_name,
        key=normalized_key,
        description=payload.description,
        creator_user_id=current_user.id,
    )
    return _build_project_response(
        db,
        project,
        ProjectRole.ADMIN.value,
        member_count=1,
    )


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(
    membership: ProjectMember = Depends(get_project_membership),
    db: Session = Depends(get_db),
):
    """Return details for a project the current user belongs to."""
    project = db.get(Project, membership.project_id)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )
    return _build_project_response(db, project, membership.role)


@router.patch("/{project_id}", response_model=ProjectResponse)
def update_project(
    payload: ProjectUpdateRequest,
    membership: ProjectMember = Depends(require_project_admin),
    db: Session = Depends(get_db),
):
    """Update project metadata (project admin only)."""
    project = db.get(Project, membership.project_id)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    if payload.name is not None:
        clean_name = payload.name.strip()
        if not clean_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Project name cannot be empty",
            )
        project.name = clean_name

    if payload.key is not None:
        try:
            normalized_key = normalize_project_key(payload.key)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc

        existing = db.scalar(
            select(Project).where(
                Project.key == normalized_key,
                Project.id != project.id,
            )
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Project key '{normalized_key}' is already in use",
            )
        project.key = normalized_key

    if payload.description is not None:
        project.description = payload.description.strip()

    db.commit()
    db.refresh(project)
    return _build_project_response(db, project, membership.role)


@router.get("/{project_id}/members", response_model=list[ProjectMemberResponse])
def list_project_members(
    membership: ProjectMember = Depends(get_project_membership),
    db: Session = Depends(get_db),
):
    """List all members of a project (any project member)."""
    rows = db.execute(
        select(ProjectMember, User)
        .join(User, User.id == ProjectMember.user_id)
        .where(ProjectMember.project_id == membership.project_id)
        .order_by(ProjectMember.created_at.asc(), ProjectMember.id.asc())
    ).all()
    return [_build_member_response(member, user) for member, user in rows]


@router.post(
    "/{project_id}/members",
    response_model=ProjectMemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_member_to_project(
    payload: ProjectMemberCreateRequest,
    membership: ProjectMember = Depends(require_project_admin),
    db: Session = Depends(get_db),
):
    """Add an existing user to the project by email or user_id (admin only)."""
    try:
        validated_role = validate_project_role(payload.role)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    if payload.email is None and payload.user_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either email or user_id",
        )

    target_user: User | None = None
    if payload.user_id is not None:
        target_user = db.get(User, payload.user_id)
        if (
            target_user is not None
            and payload.email is not None
            and target_user.email != payload.email.strip().lower()
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provided email and user_id do not match the same user",
            )
    elif payload.email is not None:
        normalized_email = payload.email.strip().lower()
        target_user = db.scalar(select(User).where(User.email == normalized_email))

    if target_user is None or not target_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target user not found",
        )

    existing_member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == membership.project_id,
            ProjectMember.user_id == target_user.id,
        )
    )
    if existing_member is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this project",
        )

    new_member = add_project_member(
        db,
        project_id=membership.project_id,
        user_id=target_user.id,
        role=validated_role,
    )
    return _build_member_response(new_member, target_user)


@router.patch("/{project_id}/members/{user_id}", response_model=ProjectMemberResponse)
def update_project_member_role(
    user_id: int,
    payload: ProjectMemberUpdateRequest,
    membership: ProjectMember = Depends(require_project_admin),
    db: Session = Depends(get_db),
):
    """Update a member's project role (admin only, guards last admin)."""
    try:
        validated_role = validate_project_role(payload.role)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    target_member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == membership.project_id,
            ProjectMember.user_id == user_id,
        )
    )
    if target_member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project member not found",
        )

    if (
        target_member.role == ProjectRole.ADMIN.value
        and validated_role != ProjectRole.ADMIN
        and count_project_admins(db, membership.project_id) <= 1
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project must have at least one admin",
        )

    target_member.role = validated_role.value
    db.commit()
    db.refresh(target_member)

    target_user = db.get(User, target_member.user_id)
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    return _build_member_response(target_member, target_user)


@router.delete(
    "/{project_id}/members/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_project_member(
    user_id: int,
    membership: ProjectMember = Depends(require_project_admin),
    db: Session = Depends(get_db),
):
    """Remove a user from the project (admin only, guards last admin)."""
    target_member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == membership.project_id,
            ProjectMember.user_id == user_id,
        )
    )
    if target_member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project member not found",
        )

    if (
        target_member.role == ProjectRole.ADMIN.value
        and count_project_admins(db, membership.project_id) <= 1
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove the last admin from the project",
        )

    db.delete(target_member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
