import os

from sqlmodel import Session, create_engine

# Set DATABASE_URL to use Postgres; falls back to the local SQLite file if it isn't set
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///study_companion.db")

# check_same_thread is a SQLite-only option - Postgres rejects it
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

# Set SQL_ECHO=true to log every SQL statement (noisy - handy for debugging only)
SQL_ECHO = os.getenv("SQL_ECHO", "false").lower() == "true"

engine = create_engine(
    DATABASE_URL,
    echo=SQL_ECHO,
    connect_args=connect_args,
    # Test each pooled connection before using it, so a DB restart doesn't fail the next request
    pool_pre_ping=True,
)


# FastAPI dependency: opens one session per request and closes it afterwards.
# Tests swap this out for a session on a temporary database.
def get_session():
    with Session(engine) as session:
        yield session
