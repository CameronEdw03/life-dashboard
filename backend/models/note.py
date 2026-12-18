from datetime import datetime, timezone
from typing import TYPE_CHECKING, Optional

from pydantic import field_validator
from sqlmodel import SQLModel, Field, Relationship

if TYPE_CHECKING:
    from models.assignment import Assignment

MAX_NOTE_LENGTH = 5000


class Note(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    assignment_id: int = Field(foreign_key="assignment.id", index=True)
    body: str = Field(max_length=MAX_NOTE_LENGTH)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    assignment: Optional["Assignment"] = Relationship(back_populates="notes")


class NoteCreate(SQLModel):
    body: str = Field(min_length=1, max_length=MAX_NOTE_LENGTH)

    @field_validator("body")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Note cannot be empty")
        return value


class NoteUpdate(NoteCreate):
    pass


class NotePublic(SQLModel):
    id: int
    assignment_id: int
    body: str
    created_at: datetime
    updated_at: datetime | None
