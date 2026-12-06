from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.project_member import ProjectRole


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    key: str = Field(min_length=2, max_length=16)
    description: str = Field(default="", max_length=2000)


class ProjectUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    key: str | None = Field(default=None, min_length=2, max_length=16)
    description: str | None = Field(default=None, max_length=2000)


class ProjectResponse(BaseModel):
    id: int
    name: str
    key: str
    description: str
    created_at: datetime
    my_role: ProjectRole
    member_count: int

    model_config = ConfigDict(from_attributes=True)


class ProjectMemberCreateRequest(BaseModel):
    email: EmailStr | None = None
    user_id: int | None = None
    role: str = ProjectRole.MEMBER.value


class ProjectMemberUpdateRequest(BaseModel):
    role: str


class ProjectMemberResponse(BaseModel):
    id: int
    project_id: int
    user_id: int
    email: EmailStr
    full_name: str
    role: ProjectRole
    created_at: datetime
