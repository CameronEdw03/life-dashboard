import logging 
import sys 
from datetime import datetime, timezone

from sqlmodel import Session, col, select 

from database import engine
# Import every model so SQLAlchemy can connect the relationships between them
from models.classes import Classes  # noqa: F401
from models.syllabus import Syllabus  # noqa: F401
from models.user import User  # noqa: F401
from models.note import Note  # noqa: F401
from models.project import Project, ProjectNote, ProjectTask  # noqa: F401
from models.assignment import Assignment
from models.reminder import Reminder 

BATCH_SIZE = 100

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("reminder-sender")

def deliver(reminder: Reminder, assignment: Assignment) -> None:
    log.info("REMINDER: '%s' is due %s (reminder id %s)",
             assignment.title, assignment.due_date, reminder.id)

def send_due_reminders(session: Session, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    statement = (
        select(Reminder, Assignment)
        .join(Assignment)
        .where(col(Reminder.sent_at).is_(None))
        .where(col(Reminder.remind_at) <= now)
        .where(col(Assignment.completed).is_(False))
        .where(col(Assignment.confirmed).is_(True))
        .order_by(col(Reminder.remind_at))
        .limit(BATCH_SIZE)
    )
    sent = 0
    for reminder, assignment in session.exec(statement).all():
        deliver(reminder, assignment)
        reminder.sent_at = datetime.now(timezone.utc)
        session.add(reminder)
        session.commit()
        sent += 1
    return sent 

def main() -> int:
    try:
        with Session(engine) as session:
            sent = send_due_reminders(session)
    except Exception:
        log.exception("reminder run failed")
        return 1
    log.info("run complete: %d reminder(s) sent", sent)
    return 0


if __name__ == "__main__":
    sys.exit(main())
