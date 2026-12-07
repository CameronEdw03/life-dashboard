from datetime import datetime, timezone
from typing import TYPE_CHECKING, Optional

from sqlmodel import SQLModel, Field, Relationship

if TYPE_CHECKING:
    from models.classes import Classes


class Syllabus(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    class_id: int = Field(foreign_key="classes.id", index=True)
    original_filename: str
    stored_filename: str = Field(unique=True)
    content_type: str
    size_bytes: int
    uploaded_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    course: Optional["Classes"] = Relationship(back_populates="syllabi")


# What the API sends back - stored_filename stays internal
class SyllabusPublic(SQLModel):
    id: int
    class_id: int
    original_filename: str
    content_type: str
    size_bytes: int
    uploaded_at: datetime
