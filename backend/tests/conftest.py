# Shared test setup. pytest loads this file automatically before running any test.
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

import main
from database import get_session


@pytest.fixture
def session():
    # A brand-new in-memory database for every test, so tests never touch real data
    # or affect each other. StaticPool keeps the single in-memory DB alive across requests.
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


PASSWORD = "correct-horse-battery"


def sign_up_and_log_in(client, email, password=PASSWORD):
    client.post("/auth/signup", json={"email": email, "password": password})
    response = client.post("/auth/login", data={"username": email, "password": password})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def anon_client(session, tmp_path, monkeypatch):
    # A client with no login, for testing sign-up, sign-in and 401s
    # Swap the real session dependency for the test one
    main.app.dependency_overrides[get_session] = lambda: session
    # Save uploads to a temporary folder pytest cleans up for us
    monkeypatch.setattr(main, "UPLOAD_DIR", tmp_path)

    yield TestClient(main.app)

    main.app.dependency_overrides.clear()


@pytest.fixture
def client(anon_client):
    # Logged in as one user - what most tests use
    return TestClient(main.app, headers=sign_up_and_log_in(anon_client, "student@example.com"))


@pytest.fixture
def other_client(anon_client):
    # A second, separate user - for checking users can't see each other's data
    return TestClient(main.app, headers=sign_up_and_log_in(anon_client, "other@example.com"))


@pytest.fixture
def class_id(client):
    response = client.post("/classes", json={"subject": "CS101", "professor": "Smith"})
    return response.json()["id"]
