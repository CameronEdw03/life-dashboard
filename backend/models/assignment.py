from datetime import datetime, timezone
from enum import Enum
from typing import TYPE_CHECKING, Optional

from pydantic import AwareDatetime, field_validator
from sqlmodel import SQLModel, Field, Relationship

if TYPE_CHECKING:
    from models.classes import Classes
    from models.reminder import Reminder
    from models.note import Note


class AssignmentCategory(str, Enum):
    homework = "homework"
    quiz = "quiz"
    exam = "exam"
    project = "project"
    reading = "reading"
    other = "other"


class Assignment(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    class_id: int = Field(foreign_key="classes.id", index=True)
    title: str
    category: AssignmentCategory = Field(default=AssignmentCategory.other)
    due_date: datetime | None = None
    description: str | None = None
    completed: bool = False
    completed_at: datetime | None = None
    syllabus_id: int | None = Field(default=None, foreign_key="syllabus.id")
    confirmed: bool = True
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )
    reminders: list["Reminder"] = Relationship(
        back_populates="assignment", cascade_delete=True
    )
    notes: list["Note"] = Relationship(
        back_populates="assignment", cascade_delete=True
    )

    course: Optional["Classes"] = Relationship(back_populates="assignments")


# What a client sends to create an assignment
class AssignmentCreate(SQLModel):
    title: str
    category: AssignmentCategory = AssignmentCategory.other
    due_date: AwareDatetime | None = None
    description: str | None = None


# What a client sends to edit an assignment - every field optional
class AssignmentUpdate(SQLModel):
    title: str | None = None
    category: AssignmentCategory | None = None
    due_date: AwareDatetime | None = None  # sending null clears the date
    description: str | None = None         # sending null clears the description

    # title and category are required on the table, so null isn't allowed
    @field_validator("title", "category")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be null")
        return value


# What the API sends back
class AssignmentPublic(SQLModel):
    id: int
    class_id: int
    title: str
    category: AssignmentCategory
    due_date: datetime | None
    description: str | None
    completed: bool
    completed_at: datetime | None
    syllabus_id: int | None
    confirmed: bool
    created_at: datetime
