"""Idempotent database seed script for LaneBoard.

Populates:
- 6 users across admin, member, and viewer roles (passwords hashed with Argon2id)
- 2 projects (PAY: Payments Platform, WEB: Web Experience)
- 200 tickets (100 per project) with varied statuses, types, priorities, labels,
  due dates, sub-tasks, comments, and activity log entries

Usage (from backend/):
    uv run python -m app.db.seed
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401
from app.core.config import settings
from app.core.security import hash_password
from app.db.database import Base, SessionLocal, engine
from app.db.init_db import _ensure_stage3_columns, _ensure_stage4_indexes
from app.models.activity_log import ActivityLog
from app.models.comment import Comment
from app.models.project import Project
from app.models.project_member import ProjectMember, ProjectRole
from app.models.subtask import Subtask
from app.models.ticket import Ticket, TicketPriority, TicketStatus, TicketType
from app.models.user import User


@dataclass(frozen=True)
class SeedUserSpec:
    email: str
    full_name: str
    password: str
    pay_role: ProjectRole
    web_role: ProjectRole


@dataclass(frozen=True)
class SeedProjectSpec:
    key: str
    name: str
    description: str
    ticket_count: int


SEED_USERS: tuple[SeedUserSpec, ...] = (
    SeedUserSpec(
        email=settings.DEMO_USER_EMAIL.strip().lower(),
        full_name=settings.DEMO_USER_FULL_NAME,
        password=settings.DEMO_USER_PASSWORD,
        pay_role=ProjectRole.ADMIN,
        web_role=ProjectRole.ADMIN,
    ),
    SeedUserSpec(
        email="alice@laneboard.dev",
        full_name="Alice Rivera",
        password="AlicePass123!",
        pay_role=ProjectRole.ADMIN,
        web_role=ProjectRole.MEMBER,
    ),
    SeedUserSpec(
        email="bob@laneboard.dev",
        full_name="Bob Chen",
        password="BobPass123!",
        pay_role=ProjectRole.MEMBER,
        web_role=ProjectRole.ADMIN,
    ),
    SeedUserSpec(
        email="maya@laneboard.dev",
        full_name="Maya Patel",
        password="MayaPass123!",
        pay_role=ProjectRole.MEMBER,
        web_role=ProjectRole.MEMBER,
    ),
    SeedUserSpec(
        email="liam@laneboard.dev",
        full_name="Liam O'Connor",
        password="LiamPass123!",
        pay_role=ProjectRole.VIEWER,
        web_role=ProjectRole.MEMBER,
    ),
    SeedUserSpec(
        email="zoe@laneboard.dev",
        full_name="Zoe Park",
        password="ZoePass123!",
        pay_role=ProjectRole.VIEWER,
        web_role=ProjectRole.VIEWER,
    ),
)

SEED_PROJECTS: tuple[SeedProjectSpec, ...] = (
    SeedProjectSpec(
        key="PAY",
        name="Payments Platform",
        description="Core checkout, billing, webhooks, and settlement ledger services.",
        ticket_count=100,
    ),
    SeedProjectSpec(
        key="WEB",
        name="Web Experience",
        description="Customer workspace UI, design system, accessibility, and performance.",
        ticket_count=100,
    ),
)

_PAY_TOPICS: tuple[tuple[str, str, list[str]], ...] = (
    ("Stripe webhook signature verification", "Validate HMAC tolerance windows on retry bursts.", ["webhooks", "security"]),
    ("Currency rounding on multi-line invoices", "Align subtotal rounding with settlement currency precision.", ["billing", "ledger"]),
    ("Idempotency key enforcement on refunds", "Prevent duplicate refund disbursements under concurrent retries.", ["refunds", "api"]),
    ("Gateway timeout circuit breaker", "Trip fallback routing when upstream processor exceeds 3s.", ["checkout", "reliability"]),
    ("ACH bank verification micro-deposits", "Track expiration and retry states for pending mandates.", ["banking", "onboarding"]),
    ("Tax calculation cache invalidation", "Invalidate regional rate cache when billing address changes.", ["tax", "performance"]),
    ("Subscription proration edge cases", "Handle mid-cycle plan upgrades and coupon discounts cleanly.", ["subscriptions", "billing"]),
    ("PCI audit log export formatter", "Export masked payment metadata for quarterly compliance review.", ["compliance", "security"]),
    ("Checkout session expiry cleanup", "Archive abandoned payment intents older than 24 hours.", ["checkout", "cleanup"]),
    ("Dispute evidence upload validation", "Enforce PDF size and MIME checks on chargeback submissions.", ["disputes", "api"]),
)

_WEB_TOPICS: tuple[tuple[str, str, list[str]], ...] = (
    ("Keyboard navigation in modal dialogs", "Ensure Escape and Tab focus trap work across all modals.", ["a11y", "ui"]),
    ("Kanban column scroll performance", "Reduce re-renders when dragging cards across status lanes.", ["board", "performance"]),
    ("Responsive sidebar drawer on tablet", "Preserve collapsed rail state across route transitions.", ["layout", "ui"]),
    ("Filter toolbar URL state sync", "Persist active filters cleanly during browser back navigation.", ["filters", "ux"]),
    ("Date picker localization formatting", "Render due dates in user locale while storing ISO dates.", ["i18n", "ui"]),
    ("Skeleton loaders on project switch", "Avoid layout shift while fetching project tickets and members.", ["ux", "performance"]),
    ("Token refresh race condition guard", "Coalesce simultaneous 401 responses into a single refresh call.", ["auth", "client"]),
    ("Accessible error banner contrast", "Verify WCAG AA contrast ratios on warning and error alerts.", ["a11y", "design-system"]),
    ("Label chip truncation in table rows", "Prevent long label lists from overflowing table cells.", ["ui", "table"]),
    ("Empty state illustrations and CTAs", "Guide new workspace admins toward creating their first project.", ["onboarding", "ux"]),
)

_SUBTASK_TEMPLATES: tuple[str, ...] = (
    "Review requirements and edge cases",
    "Implement core service and validation changes",
    "Add automated unit and integration tests",
)

_COMMENT_TEMPLATES: tuple[str, ...] = (
    "Checked logs from staging; we can reproduce this reliably with concurrent requests.",
    "Implemented the initial fix and verified edge cases locally.",
    "Looks clean and ready for final review once all checks pass.",
)

_STATUS_CYCLE: tuple[TicketStatus, ...] = (
    TicketStatus.TODO,
    TicketStatus.TODO,
    TicketStatus.IN_PROGRESS,
    TicketStatus.IN_REVIEW,
    TicketStatus.DONE,
)
_TYPE_CYCLE: tuple[TicketType, ...] = (
    TicketType.TASK,
    TicketType.BUG,
    TicketType.STORY,
)
_PRIORITY_CYCLE: tuple[TicketPriority, ...] = (
    TicketPriority.LOW,
    TicketPriority.MEDIUM,
    TicketPriority.HIGH,
)


@dataclass
class SeedSummary:
    users_created: int = 0
    users_existing: int = 0
    projects_created: int = 0
    projects_existing: int = 0
    memberships_created: int = 0
    tickets_created: int = 0
    tickets_existing: int = 0
    subtasks_created: int = 0
    comments_created: int = 0
    activities_created: int = 0


def _sync_project_ticket_counter(db: Session, project: Project) -> None:
    max_num = int(
        db.scalar(
            select(func.coalesce(func.max(Ticket.ticket_number), 0)).where(
                Ticket.project_id == project.id
            )
        )
        or 0
    )
    if project.next_ticket_number < max_num:
        project.next_ticket_number = max_num


def seed_sample_data(db: Session) -> SeedSummary:
    """Idempotently seed 6 users, 2 projects, and 200 tickets with related records."""
    summary = SeedSummary()

    # Serialize concurrent seed executions on PostgreSQL (e.g., multi-container boot).
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(948271)"))

    # 1. Users
    users_by_email: dict[str, User] = {}
    for spec in SEED_USERS:
        existing_user = db.scalar(select(User).where(User.email == spec.email))
        if existing_user is not None:
            users_by_email[spec.email] = existing_user
            summary.users_existing += 1
        else:
            user = User(
                email=spec.email,
                full_name=spec.full_name,
                password_hash=hash_password(spec.password),
                is_active=True,
            )
            db.add(user)
            db.flush()
            users_by_email[spec.email] = user
            summary.users_created += 1

    # 2. Projects & Memberships
    projects_by_key: dict[str, Project] = {}
    for proj_spec in SEED_PROJECTS:
        existing_project = db.scalar(
            select(Project).where(Project.key == proj_spec.key)
        )
        if existing_project is not None:
            projects_by_key[proj_spec.key] = existing_project
            summary.projects_existing += 1
        else:
            project = Project(
                name=proj_spec.name,
                key=proj_spec.key,
                description=proj_spec.description,
                next_ticket_number=0,
            )
            db.add(project)
            db.flush()
            projects_by_key[proj_spec.key] = project
            summary.projects_created += 1

        project = projects_by_key[proj_spec.key]
        for user_spec in SEED_USERS:
            user = users_by_email[user_spec.email]
            role = (
                user_spec.pay_role if proj_spec.key == "PAY" else user_spec.web_role
            )
            existing_member = db.scalar(
                select(ProjectMember).where(
                    ProjectMember.project_id == project.id,
                    ProjectMember.user_id == user.id,
                )
            )
            if existing_member is None:
                db.add(
                    ProjectMember(
                        project_id=project.id,
                        user_id=user.id,
                        role=role.value,
                    )
                )
                summary.memberships_created += 1

    db.flush()

    # 3. Tickets, Sub-tasks, Comments, Activity Logs
    base_date = date(2026, 12, 1)
    base_time = datetime(2026, 11, 15, 9, 0, tzinfo=UTC)

    for proj_spec in SEED_PROJECTS:
        project = projects_by_key[proj_spec.key]
        existing_keys = set(
            db.scalars(
                select(Ticket.key).where(Ticket.project_id == project.id)
            ).all()
        )
        existing_numbers = set(
            db.scalars(
                select(Ticket.ticket_number).where(Ticket.project_id == project.id)
            ).all()
        )

        # Only assign tickets to admins/members of that project
        editors = [
            users_by_email[u.email]
            for u in SEED_USERS
            if (u.pay_role if proj_spec.key == "PAY" else u.web_role)
            in (ProjectRole.ADMIN, ProjectRole.MEMBER)
        ]
        topics = _PAY_TOPICS if proj_spec.key == "PAY" else _WEB_TOPICS

        for num in range(1, proj_spec.ticket_count + 1):
            ticket_key = f"{proj_spec.key}-{num}"
            if ticket_key in existing_keys or num in existing_numbers:
                summary.tickets_existing += 1
                continue

            topic_title, topic_desc, topic_labels = topics[(num - 1) % len(topics)]
            batch_num = ((num - 1) // len(topics)) + 1
            title = (
                topic_title
                if batch_num == 1
                else f"{topic_title} (Batch {batch_num})"
            )
            description = (
                f"{topic_desc} Tracked under {proj_spec.name} ({ticket_key})."
            )

            status = _STATUS_CYCLE[(num - 1) % len(_STATUS_CYCLE)]
            ticket_type = _TYPE_CYCLE[(num - 1) % len(_TYPE_CYCLE)]
            priority = _PRIORITY_CYCLE[(num + 1) % len(_PRIORITY_CYCLE)]

            reporter = editors[(num - 1) % len(editors)]
            assignee = None if num % 9 == 0 else editors[num % len(editors)]
            due_date = (
                None
                if num % 7 == 0
                else base_date + timedelta(days=((num * 3) % 45) - 10)
            )
            created_ts = base_time + timedelta(hours=num * 3)

            ticket = Ticket(
                project_id=project.id,
                ticket_number=num,
                key=ticket_key,
                title=title,
                description=description,
                type=ticket_type.value,
                priority=priority.value,
                status=status.value,
                assignee_id=assignee.id if assignee else None,
                reporter_id=reporter.id,
                labels=list(topic_labels),
                due_date=due_date,
                version=1,
                created_at=created_ts,
                updated_at=created_ts,
            )
            db.add(ticket)
            db.flush()
            summary.tickets_created += 1

            # Sub-tasks (0 on every 5th ticket, else 2-3; all done if status == Done)
            if num % 5 != 0:
                subtask_count = 2 if num % 2 == 0 else 3
                for s_idx in range(subtask_count):
                    is_done = (
                        True
                        if status == TicketStatus.DONE
                        else (s_idx == 0 and status != TicketStatus.TODO)
                    )
                    db.add(
                        Subtask(
                            ticket_id=ticket.id,
                            title=_SUBTASK_TEMPLATES[s_idx],
                            is_done=is_done,
                            created_at=created_ts + timedelta(minutes=10 + s_idx),
                        )
                    )
                    summary.subtasks_created += 1

            # Activity logs reflecting creation & status progression
            db.add(
                ActivityLog(
                    ticket_id=ticket.id,
                    actor_id=reporter.id,
                    field_name="created",
                    old_value=None,
                    new_value=ticket.key,
                    created_at=created_ts,
                )
            )
            summary.activities_created += 1

            progression: list[tuple[str, str]] = []
            if status in (
                TicketStatus.IN_PROGRESS,
                TicketStatus.IN_REVIEW,
                TicketStatus.DONE,
            ):
                progression.append(
                    (TicketStatus.TODO.value, TicketStatus.IN_PROGRESS.value)
                )
            if status in (TicketStatus.IN_REVIEW, TicketStatus.DONE):
                progression.append(
                    (TicketStatus.IN_PROGRESS.value, TicketStatus.IN_REVIEW.value)
                )
            if status == TicketStatus.DONE:
                progression.append(
                    (TicketStatus.IN_REVIEW.value, TicketStatus.DONE.value)
                )

            actor = assignee or reporter
            for step_idx, (old_s, new_s) in enumerate(progression, start=1):
                db.add(
                    ActivityLog(
                        ticket_id=ticket.id,
                        actor_id=actor.id,
                        field_name="status",
                        old_value=old_s,
                        new_value=new_s,
                        created_at=created_ts + timedelta(hours=step_idx),
                    )
                )
                summary.activities_created += 1

            # Comments on ~60% of tickets
            if num % 5 in (1, 2, 3):
                comment_count = 2 if num % 2 == 0 else 1
                for c_idx in range(comment_count):
                    commenter = editors[(num + c_idx) % len(editors)]
                    comment_body = _COMMENT_TEMPLATES[
                        (num + c_idx) % len(_COMMENT_TEMPLATES)
                    ]
                    comment_ts = created_ts + timedelta(hours=4 + c_idx)
                    db.add(
                        Comment(
                            ticket_id=ticket.id,
                            author_id=commenter.id,
                            body=comment_body,
                            created_at=comment_ts,
                            updated_at=comment_ts,
                        )
                    )
                    db.add(
                        ActivityLog(
                            ticket_id=ticket.id,
                            actor_id=commenter.id,
                            field_name="comment",
                            old_value=None,
                            new_value=comment_body[:120],
                            created_at=comment_ts,
                        )
                    )
                    summary.comments_created += 1
                    summary.activities_created += 1

        _sync_project_ticket_counter(db, project)

    db.commit()
    return summary


def format_seed_report(summary: SeedSummary) -> str:
    """Format a human-readable summary and credential table for CLI output."""
    lines = [
        "LaneBoard seed complete:",
        f"  Users      : {summary.users_created} created, {summary.users_existing} existing",
        f"  Projects   : {summary.projects_created} created, {summary.projects_existing} existing",
        f"  Memberships: {summary.memberships_created} created",
        f"  Tickets    : {summary.tickets_created} created, {summary.tickets_existing} existing",
        f"  Sub-tasks  : {summary.subtasks_created} created",
        f"  Comments   : {summary.comments_created} created",
        f"  Activities : {summary.activities_created} created",
        "",
        "Seeded Projects:",
        "  - PAY : Payments Platform (PAY-1 .. PAY-100)",
        "  - WEB : Web Experience (WEB-1 .. WEB-100)",
        "",
        "Seeded Login Credentials & Project Roles:",
        f"  {'Email':<22} {'Password':<16} {'Name':<16} {'PAY':<8} {'WEB':<8}",
        f"  {'-'*22} {'-'*16} {'-'*16} {'-'*8} {'-'*8}",
    ]
    for spec in SEED_USERS:
        lines.append(
            f"  {spec.email:<22} {spec.password:<16} {spec.full_name:<16} "
            f"{spec.pay_role.value:<8} {spec.web_role.value:<8}"
        )
    return "\n".join(lines)


def run_seed(session_factory: sessionmaker[Session] = SessionLocal) -> SeedSummary:
    """Ensure tables/indexes exist, execute seed_sample_data, and return summary."""
    _ensure_stage3_columns()
    Base.metadata.create_all(bind=engine)
    _ensure_stage4_indexes()
    with session_factory() as db:
        return seed_sample_data(db)


def main() -> None:
    summary = run_seed()
    print(format_seed_report(summary))


if __name__ == "__main__":
    main()
