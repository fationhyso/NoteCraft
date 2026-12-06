from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    name: str
    created_at: datetime


class AuthRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def bcrypt_byte_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes")
        return value


class SignupRequest(AuthRequest):
    name: str = Field(min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name cannot be empty")
        return value


class AuthResponse(BaseModel):
    token: str
    user: UserOut


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


PageKind = Literal["page", "database"]


class PageCreate(BaseModel):
    parent_id: int | None = Field(default=None, ge=1)
    # Only for a top-level page: the teamspace it goes in. A sub-page follows its parent.
    team_id: int | None = Field(default=None, ge=1)
    kind: PageKind = "page"
    title: str = Field(default="", max_length=500)
    icon: str = Field(default="", max_length=32)
    cover: str = Field(default="", max_length=1000)
    content: list[dict[str, Any]] = Field(default_factory=list, max_length=5000)
    props: dict[str, Any] = Field(default_factory=dict)
    database: dict[str, Any] | None = None
    position: int | None = None


class PageUpdate(BaseModel):
    parent_id: int | None = Field(default=None, ge=1)
    # With parent_id null: move to the top level of this teamspace, or of Private when null.
    team_id: int | None = Field(default=None, ge=1)
    title: str | None = Field(default=None, max_length=500)
    icon: str | None = Field(default=None, max_length=32)
    cover: str | None = Field(default=None, max_length=1000)
    content: list[dict[str, Any]] | None = Field(default=None, max_length=5000)
    props: dict[str, Any] | None = None
    database: dict[str, Any] | None = None
    is_favorite: bool | None = None
    full_width: bool | None = None
    position: int | None = None

    @model_validator(mode="after")
    def reject_null_fields(self):
        # parent_id and team_id may be null (move to the top level, or to Private); the rest may not.
        nullable = {"parent_id", "team_id", "database"}
        if any(getattr(self, field) is None for field in self.model_fields_set - nullable):
            raise ValueError("Page fields cannot be null")
        return self


class PageSummary(BaseModel):
    """Everything about a page except its blocks: enough for the sidebar, views and search."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    parent_id: int | None
    team_id: int | None
    user_id: int
    edited_by_id: int | None
    kind: str
    title: str
    icon: str
    cover: str
    props: dict[str, Any]
    database: dict[str, Any] | None
    is_favorite: bool
    full_width: bool
    position: int
    trashed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class PageOut(PageSummary):
    content: list[dict[str, Any]]


class SearchHit(BaseModel):
    id: int
    snippet: str


class TeamCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    icon: str = Field(default="", max_length=32)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name cannot be empty")
        return value


class TeamUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    icon: str | None = Field(default=None, max_length=32)


TeamRole = Literal["owner", "member"]


class MemberAdd(BaseModel):
    email: EmailStr
    role: TeamRole = "member"


class MemberUpdate(BaseModel):
    role: TeamRole


class MemberOut(BaseModel):
    id: int
    name: str
    email: str
    role: str


class TeamOut(BaseModel):
    id: int
    name: str
    icon: str
    role: str
    created_at: datetime
    members: list[MemberOut]


class UploadOut(BaseModel):
    url: str
    name: str
    size: int
    content_type: str
