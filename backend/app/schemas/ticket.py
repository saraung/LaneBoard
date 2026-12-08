from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.ticket import TicketPriority, TicketStatus, TicketType


class SubtaskCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class SubtaskUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    is_done: bool | None = None


class SubtaskResponse(BaseModel):
    id: int
    ticket_id: int
    title: str
    is_done: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TicketCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str = Field(default="", max_length=10000)
    type: str = TicketType.TASK.value
    priority: str = TicketPriority.MEDIUM.value
    status: str = TicketStatus.TODO.value
    assignee_id: int | None = None
    labels: list[str] = Field(default_factory=list)
    due_date: date | None = None


class TicketUpdateRequest(BaseModel):
    version: int = Field(ge=1)
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=10000)
    type: str | None = None
    priority: str | None = None
    status: str | None = None
    assignee_id: int | None = None
    labels: list[str] | None = None
    due_date: date | None = None


class TicketUserSummary(BaseModel):
    id: int
    full_name: str
    email: str

    model_config = ConfigDict(from_attributes=True)


class TicketResponse(BaseModel):
    id: int
    project_id: int
    ticket_number: int
    key: str
    title: str
    description: str
    type: TicketType
    priority: TicketPriority
    status: TicketStatus
    assignee_id: int | None
    reporter_id: int
    assignee: TicketUserSummary | None = None
    reporter: TicketUserSummary | None = None
    labels: list[str]
    due_date: date | None
    version: int
    created_at: datetime
    updated_at: datetime
    subtasks: list[SubtaskResponse] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class PaginatedTicketsResponse(BaseModel):
    items: list[TicketResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class CommentCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=5000)


class CommentUpdateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=5000)


class CommentResponse(BaseModel):
    id: int
    ticket_id: int
    author_id: int
    author: TicketUserSummary
    body: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ActivityLogResponse(BaseModel):
    id: int
    ticket_id: int
    actor_id: int
    actor: TicketUserSummary
    field_name: str
    old_value: str | None
    new_value: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
