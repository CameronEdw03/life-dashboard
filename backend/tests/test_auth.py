from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlmodel import select

import auth
from models.user import User
from tests.conftest import PASSWORD


def signup(client, email="new@example.com", password=PASSWORD):
    return client.post("/auth/signup", json={"email": email, "password": password})


def login(client, email="new@example.com", password=PASSWORD):
    return client.post("/auth/login", data={"username": email, "password": password})


def days_from_now(days):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


# ---------- sign up ----------

def test_signup_returns_user_without_password(anon_client):
    response = signup(anon_client)
    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "new@example.com"
    assert "password" not in body and "hashed_password" not in body


def test_password_is_stored_hashed(anon_client, session):
    signup(anon_client)
    user = session.exec(select(User)).first()
    assert user.hashed_password != PASSWORD
    assert user.hashed_password.startswith("$argon2")


def test_duplicate_email_is_409_even_with_different_case(anon_client):
    assert signup(anon_client, "Cam@Example.com").status_code == 201
    assert signup(anon_client, "cam@example.com ").status_code == 409


@pytest.mark.parametrize("email", ["not-an-email", "a@b", "@example.com", ""])
def test_signup_rejects_bad_email(anon_client, email):
    assert signup(anon_client, email=email).status_code == 422


def test_signup_rejects_short_password(anon_client):
    assert signup(anon_client, password="short").status_code == 422


# ---------- log in ----------

def test_login_returns_bearer_token(anon_client):
    signup(anon_client)
    response = login(anon_client)
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    assert response.json()["access_token"]


def test_login_email_is_case_insensitive(anon_client):
    signup(anon_client, "new@example.com")
    assert login(anon_client, "NEW@Example.com").status_code == 200


def test_wrong_password_and_unknown_email_look_the_same(anon_client):
    signup(anon_client)
    wrong_password = login(anon_client, password="wrong-password")
    unknown_email = login(anon_client, email="nobody@example.com")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_me_returns_logged_in_user(client):
    response = client.get("/auth/me")
    assert response.status_code == 200
    assert response.json()["email"] == "student@example.com"


# ---------- tokens ----------

def test_no_token_is_401(anon_client):
    assert anon_client.get("/classes").status_code == 401
    assert anon_client.get("/auth/me").status_code == 401


def test_garbage_token_is_401(anon_client):
    headers = {"Authorization": "Bearer not.a.token"}
    assert anon_client.get("/classes", headers=headers).status_code == 401


def test_token_signed_with_another_key_is_401(anon_client):
    signup(anon_client)
    forged = jwt.encode({"sub": "1"}, "someone-elses-secret-that-is-at-least-32-bytes", algorithm="HS256")
    headers = {"Authorization": f"Bearer {forged}"}
    assert anon_client.get("/auth/me", headers=headers).status_code == 401


def test_expired_token_is_401(anon_client):
    signup(anon_client)
    expired = jwt.encode(
        {"sub": "1", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
        auth.JWT_SECRET,
        algorithm=auth.JWT_ALGORITHM,
    )
    headers = {"Authorization": f"Bearer {expired}"}
    assert anon_client.get("/auth/me", headers=headers).status_code == 401


def test_health_checks_stay_public(anon_client):
    assert anon_client.get("/healthz").status_code == 200
    assert anon_client.get("/readyz").status_code == 200


# ---------- users only see their own data ----------

def test_class_list_only_shows_own_classes(client, other_client):
    client.post("/classes", json={"subject": "Mine", "professor": "A"})
    other_client.post("/classes", json={"subject": "Theirs", "professor": "B"})

    assert [c["subject"] for c in client.get("/classes").json()] == ["Mine"]
    assert [c["subject"] for c in other_client.get("/classes").json()] == ["Theirs"]


def test_other_users_class_is_404_for_every_action(client, other_client, class_id):
    url = f"/classes/{class_id}"
    assert other_client.get(url).status_code == 404
    assert other_client.patch(url, json={"subject": "hacked"}).status_code == 404
    assert other_client.delete(url).status_code == 404
    assert other_client.get(f"{url}/assignments").status_code == 404
    assert other_client.post(f"{url}/assignments", json={"title": "x"}).status_code == 404
    assert other_client.get(f"{url}/syllabus").status_code == 404
    files = {"file": ("s.pdf", b"%PDF-1.4 test", "application/pdf")}
    assert other_client.post(f"{url}/syllabus", files=files).status_code == 404

    assert client.get(url).json()["subject"] == "CS101"  # still there, untouched


def test_other_users_assignment_and_reminders_are_404(client, other_client, class_id):
    assignment = client.post(
        f"/classes/{class_id}/assignments", json={"title": "HW", "due_date": days_from_now(5)}
    ).json()
    reminder = client.post(
        f"/assignments/{assignment['id']}/reminders", json={"minutes_before": 60}
    ).json()

    url = f"/assignments/{assignment['id']}"
    assert other_client.get(url).status_code == 404
    assert other_client.patch(url, json={"title": "hacked"}).status_code == 404
    assert other_client.patch(f"{url}/complete").status_code == 404
    assert other_client.delete(url).status_code == 404
    assert other_client.get(f"{url}/reminders").status_code == 404
    assert other_client.post(f"{url}/reminders", json={"minutes_before": 30}).status_code == 404
    assert other_client.delete(f"/reminders/{reminder['id']}").status_code == 404

    assert client.get(url).json()["title"] == "HW"
    assert len(client.get(f"{url}/reminders").json()) == 1


def test_other_users_syllabus_is_404(client, other_client, class_id):
    files = {"file": ("s.pdf", b"%PDF-1.4 test", "application/pdf")}
    syllabus = client.post(f"/classes/{class_id}/syllabus", files=files).json()

    assert other_client.get(f"/syllabus/{syllabus['id']}/download").status_code == 404
    assert other_client.delete(f"/syllabus/{syllabus['id']}").status_code == 404
    assert client.get(f"/syllabus/{syllabus['id']}/download").status_code == 200


def test_upcoming_only_shows_own_assignments(client, other_client, class_id):
    client.post(f"/classes/{class_id}/assignments", json={"title": "Mine", "due_date": days_from_now(2)})
    other_class = other_client.post("/classes", json={"subject": "X", "professor": "Y"}).json()
    other_client.post(
        f"/classes/{other_class['id']}/assignments", json={"title": "Theirs", "due_date": days_from_now(2)}
    )

    assert [a["title"] for a in client.get("/assignments/upcoming").json()] == ["Mine"]
    assert [a["title"] for a in other_client.get("/assignments/upcoming").json()] == ["Theirs"]
