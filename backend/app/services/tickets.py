from datetime import UTC, date, datetime

from sqlalchemy import (
    case,
    exists,
    func,
    literal_column,
    or_,
    select,
    type_coerce,
    update,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.activity_log import ActivityLog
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
from app.models.user import User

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

ALLOWED_SORT_FIELDS: frozenset[str] = frozenset(
    {
        "created_at",
        "updated_at",
        "due_date",
        "priority",
        "ticket_number",
        "status",
        "title",
    }
)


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


def record_activity(
    db: Session,
    *,
    ticket_id: int,
    actor_id: int,
    field_name: str,
    old_value: str | None,
    new_value: str | None,
) -> ActivityLog:
    """Add an ActivityLog entry to the current session (caller commits)."""
    entry = ActivityLog(
        ticket_id=ticket_id,
        actor_id=actor_id,
        field_name=field_name,
        old_value=old_value,
        new_value=new_value,
    )
    db.add(entry)
    return entry


def _format_assignee_name(db: Session, user_id: int | None) -> str:
    if user_id is None:
        return "Unassigned"
    user = db.get(User, user_id)
    return user.full_name if user is not None else f"User #{user_id}"


def _format_labels(labels: list[str] | None) -> str | None:
    if not labels:
        return None
    return ", ".join(labels)


def _format_date(value: date | None) -> str | None:
    return value.isoformat() if value is not None else None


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
    db.flush()

    record_activity(
        db,
        ticket_id=ticket.id,
        actor_id=reporter_id,
        field_name="created",
        old_value=None,
        new_value=ticket.key,
    )

    db.commit()
    db.refresh(ticket)
    return ticket


def update_ticket_with_lock(
    db: Session,
    *,
    ticket: Ticket,
    expected_version: int,
    actor_id: int,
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
    """Update a ticket using workflow enforcement, optimistic locking, and activity logging."""
    if ticket.version != expected_version:
        raise StaleVersionError(
            "Ticket was modified by another user. Reload the latest version and try again."
        )

    updates: dict[str, object] = {}
    changes: list[tuple[str, str | None, str | None]] = []

    if "title" in fields_set:
        clean_title = (title or "").strip()
        if not clean_title:
            raise WorkflowError("Ticket title cannot be empty.")
        if clean_title != ticket.title:
            changes.append(("title", ticket.title, clean_title))
        updates["title"] = clean_title

    if "description" in fields_set:
        clean_desc = (description or "").strip()
        if clean_desc != ticket.description:
            changes.append(("description", ticket.description or None, clean_desc or None))
        updates["description"] = clean_desc

    if "type" in fields_set and ticket_type is not None:
        validated_type = validate_ticket_type(ticket_type).value
        if validated_type != ticket.type:
            changes.append(("type", ticket.type, validated_type))
        updates["type"] = validated_type

    if "priority" in fields_set and priority is not None:
        validated_priority = validate_ticket_priority(priority).value
        if validated_priority != ticket.priority:
            changes.append(("priority", ticket.priority, validated_priority))
        updates["priority"] = validated_priority

    if "status" in fields_set and status is not None:
        next_status = validate_ticket_status(status)
        validate_status_transition(
            db,
            ticket=ticket,
            next_status=next_status,
            actor_role=actor_role,
        )
        if next_status.value != ticket.status:
            changes.append(("status", ticket.status, next_status.value))
        updates["status"] = next_status.value

    if "assignee_id" in fields_set:
        ensure_project_assignee(
            db,
            project_id=ticket.project_id,
            assignee_id=assignee_id,
        )
        if assignee_id != ticket.assignee_id:
            changes.append(
                (
                    "assignee",
                    _format_assignee_name(db, ticket.assignee_id),
                    _format_assignee_name(db, assignee_id),
                )
            )
        updates["assignee_id"] = assignee_id

    if "labels" in fields_set:
        normalized_labels = normalize_labels(labels)
        if normalized_labels != list(ticket.labels or []):
            changes.append(
                (
                    "labels",
                    _format_labels(ticket.labels),
                    _format_labels(normalized_labels),
                )
            )
        updates["labels"] = normalized_labels

    if "due_date" in fields_set:
        if due_date != ticket.due_date:
            changes.append(
                (
                    "due_date",
                    _format_date(ticket.due_date),
                    _format_date(due_date),
                )
            )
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

    for field_name, old_val, new_val in changes:
        record_activity(
            db,
            ticket_id=ticket.id,
            actor_id=actor_id,
            field_name=field_name,
            old_value=old_val,
            new_value=new_val,
        )

    db.commit()
    db.expire(ticket)
    db.refresh(ticket)
    return ticket


def list_filtered_tickets(
    db: Session,
    *,
    project_id: int,
    status: str | None = None,
    assignee_id: int | None = None,
    priority: str | None = None,
    ticket_type: str | None = None,
    label: str | None = None,
    due_date_from: date | None = None,
    due_date_to: date | None = None,
    q: str | None = None,
    sort_by: str = "ticket_number",
    sort_dir: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Ticket], int]:
    """Query project tickets with parameterized AND filters, sorting, and pagination."""
    filters = [Ticket.project_id == project_id]

    if status is not None and status.strip():
        filters.append(Ticket.status == validate_ticket_status(status.strip()).value)

    if priority is not None and priority.strip():
        filters.append(
            Ticket.priority == validate_ticket_priority(priority.strip()).value
        )

    if ticket_type is not None and ticket_type.strip():
        filters.append(Ticket.type == validate_ticket_type(ticket_type.strip()).value)

    if assignee_id is not None:
        filters.append(Ticket.assignee_id == assignee_id)

    if label is not None and label.strip():
        clean_label = label.strip()
        dialect_name = db.get_bind().dialect.name
        if dialect_name == "postgresql":
            filters.append(type_coerce(Ticket.labels, JSONB).contains([clean_label]))
        else:
            json_items = func.json_each(Ticket.labels).table_valued("value")
            filters.append(
                exists(
                    select(1)
                    .select_from(json_items)
                    .where(literal_column("value") == clean_label)
                )
            )

    if due_date_from is not None and due_date_to is not None:
        if due_date_from > due_date_to:
            raise WorkflowError("due_date_from cannot be after due_date_to.")

    if due_date_from is not None:
        filters.append(Ticket.due_date >= due_date_from)

    if due_date_to is not None:
        filters.append(Ticket.due_date <= due_date_to)

    if q is not None and q.strip():
        escaped = (
            q.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        pattern = f"%{escaped}%"
        filters.append(
            or_(
                Ticket.title.ilike(pattern, escape="\\"),
                Ticket.description.ilike(pattern, escape="\\"),
            )
        )

    if sort_by not in ALLOWED_SORT_FIELDS:
        raise WorkflowError(
            f"sort_by must be one of: {', '.join(sorted(ALLOWED_SORT_FIELDS))}."
        )
    if sort_dir not in ("asc", "desc"):
        raise WorkflowError("sort_dir must be 'asc' or 'desc'.")

    total = int(
        db.scalar(select(func.count(Ticket.id)).where(*filters)) or 0
    )

    if sort_by == "priority":
        sort_expr = case(
            {
                TicketPriority.LOW.value: 1,
                TicketPriority.MEDIUM.value: 2,
                TicketPriority.HIGH.value: 3,
            },
            value=Ticket.priority,
            else_=0,
        )
    else:
        sort_expr = getattr(Ticket, sort_by)

    ordered = sort_expr.asc() if sort_dir == "asc" else sort_expr.desc()
    if sort_by == "due_date":
        ordered = ordered.nulls_last()

    offset = (page - 1) * page_size
    tickets = db.scalars(
        select(Ticket)
        .options(
            selectinload(Ticket.subtasks),
            joinedload(Ticket.assignee),
            joinedload(Ticket.reporter),
        )
        .where(*filters)
        .order_by(ordered, Ticket.id.desc())
        .offset(offset)
        .limit(page_size)
    ).unique()

    return list(tickets), total
