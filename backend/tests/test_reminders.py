from datetime import datetime, timedelta, timezone

from models.reminder import Reminder


DAY = 24 * 60  # minutes


def days_from_now(days):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def parse(value):
    # API datetimes come back as ISO strings; make them comparable
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def add_assignment(client, class_id, **fields):
    response = client.post(f"/classes/{class_id}/assignments", json={"title": "HW", **fields})
    assert response.status_code == 201
    return response.json()


def add_reminder(client, assignment_id, minutes_before):
    return client.post(
        f"/assignments/{assignment_id}/reminders", json={"minutes_before": minutes_before}
    )


def list_reminders(client, assignment_id):
    response = client.get(f"/assignments/{assignment_id}/reminders")
    assert response.status_code == 200
    return response.json()


# ---------- create ----------

def test_add_reminder_computes_remind_at(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))

    response = add_reminder(client, assignment["id"], DAY)

    assert response.status_code == 201
    body = response.json()
    assert body["sent_at"] is None
    assert parse(body["remind_at"]) == parse(assignment["due_date"]) - timedelta(days=1)


def test_add_reminder_without_due_date_is_400(client, class_id):
    assignment = add_assignment(client, class_id)
    assert add_reminder(client, assignment["id"], 60).status_code == 400


def test_add_reminder_in_the_past_is_400(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(1))
    assert add_reminder(client, assignment["id"], 3 * DAY).status_code == 400


def test_add_reminder_rejects_bad_minutes(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    assert add_reminder(client, assignment["id"], 0).status_code == 422
    assert add_reminder(client, assignment["id"], -10).status_code == 422
    assert add_reminder(client, assignment["id"], 31 * DAY).status_code == 422


def test_add_reminder_to_missing_assignment_is_404(client):
    assert add_reminder(client, 999, 60).status_code == 404


# ---------- list / delete ----------

def test_list_is_soonest_first(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    add_reminder(client, assignment["id"], 60)    # 1 hour before -> later
    add_reminder(client, assignment["id"], DAY)   # 1 day before  -> sooner

    reminders = list_reminders(client, assignment["id"])

    assert [r["minutes_before"] for r in reminders] == [DAY, 60]


def test_list_for_missing_assignment_is_404(client):
    assert client.get("/assignments/999/reminders").status_code == 404


def test_delete_reminder(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    reminder = add_reminder(client, assignment["id"], 60).json()

    assert client.delete(f"/reminders/{reminder['id']}").status_code == 204
    assert list_reminders(client, assignment["id"]) == []


def test_delete_missing_reminder_is_404(client):
    assert client.delete("/reminders/999").status_code == 404


# ---------- due date sync ----------

def test_moving_due_date_moves_reminders(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    before = add_reminder(client, assignment["id"], DAY).json()

    client.patch(f"/assignments/{assignment['id']}", json={"due_date": days_from_now(7)})

    after = list_reminders(client, assignment["id"])[0]
    moved_by = parse(after["remind_at"]) - parse(before["remind_at"])
    assert abs(moved_by - timedelta(days=2)) < timedelta(seconds=5)


def test_editing_other_fields_leaves_reminders_alone(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    before = add_reminder(client, assignment["id"], DAY).json()

    client.patch(f"/assignments/{assignment['id']}", json={"title": "Renamed"})

    after = list_reminders(client, assignment["id"])[0]
    assert after["remind_at"] == before["remind_at"]


def test_clearing_due_date_deletes_unsent_reminders(client, class_id):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    add_reminder(client, assignment["id"], DAY)

    client.patch(f"/assignments/{assignment['id']}", json={"due_date": None})

    assert list_reminders(client, assignment["id"]) == []


def test_clearing_due_date_keeps_sent_reminders(client, class_id, session):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    reminder = add_reminder(client, assignment["id"], DAY).json()
    mark_sent(session, reminder["id"])

    client.patch(f"/assignments/{assignment['id']}", json={"due_date": None})

    assert [r["id"] for r in list_reminders(client, assignment["id"])] == [reminder["id"]]


def test_extended_deadline_rearms_sent_reminder(client, class_id, session):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    reminder = add_reminder(client, assignment["id"], DAY).json()
    mark_sent(session, reminder["id"])

    client.patch(f"/assignments/{assignment['id']}", json={"due_date": days_from_now(10)})

    assert list_reminders(client, assignment["id"])[0]["sent_at"] is None


def test_earlier_deadline_keeps_unsent_reminder_due_now(client, class_id):
    # A reminder whose new time is already past stays unsent, so the sender fires it next run
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    add_reminder(client, assignment["id"], 2 * DAY)

    client.patch(f"/assignments/{assignment['id']}", json={"due_date": days_from_now(1)})

    after = list_reminders(client, assignment["id"])[0]
    assert after["sent_at"] is None
    assert parse(after["remind_at"]) < datetime.now(timezone.utc)


def test_deleting_assignment_deletes_its_reminders(client, class_id, session):
    assignment = add_assignment(client, class_id, due_date=days_from_now(5))
    reminder = add_reminder(client, assignment["id"], DAY).json()

    assert client.delete(f"/assignments/{assignment['id']}").status_code == 204

    session.expire_all()
    assert session.get(Reminder, reminder["id"]) is None


# No route marks reminders as sent yet (that's the sender's job), so set it directly
def mark_sent(session, reminder_id):
    db_reminder = session.get(Reminder, reminder_id)
    db_reminder.sent_at = datetime.now(timezone.utc)
    session.add(db_reminder)
    session.commit()
