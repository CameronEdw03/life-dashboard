from datetime import datetime, timezone
from typing import TYPE_CHECKING, Optional

from sqlmodel import SQLModel, Field, Relationship

if TYPE_CHECKING:
    from models.assignment import Assignment

MAX_MINUTES_BEFORE = 30 * 24 * 60  # 30 days


class Reminder(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    assignment_id: int = Field(foreign_key="assignment.id", index=True)
    minutes_before: int
    remind_at: datetime = Field(index=True)  
    sent_at: datetime | None = None          
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    assignment: Optional["Assignment"] = Relationship(back_populates="reminders")



class ReminderCreate(SQLModel):
    minutes_before: int = Field(gt=0, le=MAX_MINUTES_BEFORE)



class ReminderPublic(SQLModel):
    id: int
    assignment_id: int
    minutes_before: int
    remind_at: datetime
    sent_at: datetime | None
    created_at: datetime


# A fired reminder with what the app needs to show it, without extra requests
class ReminderNotification(SQLModel):
    id: int
    assignment_id: int
    assignment_title: str
    class_id: int
    class_subject: str
    due_date: datetime | None
    minutes_before: int
    sent_at: datetime
