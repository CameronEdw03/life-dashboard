import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import SQLModel, Session, col, select

from database import engine, get_session
from models.classes import Classes, ClassCreate, ClassPublic, ClassUpdate
from models.syllabus import Syllabus, SyllabusPublic
from models.assignment import (
    Assignment,
    AssignmentCreate,
    AssignmentPublic,
    AssignmentUpdate,
)
from models.reminder import Reminder, ReminderCreate, ReminderPublic

# Set UPLOAD_DIR to store syllabi somewhere else (e.g. a mounted volume in a container)
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", Path(__file__).parent / "uploads"))
ALLOWED_EXTENSIONS = {".pdf", ".docx"}
MAX_FILE_SIZE = 10 * 1024 * 1024


# Runs once when the server starts (code before yield) and once when it stops (after yield)
@asynccontextmanager
async def lifespan(app: FastAPI):
    SQLModel.metadata.create_all(engine)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(lifespan=lifespan)

# Any route that declares a SessionDep parameter gets a database session handed to it
SessionDep = Annotated[Session, Depends(get_session)]


# ---------- health checks ----------

# Liveness: "is the process running?" - Kubernetes restarts the pod if this fails.
# Deliberately does NOT touch the database: a DB outage shouldn't make every pod restart.
@app.get("/healthz")
def healthz():
    return {"status": "ok"}


# Readiness: "can this pod serve requests right now?" - Kubernetes stops sending
# traffic to the pod while this fails, then resumes once the database is back.
@app.get("/readyz")
def readyz(session: SessionDep):
    try:
        session.connection().execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="Database unavailable")
    return {"status": "ready"}


# ---------- helpers ----------

def get_class_or_404(session: Session, class_id: int) -> Classes:
    db_class = session.get(Classes, class_id)
    if not db_class:
        raise HTTPException(status_code=404, detail="Class not found")
    return db_class


def get_assignment_or_404(session: Session, assignment_id: int) -> Assignment:
    db_assignment = session.get(Assignment, assignment_id)
    if not db_assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return db_assignment


def get_syllabus_or_404(session: Session, syllabus_id: int) -> Syllabus:
    syllabus = session.get(Syllabus, syllabus_id)
    if not syllabus:
        raise HTTPException(status_code=404, detail="Syllabus not found")
    return syllabus

def as_utc(value: datetime) -> datetime:
    # SQLite drops timezone info, so dates read back from the DB are naive
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value

def get_reminder_or_404(session: Session, reminder_id: int) -> Reminder:
    reminder = session.get(Reminder, reminder_id)
    if not reminder:
        raise HTTPException(status_code=404, detail="Reminder not found")
    return reminder


def sync_reminders(session: Session, assignment: Assignment) -> None:
    # Called after an assignment's due date changes. Doesn't commit: the caller
    # commits once, so the new due date and its reminders are saved together.
    now = datetime.now(timezone.utc)

    # Due date cleared: nothing left to remind about. Sent reminders stay as history.
    if assignment.due_date is None:
        for reminder in assignment.reminders:
            if reminder.sent_at is None:
                session.delete(reminder)
        return

    due = as_utc(assignment.due_date)
    for reminder in assignment.reminders:
        reminder.remind_at = due - timedelta(minutes=reminder.minutes_before)
        if reminder.remind_at > now:
            reminder.sent_at = None  # re-arm: it has a new future time to fire
        session.add(reminder)

# ---------- classes ----------

#get all classes
@app.get("/classes", response_model=list[ClassPublic])
def get_classes(session: SessionDep):
    return session.exec(select(Classes)).all()


#add a class
@app.post("/classes", status_code=201, response_model=ClassPublic)
def add_class(subject: ClassCreate, session: SessionDep):
    db_class = Classes.model_validate(subject)
    session.add(db_class)
    session.commit()
    session.refresh(db_class)
    return db_class


#get class by id
@app.get("/classes/{class_id}", response_model=ClassPublic)
def get_class(class_id: int, session: SessionDep):
    return get_class_or_404(session, class_id)


#edit a class - only the fields sent are changed
@app.patch("/classes/{class_id}", response_model=ClassPublic)
def update_class(class_id: int, subject: ClassUpdate, session: SessionDep):
    db_class = get_class_or_404(session, class_id)
    db_class.sqlmodel_update(subject.model_dump(exclude_unset=True))
    session.add(db_class)
    session.commit()
    session.refresh(db_class)
    return db_class


#delete a class (its syllabi and assignments are deleted too)
@app.delete("/classes/{class_id}", status_code=204)
def delete_class(class_id: int, session: SessionDep):
    db_class = get_class_or_404(session, class_id)

    # collect file paths before the rows are gone; delete files only after the commit succeeds
    file_paths = [UPLOAD_DIR / s.stored_filename for s in db_class.syllabi]

    session.delete(db_class)
    session.commit()

    for path in file_paths:
        path.unlink(missing_ok=True)


# ---------- syllabus ----------

#upload a syllabus
@app.post("/classes/{class_id}/syllabus", status_code=201, response_model=SyllabusPublic)
def upload_syllabus(class_id: int, session: SessionDep, file: UploadFile = File(...)):
    get_class_or_404(session, class_id)

    extension = Path(file.filename or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Only .pdf and .docx files are allowed")

    contents = file.file.read(MAX_FILE_SIZE + 1)
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File is larger than 10 MB")
    if len(contents) == 0:
        raise HTTPException(status_code=400, detail="File is empty")

    stored_filename = f"{uuid.uuid4().hex}{extension}"
    file_path = UPLOAD_DIR / stored_filename
    file_path.write_bytes(contents)

    syllabus = Syllabus(
        class_id=class_id,
        original_filename=file.filename,
        stored_filename=stored_filename,
        content_type=file.content_type or "application/octet-stream",
        size_bytes=len(contents),
    )
    try:
        session.add(syllabus)
        session.commit()
    except Exception:
        file_path.unlink(missing_ok=True)  # don't leave an orphaned file behind
        raise
    session.refresh(syllabus)
    return syllabus


#list a class's syllabi, newest first
@app.get("/classes/{class_id}/syllabus", response_model=list[SyllabusPublic])
def list_syllabi(class_id: int, session: SessionDep):
    get_class_or_404(session, class_id)
    statement = (
        select(Syllabus)
        .where(Syllabus.class_id == class_id)
        .order_by(col(Syllabus.uploaded_at).desc())
    )
    return session.exec(statement).all()


#download a syllabus file
@app.get("/syllabus/{syllabus_id}/download")
def download_syllabus(syllabus_id: int, session: SessionDep):
    syllabus = get_syllabus_or_404(session, syllabus_id)
    file_path = UPLOAD_DIR / syllabus.stored_filename
    if not file_path.exists():
        # the row exists but the file is gone - a data problem worth knowing about
        raise HTTPException(status_code=404, detail="Syllabus file is missing from storage")
    return FileResponse(
        file_path,
        media_type=syllabus.content_type,
        filename=syllabus.original_filename,
    )


#delete a syllabus (its assignments are kept, just unlinked)
@app.delete("/syllabus/{syllabus_id}", status_code=204)
def delete_syllabus(syllabus_id: int, session: SessionDep):
    syllabus = get_syllabus_or_404(session, syllabus_id)
    file_path = UPLOAD_DIR / syllabus.stored_filename

    linked = session.exec(select(Assignment).where(Assignment.syllabus_id == syllabus_id)).all()
    for assignment in linked:
        assignment.syllabus_id = None
        session.add(assignment)

    session.delete(syllabus)
    session.commit()
    file_path.unlink(missing_ok=True)


# ---------- assignments ----------

#add an assignment to a class
@app.post("/classes/{class_id}/assignments", status_code=201, response_model=AssignmentPublic)
def add_assignment(class_id: int, assignment: AssignmentCreate, session: SessionDep):
    get_class_or_404(session, class_id)
    db_assignment = Assignment.model_validate(assignment, update={"class_id": class_id})
    session.add(db_assignment)
    session.commit()
    session.refresh(db_assignment)
    return db_assignment


#list a class's assignments, soonest due first (no due date goes last)
@app.get("/classes/{class_id}/assignments", response_model=list[AssignmentPublic])
def list_assignments(
    class_id: int,
    session: SessionDep,
    completed: bool | None = None,  # ?completed=false shows only unfinished work
):
    get_class_or_404(session, class_id)
    statement = select(Assignment).where(Assignment.class_id == class_id)
    if completed is not None:
        statement = statement.where(Assignment.completed == completed)
    statement = statement.order_by(
        col(Assignment.due_date).is_(None), col(Assignment.due_date)
    )
    return session.exec(statement).all()


# Must be defined ABOVE /assignments/{assignment_id}, or "upcoming" is read as an id
#unfinished assignments due within the next N days, across all classes (overdue included)
@app.get("/assignments/upcoming", response_model=list[AssignmentPublic])
def upcoming_assignments(
    session: SessionDep,
    days: Annotated[int, Query(ge=1, le=365)] = 7,
):
    cutoff = datetime.now(timezone.utc) + timedelta(days=days)
    statement = (
        select(Assignment)
        .where(col(Assignment.completed).is_(False))
        .where(col(Assignment.confirmed).is_(True))
        .where(col(Assignment.due_date).is_not(None))
        .where(col(Assignment.due_date) <= cutoff)
        .order_by(col(Assignment.due_date))
    )
    return session.exec(statement).all()


#get one assignment
@app.get("/assignments/{assignment_id}", response_model=AssignmentPublic)
def get_assignment(assignment_id: int, session: SessionDep):
    return get_assignment_or_404(session, assignment_id)


#edit an assignment - only the fields sent are changed
@app.patch("/assignments/{assignment_id}", response_model=AssignmentPublic)
def update_assignment(assignment_id: int, assignment: AssignmentUpdate, session: SessionDep):
    db_assignment = get_assignment_or_404(session, assignment_id)
    changes = assignment.model_dump(exclude_unset=True)
    db_assignment.sqlmodel_update(changes)
    # "in changes" (not .get) so sending due_date: null counts as a change
    if "due_date" in changes:
        sync_reminders(session, db_assignment)
    session.add(db_assignment)
    session.commit()
    session.refresh(db_assignment)
    return db_assignment


#delete an assignment
@app.delete("/assignments/{assignment_id}", status_code=204)
def delete_assignment(assignment_id: int, session: SessionDep):
    db_assignment = get_assignment_or_404(session, assignment_id)
    session.delete(db_assignment)
    session.commit()


#mark an assignment complete (calling it twice keeps the original completed_at)
@app.patch("/assignments/{assignment_id}/complete", response_model=AssignmentPublic)
def complete_assignment(assignment_id: int, session: SessionDep):
    db_assignment = get_assignment_or_404(session, assignment_id)
    if not db_assignment.completed:
        db_assignment.completed = True
        db_assignment.completed_at = datetime.now(timezone.utc)
        session.add(db_assignment)
        session.commit()
        session.refresh(db_assignment)
    return db_assignment


#undo a mistaken "complete"
@app.patch("/assignments/{assignment_id}/incomplete", response_model=AssignmentPublic)
def incomplete_assignment(assignment_id: int, session: SessionDep):
    db_assignment = get_assignment_or_404(session, assignment_id)
    if db_assignment.completed:
        db_assignment.completed = False
        db_assignment.completed_at = None
        session.add(db_assignment)
        session.commit()
        session.refresh(db_assignment)
    return db_assignment

# ---------- reminders ----------

#add a reminder to an assignment 
@app.post("/assignments/{assignment_id}/reminders", status_code=201, response_model=ReminderPublic)
def add_reminder(assignment_id: int, reminder: ReminderCreate, session: SessionDep):
    db_assignment = get_assignment_or_404(session, assignment_id)
    if db_assignment.due_date is None: 
        raise HTTPException(status_code=400, detail="Assignment has no due date to remind about")

    due = as_utc(db_assignment.due_date)
    remind_at = due - timedelta(minutes=reminder.minutes_before)
    if remind_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="That reminder time has already passed")

    db_reminder = Reminder.model_validate(
        reminder, update={"assignment_id": assignment_id, "remind_at": remind_at}
    )
    session.add(db_reminder)
    session.commit()
    session.refresh(db_reminder)
    return db_reminder

#list an assignments reminders
@app.get("/assignments/{assignment_id}/reminders", response_model=list[ReminderPublic])
def list_reminder(assignment_id: int, session: SessionDep):
    get_assignment_or_404(session, assignment_id)
    statement = (
        select(Reminder)
        .where(Reminder.assignment_id == assignment_id)
        .order_by(col(Reminder.remind_at))
    )

    return session.exec(statement).all()

@app.delete("/reminders/{reminder_id}", status_code=204)
def delete_reminder(reminder_id: int, session: SessionDep):
    reminder = get_reminder_or_404(session, reminder_id)
    session.delete(reminder)
    session.commit()