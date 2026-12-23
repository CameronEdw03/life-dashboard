from datetime import datetime, timezone
from enum import Enum
from typing import TYPE_CHECKING, Annotated, Optional

from pydantic import AfterValidator, AwareDatetime, field_validator
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from models.classes import Classes

MAX_NAME_LENGTH = 200
MAX_TEXT_LENGTH = 5000
MAX_NOTE_BODY_LENGTH = 50_000


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _required_text(value: str | None) -> str:
    # Leaving a field out of an update is fine, but sending null would erase a required value
    if value is None:
        raise ValueError("cannot be null")
    value = value.strip()
    if not value:
        raise ValueError("cannot be empty")
    return value


def _optional_text(value: str | None) -> str | None:
    # Blank text is stored as null, so "no description" has one representation
    if value is None:
        return None
    return value.strip() or None


# Reusable field types for the request models below
RequiredText = Annotated[str, AfterValidator(_required_text)]
RequiredTextOrOmitted = Annotated[str | None, AfterValidator(_required_text)]
OptionalText = Annotated[str | None, AfterValidator(_optional_text)]


# ---------- projects ----------

class TaskStatus(str, Enum):
    todo = "todo"
    in_progress = "in_progress"
    done = "done"


class Project(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    class_id: int = Field(foreign_key="classes.id", index=True)
    name: str = Field(max_length=MAX_NAME_LENGTH)
    description: str | None = Field(default=None, max_length=MAX_TEXT_LENGTH)
    due_date: datetime | None = None
    status: TaskStatus = Field(default=TaskStatus.todo)
    position: int = 0
    created_at: datetime = Field(default_factory=_now)

    course: Optional["Classes"] = Relationship(back_populates="projects")
    tasks: list["ProjectTask"] = Relationship(back_populates="project", cascade_delete=True)
    notes: list["ProjectNote"] = Relationship(back_populates="project", cascade_delete=True)


class ProjectCreate(SQLModel):
    name: RequiredText = Field(max_length=MAX_NAME_LENGTH)
    description: OptionalText = Field(default=None, max_length=MAX_TEXT_LENGTH)
    due_date: AwareDatetime | None = None
    status: TaskStatus = TaskStatus.todo


# Every field optional: only what's sent changes. Sending null clears description/due_date.
class ProjectUpdate(SQLModel):
    name: RequiredTextOrOmitted = Field(default=None, max_length=MAX_NAME_LENGTH)
    description: OptionalText = Field(default=None, max_length=MAX_TEXT_LENGTH)
    due_date: AwareDatetime | None = None


class ProjectPublic(SQLModel):
    id: int
    class_id: int
    name: str
    description: str | None
    due_date: datetime | None
    status: TaskStatus
    position: int
    created_at: datetime
    # Card counts per column, so lists can show progress without loading every task
    todo_count: int = 0
    in_progress_count: int = 0
    done_count: int = 0


# ---------- kanban tasks ----------

class ProjectTask(SQLModel, table=True):
    __tablename__ = "project_task"

    id: int | None = Field(default=None, primary_key=True)
    project_id: int = Field(foreign_key="project.id", index=True)
    title: str = Field(max_length=MAX_NAME_LENGTH)
    details: str | None = Field(default=None, max_length=MAX_TEXT_LENGTH)
    status: TaskStatus = Field(default=TaskStatus.todo)
    # Order within its column, 0 = top. The server renumbers a column on every move,
    # so positions are always 0..n-1 with no gaps or ties.
    position: int = 0
    due_date: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime = Field(default_factory=_now)

    project: Optional[Project] = Relationship(back_populates="tasks")


class TaskCreate(SQLModel):
    title: RequiredText = Field(max_length=MAX_NAME_LENGTH)
    details: OptionalText = Field(default=None, max_length=MAX_TEXT_LENGTH)
    status: TaskStatus = TaskStatus.todo
    due_date: AwareDatetime | None = None


# Column/order changes go through the move endpoint, so status isn't editable here
class TaskUpdate(SQLModel):
    title: RequiredTextOrOmitted = Field(default=None, max_length=MAX_NAME_LENGTH)
    details: OptionalText = Field(default=None, max_length=MAX_TEXT_LENGTH)
    due_date: AwareDatetime | None = None


class TaskMove(SQLModel):
    status: TaskStatus
    # Where to put it in the target column; anything past the end means "last"
    index: int = Field(ge=0)


class TaskPublic(SQLModel):
    id: int
    project_id: int
    title: str
    details: str | None
    status: TaskStatus
    position: int
    due_date: datetime | None
    completed_at: datetime | None
    created_at: datetime


# A task due soon, with enough context to show it outside its project (e.g. on Today)
class TaskDue(TaskPublic):
    project_name: str
    class_id: int


# ---------- project notes ----------

class ProjectNote(SQLModel, table=True):
    __tablename__ = "project_note"

    id: int | None = Field(default=None, primary_key=True)
    project_id: int = Field(foreign_key="project.id", index=True)
    title: str = Field(default="", max_length=MAX_NAME_LENGTH)
    body: str = Field(default="", max_length=MAX_NOTE_BODY_LENGTH)
    created_at: datetime = Field(default_factory=_now)
    updated_at: datetime = Field(default_factory=_now)

    project: Optional[Project] = Relationship(back_populates="notes")


# Notes may start empty: "New note" creates a blank page you then type into
class ProjectNoteCreate(SQLModel):
    title: str = Field(default="", max_length=MAX_NAME_LENGTH)
    body: str = Field(default="", max_length=MAX_NOTE_BODY_LENGTH)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        return value.strip()


class ProjectNoteUpdate(SQLModel):
    title: str | None = Field(default=None, max_length=MAX_NAME_LENGTH)
    body: str | None = Field(default=None, max_length=MAX_NOTE_BODY_LENGTH)

    @field_validator("title", "body")
    @classmethod
    def not_null(cls, value, info):
        if value is None:
            raise ValueError("cannot be null")
        return value.strip() if info.field_name == "title" else value


class ProjectNotePublic(SQLModel):
    id: int
    project_id: int
    title: str
    body: str
    created_at: datetime
    updated_at: datetime
