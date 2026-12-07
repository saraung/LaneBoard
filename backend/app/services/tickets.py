from datetime import UTC, date, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.project import Project
from app.models.project_member import ProjectMember, ProjectRole
from app.models.subtask import Subtask
from app.models.ticket import (
    Ticket,
    TicketPriority,
    TicketStatus,
    TicketType,
    VALID_TICKET_PRIORITIES,
    VALID_TICKET_STATUSES,
    VALID_TICKET_TYPES,
)

ALLOWED_STATUS_TRANSITIONS: dict[TicketStatus, frozenset[TicketStatus]] = {
    TicketStatus.TODO: frozenset({TicketStatus.IN_PROGRESS}),
    TicketStatus.IN_PROGRESS: frozenset(
        {TicketStatus.TODO, TicketStatus.IN_REVIEW}
    ),
    TicketStatus.IN_REVIEW: frozenset(
        {TicketStatus.IN_PROGRESS, TicketStatus.DONE}
    ),
    TicketStatus.DONE: frozenset({TicketStatus.IN_REVIEW}),
}


class WorkflowError(ValueError):
    """Raised when a ticket operation violates workflow or input rules."""


class ReopenPermissionError(PermissionError):
    """Raised when a non-admin attempts to move a ticket out of Done."""


class StaleVersionError(Exception):
    """Raised when optimistic locking detects a version mismatch."""


def validate_ticket_type(raw: str) -> TicketType:
    if raw not in VALID_TICKET_TYPES:
        raise WorkflowError("Ticket type must be one of: Task, Bug, Story.")
    return TicketType(raw)


def validate_ticket_priority(raw: str) -> TicketPriority:
    if raw not in VALID_TICKET_PRIORITIES:
        raise WorkflowError("Ticket priority must be one of: Low, Medium, High.")
    return TicketPriority(raw)


def validate_ticket_status(raw: str) -> TicketStatus:
    if raw not in VALID_TICKET_STATUSES:
        raise WorkflowError(
            "Ticket status must be one of: To Do, In Progress, In Review, Done."
        )
    return TicketStatus(raw)


def normalize_labels(labels: list[str] | None) -> list[str]:
    if not labels:
        return []
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in labels:
        label = raw.strip()
        if label and label not in seen:
            seen.add(label)
            cleaned.append(label)
    return cleaned


def ensure_project_assignee(
    db: Session,
    *,
    project_id: int,
    assignee_id: int | None,
) -> None:
    if assignee_id is None:
        return
    member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == assignee_id,
        )
    )
    if member is None:
        raise WorkflowError("Assignee must be a member of this project.")


def validate_status_transition(
    db: Session,
    *,
    ticket: Ticket,
    next_status: TicketStatus,
    actor_role: str,
) -> None:
    """Validate workflow step transitions, subtask completion, and Done reopen role."""
    current = TicketStatus(ticket.status)
    if next_status == current:
        return

    if current == TicketStatus.DONE and actor_role != ProjectRole.ADMIN.value:
        raise ReopenPermissionError(
            "Only project admins can move a ticket out of Done."
        )

    allowed = ALLOWED_STATUS_TRANSITIONS.get(current, frozenset())
    if next_status not in allowed:
        raise WorkflowError(
            f"Invalid status transition from '{current.value}' to '{next_status.value}'."
        )

    if next_status == TicketStatus.DONE:
        incomplete_subtask_id = db.scalar(
            select(Subtask.id)
            .where(Subtask.ticket_id == ticket.id, Subtask.is_done.is_(False))
            .limit(1)
        )
        if incomplete_subtask_id is not None:
            raise WorkflowError(
                "Cannot move ticket to Done while any sub-task is incomplete."
            )


def create_ticket(
    db: Session,
    *,
    project_id: int,
    reporter_id: int,
    title: str,
    description: str = "",
    ticket_type: str = TicketType.TASK.value,
    priority: str = TicketPriority.MEDIUM.value,
    status: str = TicketStatus.TODO.value,
    assignee_id: int | None = None,
    labels: list[str] | None = None,
    due_date: date | None = None,
) -> Ticket:
    """Atomically allocate the next per-project ticket number/key and create a ticket."""
    clean_title = title.strip()
    if not clean_title:
        raise WorkflowError("Ticket title cannot be empty.")

    validated_type = validate_ticket_type(ticket_type)
    validated_priority = validate_ticket_priority(priority)
    validated_status = validate_ticket_status(status)
    if validated_status != TicketStatus.TODO:
        raise WorkflowError("New tickets must start in 'To Do' status.")

    ensure_project_assignee(db, project_id=project_id, assignee_id=assignee_id)

    # Atomic increment acquires a row/write lock on the project row in both
    # PostgreSQL and SQLite, guaranteeing race-free sequential ticket numbers.
    row = db.execute(
        update(Project)
        .where(Project.id == project_id)
        .values(next_ticket_number=Project.next_ticket_number + 1)
        .returning(Project.next_ticket_number, Project.key)
    ).one()

    ticket_number = int(row.next_ticket_number)
    project_key = str(row.key)

    ticket = Ticket(
        project_id=project_id,
        ticket_number=ticket_number,
        key=f"{project_key}-{ticket_number}",
        title=clean_title,
        description=description.strip(),
        type=validated_type.value,
        priority=validated_priority.value,
        status=validated_status.value,
        assignee_id=assignee_id,
        reporter_id=reporter_id,
        labels=normalize_labels(labels),
        due_date=due_date,
        version=1,
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return ticket


def update_ticket_with_lock(
    db: Session,
    *,
    ticket: Ticket,
    expected_version: int,
    actor_role: str,
    fields_set: set[str],
    title: str | None = None,
    description: str | None = None,
    ticket_type: str | None = None,
    priority: str | None = None,
    status: str | None = None,
    assignee_id: int | None = None,
    labels: list[str] | None = None,
    due_date: date | None = None,
) -> Ticket:
    """Update a ticket using workflow enforcement and optimistic locking."""
    if ticket.version != expected_version:
        raise StaleVersionError(
            "Ticket was modified by another user. Reload the latest version and try again."
        )

    updates: dict[str, object] = {}

    if "title" in fields_set:
        clean_title = (title or "").strip()
        if not clean_title:
            raise WorkflowError("Ticket title cannot be empty.")
        updates["title"] = clean_title

    if "description" in fields_set:
        updates["description"] = (description or "").strip()

    if "type" in fields_set and ticket_type is not None:
        updates["type"] = validate_ticket_type(ticket_type).value

    if "priority" in fields_set and priority is not None:
        updates["priority"] = validate_ticket_priority(priority).value

    if "status" in fields_set and status is not None:
        next_status = validate_ticket_status(status)
        validate_status_transition(
            db,
            ticket=ticket,
            next_status=next_status,
            actor_role=actor_role,
        )
        updates["status"] = next_status.value

    if "assignee_id" in fields_set:
        ensure_project_assignee(
            db,
            project_id=ticket.project_id,
            assignee_id=assignee_id,
        )
        updates["assignee_id"] = assignee_id

    if "labels" in fields_set:
        updates["labels"] = normalize_labels(labels)

    if "due_date" in fields_set:
        updates["due_date"] = due_date

    updates["version"] = expected_version + 1
    updates["updated_at"] = datetime.now(UTC)

    result = db.execute(
        update(Ticket)
        .where(
            Ticket.id == ticket.id,
            Ticket.project_id == ticket.project_id,
            Ticket.version == expected_version,
        )
        .values(**updates)
    )
    if result.rowcount != 1:
        db.rollback()
        raise StaleVersionError(
            "Ticket was modified by another user. Reload the latest version and try again."
        )

    db.commit()
    db.expire(ticket)
    db.refresh(ticket)
    return ticket
