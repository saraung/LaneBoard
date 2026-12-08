import math
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import (
    get_project_membership,
    require_project_admin,
    require_project_editor,
)
from app.db.database import get_db
from app.models.activity_log import ActivityLog
from app.models.comment import Comment
from app.models.project_member import ProjectMember
from app.models.subtask import Subtask
from app.models.ticket import Ticket
from app.schemas.ticket import (
    ActivityLogResponse,
    CommentCreateRequest,
    CommentResponse,
    CommentUpdateRequest,
    PaginatedTicketsResponse,
    SubtaskCreateRequest,
    SubtaskResponse,
    SubtaskUpdateRequest,
    TicketCreateRequest,
    TicketResponse,
    TicketUpdateRequest,
)
from app.services.tickets import (
    ReopenPermissionError,
    StaleVersionError,
    WorkflowError,
    create_ticket,
    list_filtered_tickets,
    record_activity,
    update_ticket_with_lock,
)

router = APIRouter(
    prefix="/api/projects/{project_id}/tickets",
    tags=["tickets"],
)


def _ticket_query():
    return select(Ticket).options(
        selectinload(Ticket.subtasks),
        joinedload(Ticket.assignee),
        joinedload(Ticket.reporter),
    )


def _get_ticket_or_404(
    db: Session,
    *,
    project_id: int,
    ticket_id: int,
) -> Ticket:
    ticket = db.scalar(
        _ticket_query().where(
            Ticket.id == ticket_id,
            Ticket.project_id == project_id,
        )
    )
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found",
        )
    return ticket


def _get_subtask_or_404(
    db: Session,
    *,
    project_id: int,
    ticket_id: int,
    subtask_id: int,
) -> Subtask:
    _get_ticket_or_404(db, project_id=project_id, ticket_id=ticket_id)
    subtask = db.scalar(
        select(Subtask).where(
            Subtask.id == subtask_id,
            Subtask.ticket_id == ticket_id,
        )
    )
    if subtask is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sub-task not found",
        )
    return subtask


def _get_comment_or_404(
    db: Session,
    *,
    project_id: int,
    ticket_id: int,
    comment_id: int,
) -> Comment:
    _get_ticket_or_404(db, project_id=project_id, ticket_id=ticket_id)
    comment = db.scalar(
        select(Comment)
        .options(joinedload(Comment.author))
        .where(
            Comment.id == comment_id,
            Comment.ticket_id == ticket_id,
        )
    )
    if comment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found",
        )
    return comment


@router.get("", response_model=PaginatedTicketsResponse)
def list_tickets(
    status_filter: str | None = Query(default=None, alias="status"),
    assignee_id: int | None = Query(default=None),
    priority: str | None = Query(default=None),
    ticket_type: str | None = Query(default=None, alias="type"),
    label: str | None = Query(default=None),
    due_date_from: date | None = Query(default=None),
    due_date_to: date | None = Query(default=None),
    q: str | None = Query(default=None),
    sort_by: str = Query(default="ticket_number"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    membership: ProjectMember = Depends(get_project_membership),
    db: Session = Depends(get_db),
):
    """Filter, search, sort, and paginate tickets in a project (any member)."""
    try:
        items, total = list_filtered_tickets(
            db,
            project_id=membership.project_id,
            status=status_filter,
            assignee_id=assignee_id,
            priority=priority,
            ticket_type=ticket_type,
            label=label,
            due_date_from=due_date_from,
            due_date_to=due_date_to,
            q=q,
            sort_by=sort_by,
            sort_dir=sort_dir,
            page=page,
            page_size=page_size,
        )
    except WorkflowError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    total_pages = math.ceil(total / page_size) if total > 0 else 1
    return PaginatedTicketsResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("", response_model=TicketResponse, status_code=status.HTTP_201_CREATED)
def create_project_ticket(
    payload: TicketCreateRequest,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Create a ticket inside a project (admin or member)."""
    try:
        ticket = create_ticket(
            db,
            project_id=membership.project_id,
            reporter_id=membership.user_id,
            title=payload.title,
            description=payload.description,
            ticket_type=payload.type,
            priority=payload.priority,
            status=payload.status,
            assignee_id=payload.assignee_id,
            labels=payload.labels,
            due_date=payload.due_date,
        )
    except WorkflowError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    return _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket.id,
    )


@router.get("/by-key/{ticket_key}", response_model=TicketResponse)
def get_project_ticket_by_key(
    ticket_key: str,
    membership: ProjectMember = Depends(get_project_membership),
    db: Session = Depends(get_db),
):
    """Return a single ticket with sub-tasks by project-scoped key (e.g. PAY-12)."""
    normalized_key = ticket_key.strip().upper()
    ticket = db.scalar(
        _ticket_query().where(
            Ticket.project_id == membership.project_id,
            Ticket.key == normalized_key,
        )
    )
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found",
        )
    return ticket


@router.get("/{ticket_id}", response_model=TicketResponse)
def get_project_ticket(
    ticket_id: int,
    membership: ProjectMember = Depends(get_project_membership),
    db: Session = Depends(get_db),
):
    """Return a single ticket with its sub-tasks (any project member)."""
    return _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
    )


@router.patch("/{ticket_id}", response_model=TicketResponse)
def update_project_ticket(
    ticket_id: int,
    payload: TicketUpdateRequest,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Update a ticket with workflow rules and optimistic locking (admin or member)."""
    ticket = _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
    )

    try:
        updated = update_ticket_with_lock(
            db,
            ticket=ticket,
            expected_version=payload.version,
            actor_id=membership.user_id,
            actor_role=membership.role,
            fields_set=payload.model_fields_set,
            title=payload.title,
            description=payload.description,
            ticket_type=payload.type,
            priority=payload.priority,
            status=payload.status,
            assignee_id=payload.assignee_id,
            labels=payload.labels,
            due_date=payload.due_date,
        )
    except StaleVersionError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except ReopenPermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except WorkflowError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    return _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=updated.id,
    )


@router.delete("/{ticket_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project_ticket(
    ticket_id: int,
    membership: ProjectMember = Depends(require_project_admin),
    db: Session = Depends(get_db),
):
    """Delete a ticket (project admin only)."""
    ticket = _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
    )
    db.delete(ticket)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{ticket_id}/subtasks",
    response_model=SubtaskResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_subtask(
    ticket_id: int,
    payload: SubtaskCreateRequest,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Add a one-level sub-task to a ticket (admin or member)."""
    ticket = _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
    )
    clean_title = payload.title.strip()
    if not clean_title:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sub-task title cannot be empty.",
        )

    subtask = Subtask(ticket_id=ticket.id, title=clean_title, is_done=False)
    db.add(subtask)
    record_activity(
        db,
        ticket_id=ticket.id,
        actor_id=membership.user_id,
        field_name="subtask",
        old_value=None,
        new_value=f"Added: {clean_title}",
    )
    db.commit()
    db.refresh(subtask)
    return subtask


@router.patch("/{ticket_id}/subtasks/{subtask_id}", response_model=SubtaskResponse)
def update_subtask(
    ticket_id: int,
    subtask_id: int,
    payload: SubtaskUpdateRequest,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Update a sub-task title or completion status (admin or member)."""
    subtask = _get_subtask_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
        subtask_id=subtask_id,
    )

    if payload.title is not None:
        clean_title = payload.title.strip()
        if not clean_title:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Sub-task title cannot be empty.",
            )
        if clean_title != subtask.title:
            record_activity(
                db,
                ticket_id=ticket_id,
                actor_id=membership.user_id,
                field_name="subtask",
                old_value=subtask.title,
                new_value=clean_title,
            )
        subtask.title = clean_title

    if payload.is_done is not None and payload.is_done != subtask.is_done:
        old_state = "Done" if subtask.is_done else "Open"
        new_state = "Done" if payload.is_done else "Open"
        record_activity(
            db,
            ticket_id=ticket_id,
            actor_id=membership.user_id,
            field_name="subtask",
            old_value=f"{subtask.title} ({old_state})",
            new_value=f"{subtask.title} ({new_state})",
        )
        subtask.is_done = payload.is_done

    db.commit()
    db.refresh(subtask)
    return subtask


@router.delete(
    "/{ticket_id}/subtasks/{subtask_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_subtask(
    ticket_id: int,
    subtask_id: int,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Delete a sub-task (admin or member)."""
    subtask = _get_subtask_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
        subtask_id=subtask_id,
    )
    record_activity(
        db,
        ticket_id=ticket_id,
        actor_id=membership.user_id,
        field_name="subtask",
        old_value=f"Removed: {subtask.title}",
        new_value=None,
    )
    db.delete(subtask)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{ticket_id}/comments", response_model=list[CommentResponse])
def list_comments(
    ticket_id: int,
    membership: ProjectMember = Depends(get_project_membership),
    db: Session = Depends(get_db),
):
    """List comments for a ticket chronologically (any project member)."""
    _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
    )
    comments = db.scalars(
        select(Comment)
        .options(joinedload(Comment.author))
        .where(Comment.ticket_id == ticket_id)
        .order_by(Comment.created_at.asc(), Comment.id.asc())
    )
    return list(comments)


@router.post(
    "/{ticket_id}/comments",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_comment(
    ticket_id: int,
    payload: CommentCreateRequest,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Add a comment to a ticket (admin or member; viewer blocked with 403)."""
    _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
    )
    clean_body = payload.body.strip()
    if not clean_body:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Comment body cannot be empty.",
        )

    comment = Comment(
        ticket_id=ticket_id,
        author_id=membership.user_id,
        body=clean_body,
    )
    db.add(comment)
    record_activity(
        db,
        ticket_id=ticket_id,
        actor_id=membership.user_id,
        field_name="comment",
        old_value=None,
        new_value=clean_body[:120],
    )
    db.commit()
    return _get_comment_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
        comment_id=comment.id,
    )


@router.patch("/{ticket_id}/comments/{comment_id}", response_model=CommentResponse)
def update_comment(
    ticket_id: int,
    comment_id: int,
    payload: CommentUpdateRequest,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Edit own comment (comment author only; viewer blocked with 403)."""
    comment = _get_comment_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
        comment_id=comment_id,
    )
    if comment.author_id != membership.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the comment author can edit this comment.",
        )

    clean_body = payload.body.strip()
    if not clean_body:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Comment body cannot be empty.",
        )

    if clean_body != comment.body:
        record_activity(
            db,
            ticket_id=ticket_id,
            actor_id=membership.user_id,
            field_name="comment",
            old_value=comment.body[:120],
            new_value=clean_body[:120],
        )
        comment.body = clean_body
        db.commit()

    return _get_comment_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
        comment_id=comment.id,
    )


@router.delete(
    "/{ticket_id}/comments/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_comment(
    ticket_id: int,
    comment_id: int,
    membership: ProjectMember = Depends(require_project_editor),
    db: Session = Depends(get_db),
):
    """Delete own comment (comment author only; viewer blocked with 403)."""
    comment = _get_comment_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
        comment_id=comment_id,
    )
    if comment.author_id != membership.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the comment author can delete this comment.",
        )

    record_activity(
        db,
        ticket_id=ticket_id,
        actor_id=membership.user_id,
        field_name="comment",
        old_value=comment.body[:120],
        new_value=None,
    )
    db.delete(comment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{ticket_id}/activity", response_model=list[ActivityLogResponse])
def list_ticket_activity(
    ticket_id: int,
    membership: ProjectMember = Depends(get_project_membership),
    db: Session = Depends(get_db),
):
    """List chronological activity logs for a ticket (any project member)."""
    _get_ticket_or_404(
        db,
        project_id=membership.project_id,
        ticket_id=ticket_id,
    )
    logs = db.scalars(
        select(ActivityLog)
        .options(joinedload(ActivityLog.actor))
        .where(ActivityLog.ticket_id == ticket_id)
        .order_by(ActivityLog.created_at.asc(), ActivityLog.id.asc())
    )
    return list(logs)
