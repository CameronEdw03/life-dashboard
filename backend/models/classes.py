from typing import TYPE_CHECKING, Optional

from pydantic import field_validator
from sqlmodel import SQLModel, Field, Relationship

if TYPE_CHECKING:
    from models.syllabus import Syllabus
    from models.assignment import Assignment
    from models.user import User
    from models.project import Project


class Classes(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    # Nullable only so classes created before sign-in existed can stay in the DB;
    # every class created through the API gets an owner
    user_id: int | None = Field(default=None, foreign_key="users.id", index=True)
    subject: str
    professor: str
    owner: Optional["User"] = Relationship(back_populates="classes")
    syllabi: list["Syllabus"] = Relationship(
        back_populates="course", cascade_delete=True
    )
    assignments: list["Assignment"] = Relationship(
        back_populates="course", cascade_delete=True
    )
    projects: list["Project"] = Relationship(
        back_populates="course", cascade_delete=True
    )


# What a client sends to create a class
class ClassCreate(SQLModel):
    subject: str
    professor: str


# What a client sends to edit a class - every field optional
class ClassUpdate(SQLModel):
    subject: str | None = None
    professor: str | None = None

    # Leaving a field out is fine, but sending null would erase a required value
    @field_validator("subject", "professor")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be null")
        return value


# What the API sends back
class ClassPublic(SQLModel):
    id: int
    subject: str
    professor: str
