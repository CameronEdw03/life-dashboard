from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from models.reminder import Reminder


def days_from_now(days):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def make_reminder(client, class_id, title="Lab report", minutes_before=60):
    assignment = client.post(
        f"/classes/{class_id}/assignments", json={"title": title, "due_date": days_from_now(3)}
    ).json()
    reminder = client.post(
        f"/assignments/{assignment['id']}/reminders", json={"minutes_before": minutes_before}
    ).json()
    return assignment, reminder


def mark_sent(session, reminder_id, when=None):
    db_reminder = session.get(Reminder, reminder_id)
    db_reminder.sent_at = when or datetime.now(timezone.utc)
    session.add(db_reminder)
    session.commit()


def test_unsent_reminders_are_not_listed(client, class_id):
    make_reminder(client, class_id)
    assert client.get("/reminders/sent").json() == []


def test_sent_reminder_is_listed_with_names(client, class_id, session):
    assignment, reminder = make_reminder(client, class_id, title="Lab report", minutes_before=1440)
    mark_sent(session, reminder["id"])

    [item] = client.get("/reminders/sent").json()
    assert item["id"] == reminder["id"]
    assert item["assignment_id"] == assignment["id"]
    assert item["assignment_title"] == "Lab report"
    assert item["class_id"] == class_id
    assert item["class_subject"] == "CS101"
    assert item["minutes_before"] == 1440
    assert item["sent_at"] is not None


def test_default_window_is_last_24_hours(client, class_id, session):
    _, old = make_reminder(client, class_id, title="Old")
    _, new = make_reminder(client, class_id, title="New", minutes_before=30)
    mark_sent(session, old["id"], datetime.now(timezone.utc) - timedelta(hours=25))
    mark_sent(session, new["id"])

    assert [r["assignment_title"] for r in client.get("/reminders/sent").json()] == ["New"]


def test_since_filters_and_newest_first(client, class_id, session):
    _, a = make_reminder(client, class_id, title="A", minutes_before=30)
    _, b = make_reminder(client, class_id, title="B", minutes_before=60)
    _, c = make_reminder(client, class_id, title="C", minutes_before=90)
    now = datetime.now(timezone.utc)
    mark_sent(session, a["id"], now - timedelta(hours=3))
    mark_sent(session, b["id"], now - timedelta(hours=2))
    mark_sent(session, c["id"], now - timedelta(hours=1))

    query = urlencode({"since": (now - timedelta(hours=2, minutes=30)).isoformat()})
    assert [r["assignment_title"] for r in client.get(f"/reminders/sent?{query}").json()] == ["C", "B"]


def test_limit(client, class_id, session):
    for i in range(3):
        _, r = make_reminder(client, class_id, title=f"T{i}", minutes_before=30 + i)
        mark_sent(session, r["id"])
    assert len(client.get("/reminders/sent?limit=2").json()) == 2
    assert client.get("/reminders/sent?limit=0").status_code == 422
    assert client.get("/reminders/sent?limit=101").status_code == 422


def test_only_own_reminders(client, other_client, class_id, session):
    _, reminder = make_reminder(client, class_id)
    mark_sent(session, reminder["id"])
    assert other_client.get("/reminders/sent").json() == []
    assert len(client.get("/reminders/sent").json()) == 1


def test_requires_login(anon_client):
    assert anon_client.get("/reminders/sent").status_code == 401
