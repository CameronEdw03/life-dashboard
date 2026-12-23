import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import AwareDatetime
from sqlalchemy import func, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlmodel import SQLModel, Session, col, select

from auth import CurrentUser, create_access_token, hash_password, verify_password
from database import engine, get_session
from models.classes import Classes, ClassCreate, ClassPublic, ClassUpdate
from models.syllabus import Syllabus, SyllabusPublic
from models.assignment import (
    Assignment,
    AssignmentCreate,
    AssignmentPublic,
    AssignmentUpdate,
)
from models.reminder import Reminder, ReminderCreate, ReminderNotification, ReminderPublic
from models.note import Note, NoteCreate, NotePublic, NoteUpdate
from models.project import (
    Project,
    ProjectCreate,
    ProjectNote,
    ProjectNoteCreate,
    ProjectNotePublic,
    ProjectNoteUpdate,
    ProjectPublic,
    ProjectTask,
    ProjectUpdate,
    TaskCreate,
    TaskDue,
    TaskMove,
    TaskPublic,
    TaskStatus,
    TaskUpdate,
)
from models.user import Token, User, UserCreate, UserPublic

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


# Behind the Ingress the API is served under /api (the prefix is stripped before it gets here).
# root_path tells FastAPI about the prefix so /docs loads /api/openapi.json correctly.
app = FastAPI(lifespan=lifespan, root_path=os.getenv("ROOT_PATH", ""))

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


# ---------- auth ----------

#create an account
@app.post("/auth/signup", status_code=201, response_model=UserPublic)
def signup(new_user: UserCreate, session: SessionDep):
    if session.exec(select(User).where(User.email == new_user.email)).first():
        raise HTTPException(status_code=409, detail="An account with that email already exists")
    user = User(email=new_user.email, hashed_password=hash_password(new_user.password))
    try:
        session.add(user)
        session.commit()
    except IntegrityError:
        # two sign-ups for the same email at the same moment: the unique index catches the second
        session.rollback()
        raise HTTPException(status_code=409, detail="An account with that email already exists")
    session.refresh(user)
    return user


#sign in - send the email as "username" (the OAuth2 form standard the /docs Authorize button uses)
@app.post("/auth/login", response_model=Token)
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep):
    email = form.username.strip().lower()
    user = session.exec(select(User).where(User.email == email)).first()
    # same message either way, so a failed login doesn't reveal which emails have accounts
    if not verify_password(form.password, user.hashed_password if user else None):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return Token(access_token=create_access_token(user.id))


#who am I?
@app.get("/auth/me", response_model=UserPublic)
def me(user: CurrentUser):
    return user


# ---------- helpers ----------
# Each lookup also checks ownership. Someone else's item is a 404, not a 403,
# so users can't even find out which ids exist.

def get_class_or_404(session: Session, class_id: int, user: User) -> Classes:
    db_class = session.get(Classes, class_id)
    if not db_class or db_class.user_id != user.id:
        raise HTTPException(status_code=404, detail="Class not found")
    return db_class


def get_assignment_or_404(session: Session, assignment_id: int, user: User) -> Assignment:
    db_assignment = session.get(Assignment, assignment_id)
    if not db_assignment or db_assignment.course.user_id != user.id:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return db_assignment


def get_syllabus_or_404(session: Session, syllabus_id: int, user: User) -> Syllabus:
    syllabus = session.get(Syllabus, syllabus_id)
    if not syllabus or syllabus.course.user_id != user.id:
        raise HTTPException(status_code=404, detail="Syllabus not found")
    return syllabus

def as_utc(value: datetime) -> datetime:
    # SQLite drops timezone info, so dates read back from the DB are naive
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value

def get_reminder_or_404(session: Session, reminder_id: int, user: User) -> Reminder:
    reminder = session.get(Reminder, reminder_id)
    if not reminder or reminder.assignment.course.user_id != user.id:
        raise HTTPException(status_code=404, detail="Reminder not found")
    return reminder


def get_note_or_404(session: Session, note_id: int, user: User) -> Note:
    note = session.get(Note, note_id)
    if not note or note.assignment.course.user_id != user.id:
        raise HTTPException(status_code=404, detail="Note not found")
    return note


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
def get_classes(session: SessionDep, user: CurrentUser):
    return session.exec(select(Classes).where(Classes.user_id == user.id)).all()


#add a class
@app.post("/classes", status_code=201, response_model=ClassPublic)
def add_class(subject: ClassCreate, session: SessionDep, user: CurrentUser):
    db_class = Classes.model_validate(subject, update={"user_id": user.id})
    session.add(db_class)
    session.commit()
    session.refresh(db_class)
    return db_class


#get class by id
@app.get("/classes/{class_id}", response_model=ClassPublic)
def get_class(class_id: int, session: SessionDep, user: CurrentUser):
    return get_class_or_404(session, class_id, user)


#edit a class - only the fields sent are changed
@app.patch("/classes/{class_id}", response_model=ClassPublic)
def update_class(class_id: int, subject: ClassUpdate, session: SessionDep, user: CurrentUser):
    db_class = get_class_or_404(session, class_id, user)
    db_class.sqlmodel_update(subject.model_dump(exclude_unset=True))
    session.add(db_class)
    session.commit()
    session.refresh(db_class)
    return db_class


#delete a class (its syllabi and assignments are deleted too)
@app.delete("/classes/{class_id}", status_code=204)
def delete_class(class_id: int, session: SessionDep, user: CurrentUser):
    db_class = get_class_or_404(session, class_id, user)

    # collect file paths before the rows are gone; delete files only after the commit succeeds
    file_paths = [UPLOAD_DIR / s.stored_filename for s in db_class.syllabi]

    session.delete(db_class)
    session.commit()

    for path in file_paths:
        path.unlink(missing_ok=True)


# ---------- syllabus ----------

#upload a syllabus
@app.post("/classes/{class_id}/syllabus", status_code=201, response_model=SyllabusPublic)
def upload_syllabus(class_id: int, session: SessionDep, user: CurrentUser, file: UploadFile = File(...)):
    get_class_or_404(session, class_id, user)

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
def list_syllabi(class_id: int, session: SessionDep, user: CurrentUser):
    get_class_or_404(session, class_id, user)
    statement = (
        select(Syllabus)
        .where(Syllabus.class_id == class_id)
        .order_by(col(Syllabus.uploaded_at).desc())
    )
    return session.exec(statement).all()


#download a syllabus file
@app.get("/syllabus/{syllabus_id}/download")
def download_syllabus(syllabus_id: int, session: SessionDep, user: CurrentUser):
    syllabus = get_syllabus_or_404(session, syllabus_id, user)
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
def delete_syllabus(syllabus_id: int, session: SessionDep, user: CurrentUser):
    syllabus = get_syllabus_or_404(session, syllabus_id, user)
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
def add_assignment(class_id: int, assignment: AssignmentCreate, session: SessionDep, user: CurrentUser):
    get_class_or_404(session, class_id, user)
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
    user: CurrentUser,
    completed: bool | None = None,  # ?completed=false shows only unfinished work
):
    get_class_or_404(session, class_id, user)
    statement = select(Assignment).where(Assignment.class_id == class_id)
    if completed is not None:
        statement = statement.where(Assignment.completed == completed)
    statement = statement.order_by(
        col(Assignment.due_date).is_(None), col(Assignment.due_date)
    )
    return session.exec(statement).all()


#list every assignment across the user's classes, optionally only those due in [start, end) - used by the calendar
@app.get("/assignments", response_model=list[AssignmentPublic])
def list_all_assignments(
    session: SessionDep,
    user: CurrentUser,
    start: AwareDatetime | None = None,
    end: AwareDatetime | None = None,
):
    statement = select(Assignment).join(Classes).where(Classes.user_id == user.id)
    if start is not None:
        statement = statement.where(col(Assignment.due_date) >= start)
    if end is not None:
        statement = statement.where(col(Assignment.due_date) < end)
    statement = statement.order_by(col(Assignment.due_date).is_(None), col(Assignment.due_date))
    return session.exec(statement).all()


# Must be defined ABOVE /assignments/{assignment_id}, or "upcoming" is read as an id
#unfinished assignments due within the next N days, across all classes (overdue included)
@app.get("/assignments/upcoming", response_model=list[AssignmentPublic])
def upcoming_assignments(
    session: SessionDep,
    user: CurrentUser,
    days: Annotated[int, Query(ge=1, le=365)] = 7,
):
    cutoff = datetime.now(timezone.utc) + timedelta(days=days)
    statement = (
        select(Assignment)
        .join(Classes)
        .where(Classes.user_id == user.id)
        .where(col(Assignment.completed).is_(False))
        .where(col(Assignment.confirmed).is_(True))
        .where(col(Assignment.due_date).is_not(None))
        .where(col(Assignment.due_date) <= cutoff)
        .order_by(col(Assignment.due_date))
    )
    return session.exec(statement).all()


#get one assignment
@app.get("/assignments/{assignment_id}", response_model=AssignmentPublic)
def get_assignment(assignment_id: int, session: SessionDep, user: CurrentUser):
    return get_assignment_or_404(session, assignment_id, user)


#edit an assignment - only the fields sent are changed
@app.patch("/assignments/{assignment_id}", response_model=AssignmentPublic)
def update_assignment(assignment_id: int, assignment: AssignmentUpdate, session: SessionDep, user: CurrentUser):
    db_assignment = get_assignment_or_404(session, assignment_id, user)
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
def delete_assignment(assignment_id: int, session: SessionDep, user: CurrentUser):
    db_assignment = get_assignment_or_404(session, assignment_id, user)
    session.delete(db_assignment)
    session.commit()


#mark an assignment complete (calling it twice keeps the original completed_at)
@app.patch("/assignments/{assignment_id}/complete", response_model=AssignmentPublic)
def complete_assignment(assignment_id: int, session: SessionDep, user: CurrentUser):
    db_assignment = get_assignment_or_404(session, assignment_id, user)
    if not db_assignment.completed:
        db_assignment.completed = True
        db_assignment.completed_at = datetime.now(timezone.utc)
        session.add(db_assignment)
        session.commit()
        session.refresh(db_assignment)
    return db_assignment


#undo a mistaken "complete"
@app.patch("/assignments/{assignment_id}/incomplete", response_model=AssignmentPublic)
def incomplete_assignment(assignment_id: int, session: SessionDep, user: CurrentUser):
    db_assignment = get_assignment_or_404(session, assignment_id, user)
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
def add_reminder(assignment_id: int, reminder: ReminderCreate, session: SessionDep, user: CurrentUser):
    db_assignment = get_assignment_or_404(session, assignment_id, user)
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
def list_reminder(assignment_id: int, session: SessionDep, user: CurrentUser):
    get_assignment_or_404(session, assignment_id, user)
    statement = (
        select(Reminder)
        .where(Reminder.assignment_id == assignment_id)
        .order_by(col(Reminder.remind_at))
    )

    return session.exec(statement).all()

#reminders the sender has fired since a point in time (default: the last 24 hours), newest first.
#The frontend polls this to pop up reminders while the app is open.
@app.get("/reminders/sent", response_model=list[ReminderNotification])
def sent_reminders(
    session: SessionDep,
    user: CurrentUser,
    since: AwareDatetime | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    since = since or datetime.now(timezone.utc) - timedelta(hours=24)
    statement = (
        select(Reminder, Assignment, Classes)
        .join(Assignment, col(Reminder.assignment_id) == Assignment.id)
        .join(Classes, col(Assignment.class_id) == Classes.id)
        .where(Classes.user_id == user.id)
        .where(col(Reminder.sent_at).is_not(None))
        .where(col(Reminder.sent_at) >= since)
        .order_by(col(Reminder.sent_at).desc(), col(Reminder.id).desc())
        .limit(limit)
    )
    return [
        ReminderNotification(
            id=reminder.id,
            assignment_id=assignment.id,
            assignment_title=assignment.title,
            class_id=course.id,
            class_subject=course.subject,
            due_date=assignment.due_date,
            minutes_before=reminder.minutes_before,
            sent_at=reminder.sent_at,
        )
        for reminder, assignment, course in session.exec(statement).all()
    ]


@app.delete("/reminders/{reminder_id}", status_code=204)
def delete_reminder(reminder_id: int, session: SessionDep, user: CurrentUser):
    reminder = get_reminder_or_404(session, reminder_id, user)
    session.delete(reminder)
    session.commit()


# ---------- notes ----------

#add a note to an assignment
@app.post("/assignments/{assignment_id}/notes", status_code=201, response_model=NotePublic)
def add_note(assignment_id: int, note: NoteCreate, session: SessionDep, user: CurrentUser):
    get_assignment_or_404(session, assignment_id, user)
    db_note = Note.model_validate(note, update={"assignment_id": assignment_id})
    session.add(db_note)
    session.commit()
    session.refresh(db_note)
    return db_note


#list an assignment's notes, newest first
@app.get("/assignments/{assignment_id}/notes", response_model=list[NotePublic])
def list_notes(assignment_id: int, session: SessionDep, user: CurrentUser):
    get_assignment_or_404(session, assignment_id, user)
    statement = (
        select(Note)
        .where(Note.assignment_id == assignment_id)
        .order_by(col(Note.created_at).desc(), col(Note.id).desc())
    )
    return session.exec(statement).all()


#edit a note
@app.patch("/notes/{note_id}", response_model=NotePublic)
def update_note(note_id: int, note: NoteUpdate, session: SessionDep, user: CurrentUser):
    db_note = get_note_or_404(session, note_id, user)
    db_note.body = note.body
    db_note.updated_at = datetime.now(timezone.utc)
    session.add(db_note)
    session.commit()
    session.refresh(db_note)
    return db_note


#delete a note
@app.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: int, session: SessionDep, user: CurrentUser):
    db_note = get_note_or_404(session, note_id, user)
    session.delete(db_note)
    session.commit()


# ---------- projects ----------
# A project belongs to a class and has a kanban board (tasks in To do / In progress / Done)
# and its own notes.

def get_project_or_404(session: Session, project_id: int, user: User) -> Project:
    project = session.get(Project, project_id)
    if not project or project.course.user_id != user.id:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


def get_task_or_404(session: Session, task_id: int, user: User) -> ProjectTask:
    task = session.get(ProjectTask, task_id)
    if not task or task.project.course.user_id != user.id:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


def get_project_note_or_404(session: Session, note_id: int, user: User) -> ProjectNote:
    note = session.get(ProjectNote, note_id)
    if not note or note.project.course.user_id != user.id:
        raise HTTPException(status_code=404, detail="Note not found")
    return note


def with_task_counts(session: Session, projects: list[Project]) -> list[ProjectPublic]:
    # One grouped query for all the projects, instead of loading every task of every project
    counts: dict[int, dict[str, int]] = {p.id: {} for p in projects}
    if projects:
        rows = session.exec(
            select(ProjectTask.project_id, ProjectTask.status, func.count())
            .where(col(ProjectTask.project_id).in_(list(counts)))
            .group_by(ProjectTask.project_id, ProjectTask.status)
        ).all()
        for project_id, status, count in rows:
            counts[project_id][TaskStatus(status).value] = count
    return [
        ProjectPublic.model_validate(
            p,
            update={
                "todo_count": counts[p.id].get("todo", 0),
                "in_progress_count": counts[p.id].get("in_progress", 0),
                "done_count": counts[p.id].get("done", 0),
            },
        )
        for p in projects
    ]


def column_tasks(session: Session, project_id: int, status: TaskStatus, exclude_id: int | None = None) -> list[ProjectTask]:
    statement = (
        select(ProjectTask)
        .where(ProjectTask.project_id == project_id)
        .where(ProjectTask.status == status)
        .order_by(col(ProjectTask.position), col(ProjectTask.id))
    )
    if exclude_id is not None:
        statement = statement.where(ProjectTask.id != exclude_id)
    return list(session.exec(statement).all())


def project_tasks(session: Session, project_id: int) -> list[ProjectTask]:
    statement = (
        select(ProjectTask)
        .where(ProjectTask.project_id == project_id)
        .order_by(col(ProjectTask.position), col(ProjectTask.id))
    )
    return list(session.exec(statement).all())


project_order = (col(Project.due_date).is_(None), col(Project.due_date), col(Project.created_at))


def user_projects(session: Session, user: User, status: TaskStatus | None = None, exclude_id: int | None = None) -> list[Project]:
    statement = (
        select(Project)
        .join(Classes)
        .where(Classes.user_id == user.id)
        .order_by(col(Project.position), col(Project.id))
    )
    if status is not None:
        statement = statement.where(Project.status == status)
    if exclude_id is not None:
        statement = statement.where(Project.id != exclude_id)
    return list(session.exec(statement).all())


def renumber(rows) -> None:
    for position, row in enumerate(rows):
        row.position = position


#list a class's projects (soonest due first, undated last)
@app.get("/classes/{class_id}/projects", response_model=list[ProjectPublic])
def list_class_projects(class_id: int, session: SessionDep, user: CurrentUser):
    get_class_or_404(session, class_id, user)
    projects = session.exec(select(Project).where(Project.class_id == class_id).order_by(*project_order)).all()
    return with_task_counts(session, list(projects))


#create a project in a class
@app.post("/classes/{class_id}/projects", status_code=201, response_model=ProjectPublic)
def create_project(class_id: int, project: ProjectCreate, session: SessionDep, user: CurrentUser):
    get_class_or_404(session, class_id, user)
    position = len(user_projects(session, user, project.status))
    db_project = Project.model_validate(project, update={"class_id": class_id, "position": position})
    session.add(db_project)
    session.commit()
    session.refresh(db_project)
    return with_task_counts(session, [db_project])[0]


#list every project across the user's classes, in board order
@app.get("/projects", response_model=list[ProjectPublic])
def list_projects(session: SessionDep, user: CurrentUser):
    return with_task_counts(session, user_projects(session, user))


#move a project on the projects board; returns the whole board
@app.post("/projects/{project_id}/move", response_model=list[ProjectPublic])
def move_project(project_id: int, move: TaskMove, session: SessionDep, user: CurrentUser):
    project = get_project_or_404(session, project_id, user)
    old_status = project.status
    target = user_projects(session, user, move.status, exclude_id=project.id)
    target.insert(min(move.index, len(target)), project)
    renumber(target)
    if old_status != move.status:
        renumber(user_projects(session, user, old_status, exclude_id=project.id))
        project.status = move.status
    session.commit()
    return with_task_counts(session, user_projects(session, user))


#get one project
@app.get("/projects/{project_id}", response_model=ProjectPublic)
def get_project(project_id: int, session: SessionDep, user: CurrentUser):
    return with_task_counts(session, [get_project_or_404(session, project_id, user)])[0]


#edit a project - only the fields sent are changed
@app.patch("/projects/{project_id}", response_model=ProjectPublic)
def update_project(project_id: int, changes: ProjectUpdate, session: SessionDep, user: CurrentUser):
    project = get_project_or_404(session, project_id, user)
    project.sqlmodel_update(changes.model_dump(exclude_unset=True))
    session.add(project)
    session.commit()
    session.refresh(project)
    return with_task_counts(session, [project])[0]


#delete a project (its tasks and notes are deleted too)
@app.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: int, session: SessionDep, user: CurrentUser):
    project = get_project_or_404(session, project_id, user)
    status = project.status
    session.delete(project)
    renumber(user_projects(session, user, status, exclude_id=project_id))
    session.commit()


# ---------- project tasks (kanban cards) ----------

#list a project's tasks, in board order (group by status on the client)
@app.get("/projects/{project_id}/tasks", response_model=list[TaskPublic])
def list_tasks(project_id: int, session: SessionDep, user: CurrentUser):
    get_project_or_404(session, project_id, user)
    return project_tasks(session, project_id)


#add a task to the bottom of a column
@app.post("/projects/{project_id}/tasks", status_code=201, response_model=TaskPublic)
def create_task(project_id: int, task: TaskCreate, session: SessionDep, user: CurrentUser):
    get_project_or_404(session, project_id, user)
    position = len(column_tasks(session, project_id, task.status))
    db_task = ProjectTask.model_validate(
        task,
        update={
            "project_id": project_id,
            "position": position,
            "completed_at": datetime.now(timezone.utc) if task.status == TaskStatus.done else None,
        },
    )
    session.add(db_task)
    session.commit()
    session.refresh(db_task)
    return db_task


# Must be defined ABOVE /tasks/{task_id}, or "due" is read as an id
#unfinished tasks due within the next N days across all projects (overdue included) - used by Today
@app.get("/tasks/due", response_model=list[TaskDue])
def due_tasks(
    session: SessionDep,
    user: CurrentUser,
    days: Annotated[int, Query(ge=1, le=365)] = 7,
):
    cutoff = datetime.now(timezone.utc) + timedelta(days=days)
    statement = (
        select(ProjectTask, Project)
        .join(Project)
        .join(Classes)
        .where(Classes.user_id == user.id)
        .where(ProjectTask.status != TaskStatus.done)
        .where(col(ProjectTask.due_date).is_not(None))
        .where(col(ProjectTask.due_date) <= cutoff)
        .order_by(col(ProjectTask.due_date))
    )
    return [
        TaskDue.model_validate(task, update={"project_name": project.name, "class_id": project.class_id})
        for task, project in session.exec(statement).all()
    ]


#edit a task's title, details or due date
@app.patch("/tasks/{task_id}", response_model=TaskPublic)
def update_task(task_id: int, changes: TaskUpdate, session: SessionDep, user: CurrentUser):
    task = get_task_or_404(session, task_id, user)
    task.sqlmodel_update(changes.model_dump(exclude_unset=True))
    session.add(task)
    session.commit()
    session.refresh(task)
    return task


#move a task to a column and position (drag and drop); returns the whole board
@app.post("/tasks/{task_id}/move", response_model=list[TaskPublic])
def move_task(task_id: int, move: TaskMove, session: SessionDep, user: CurrentUser):
    task = get_task_or_404(session, task_id, user)
    old_status = task.status

    # Put the task into the target column at the requested index, then renumber that column
    # 0..n-1. Renumbering on every move keeps the order exact and self-healing: any gaps or
    # ties (e.g. from two tabs moving cards at once) are fixed by the next move.
    target = column_tasks(session, task.project_id, move.status, exclude_id=task.id)
    target.insert(min(move.index, len(target)), task)
    for position, t in enumerate(target):
        t.position = position
        session.add(t)

    if old_status != move.status:
        for position, t in enumerate(column_tasks(session, task.project_id, old_status, exclude_id=task.id)):
            t.position = position
            session.add(t)
        task.status = move.status
        task.completed_at = datetime.now(timezone.utc) if move.status == TaskStatus.done else None

    session.commit()
    return project_tasks(session, task.project_id)


#delete a task (the rest of its column closes the gap)
@app.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, session: SessionDep, user: CurrentUser):
    task = get_task_or_404(session, task_id, user)
    project_id, status = task.project_id, task.status
    session.delete(task)
    for position, t in enumerate(column_tasks(session, project_id, status, exclude_id=task_id)):
        t.position = position
        session.add(t)
    session.commit()


# ---------- project notes ----------

#list a project's notes, most recently edited first
@app.get("/projects/{project_id}/notes", response_model=list[ProjectNotePublic])
def list_project_notes(project_id: int, session: SessionDep, user: CurrentUser):
    get_project_or_404(session, project_id, user)
    statement = (
        select(ProjectNote)
        .where(ProjectNote.project_id == project_id)
        .order_by(col(ProjectNote.updated_at).desc(), col(ProjectNote.id).desc())
    )
    return session.exec(statement).all()


#add a note to a project (may start blank)
@app.post("/projects/{project_id}/notes", status_code=201, response_model=ProjectNotePublic)
def create_project_note(project_id: int, note: ProjectNoteCreate, session: SessionDep, user: CurrentUser):
    get_project_or_404(session, project_id, user)
    db_note = ProjectNote.model_validate(note, update={"project_id": project_id})
    session.add(db_note)
    session.commit()
    session.refresh(db_note)
    return db_note


#edit a project note's title and/or body
@app.patch("/project-notes/{note_id}", response_model=ProjectNotePublic)
def update_project_note(note_id: int, changes: ProjectNoteUpdate, session: SessionDep, user: CurrentUser):
    note = get_project_note_or_404(session, note_id, user)
    note.sqlmodel_update(changes.model_dump(exclude_unset=True))
    note.updated_at = datetime.now(timezone.utc)
    session.add(note)
    session.commit()
    session.refresh(note)
    return note


#delete a project note
@app.delete("/project-notes/{note_id}", status_code=204)
def delete_project_note(note_id: int, session: SessionDep, user: CurrentUser):
    session.delete(get_project_note_or_404(session, note_id, user))
    session.commit()
