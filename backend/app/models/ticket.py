from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class TicketType(StrEnum):
    TASK = "Task"
    BUG = "Bug"
    STORY = "Story"


class TicketPriority(StrEnum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"


class TicketStatus(StrEnum):
    TODO = "To Do"
    IN_PROGRESS = "In Progress"
    IN_REVIEW = "In Review"
    DONE = "Done"


VALID_TICKET_TYPES: frozenset[str] = frozenset(item.value for item in TicketType)
VALID_TICKET_PRIORITIES: frozenset[str] = frozenset(
    item.value for item in TicketPriority
)
VALID_TICKET_STATUSES: frozenset[str] = frozenset(item.value for item in TicketStatus)


class Ticket(Base):
    """Work item tracked inside a project."""

    __tablename__ = "tickets"
    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "ticket_number",
            name="uq_tickets_project_ticket_number",
        ),
        UniqueConstraint(
            "project_id",
            "key",
            name="uq_tickets_project_key",
        ),
        CheckConstraint(
            "type IN ('Task', 'Bug', 'Story')",
            name="ck_tickets_valid_type",
        ),
        CheckConstraint(
            "priority IN ('Low', 'Medium', 'High')",
            name="ck_tickets_valid_priority",
        ),
        CheckConstraint(
            "status IN ('To Do', 'In Progress', 'In Review', 'Done')",
            name="ck_tickets_valid_status",
        ),
        Index("ix_tickets_project_ticket_number", "project_id", "ticket_number"),
        Index("ix_tickets_project_status", "project_id", "status"),
        Index("ix_tickets_project_assignee", "project_id", "assignee_id"),
        Index("ix_tickets_project_priority", "project_id", "priority"),
        Index("ix_tickets_project_type", "project_id", "type"),
        Index("ix_tickets_project_due_date", "project_id", "due_date"),
        Index("ix_tickets_project_created_at", "project_id", "created_at"),
        Index("ix_tickets_project_updated_at", "project_id", "updated_at"),
        Index("ix_tickets_labels_gin", "labels", postgresql_using="gin"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    ticket_number: Mapped[int] = mapped_column(Integer, nullable=False)
    key: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="",
        server_default="",
    )
    type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=TicketType.TASK.value,
    )
    priority: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=TicketPriority.MEDIUM.value,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=TicketStatus.TODO.value,
    )
    assignee_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    reporter_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    labels: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    version: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
        server_default=text("1"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    project = relationship("Project", back_populates="tickets")
    assignee = relationship("User", foreign_keys=[assignee_id])
    reporter = relationship("User", foreign_keys=[reporter_id])
    subtasks = relationship(
        "Subtask",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="Subtask.id.asc()",
    )
    comments = relationship(
        "Comment",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="Comment.created_at.asc(), Comment.id.asc()",
    )
    activity_logs = relationship(
        "ActivityLog",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="ActivityLog.created_at.asc(), ActivityLog.id.asc()",
    )
