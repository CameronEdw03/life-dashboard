from datetime import datetime, timedelta, timezone

from models.assignment import Assignment


def days_from_now(days):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def add(client, class_id, **fields):
    response = client.post(f"/classes/{class_id}/assignments", json={"title": "HW", **fields})
    assert response.status_code == 201
    return response.json()


def test_add_minimal_assignment_uses_defaults(client, class_id):
    body = add(client, class_id)
    assert body["category"] == "other"
    assert body["completed"] is False
    assert body["confirmed"] is True
    assert body["due_date"] is None


def test_add_ignores_fields_client_should_not_set(client, class_id):
    body = add(client, class_id, completed=True, confirmed=False)
    assert body["completed"] is False
    assert body["confirmed"] is True


def test_add_rejects_bad_category_and_naive_date(client, class_id):
    url = f"/classes/{class_id}/assignments"
    assert client.post(url, json={"title": "x", "category": "hw"}).status_code == 422
    assert client.post(url, json={"title": "x", "due_date": "2026-12-15T09:00:00"}).status_code == 422


def test_add_to_missing_class_is_404(client):
    assert client.post("/classes/999/assignments", json={"title": "x"}).status_code == 404


def test_list_sorts_by_due_date_with_undated_last(client, class_id):
    add(client, class_id, title="no date")
    add(client, class_id, title="later", due_date=days_from_now(5))
    add(client, class_id, title="sooner", due_date=days_from_now(1))
    titles = [a["title"] for a in client.get(f"/classes/{class_id}/assignments").json()]
    assert titles == ["sooner", "later", "no date"]


def test_list_filters_by_completed(client, class_id):
    done = add(client, class_id, title="done")
    add(client, class_id, title="todo")
    client.patch(f"/assignments/{done['id']}/complete")
    todo = client.get(f"/classes/{class_id}/assignments?completed=false").json()
    assert [a["title"] for a in todo] == ["todo"]


def test_patch_changes_only_sent_fields(client, class_id):
    a = add(client, class_id, title="HW 1", category="homework", due_date=days_from_now(3))
    response = client.patch(f"/assignments/{a['id']}", json={"title": "HW 1 (revised)"})
    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "HW 1 (revised)"
    assert body["category"] == "homework"
    assert body["due_date"] == a["due_date"]


def test_patch_can_clear_due_date_but_not_title(client, class_id):
    a = add(client, class_id, due_date=days_from_now(3))
    assert client.patch(f"/assignments/{a['id']}", json={"due_date": None}).json()["due_date"] is None
    assert client.patch(f"/assignments/{a['id']}", json={"title": None}).status_code == 422


def test_delete_assignment(client, class_id):
    a = add(client, class_id)
    assert client.delete(f"/assignments/{a['id']}").status_code == 204
    assert client.get(f"/assignments/{a['id']}").status_code == 404


def test_complete_is_idempotent_and_incomplete_undoes_it(client, class_id):
    a = add(client, class_id)
    first = client.patch(f"/assignments/{a['id']}/complete").json()
    second = client.patch(f"/assignments/{a['id']}/complete").json()
    assert first["completed"] is True
    assert first["completed_at"] == second["completed_at"]

    undone = client.patch(f"/assignments/{a['id']}/incomplete").json()
    assert undone["completed"] is False
    assert undone["completed_at"] is None


def test_complete_missing_assignment_is_404(client):
    assert client.patch("/assignments/999/complete").status_code == 404


def test_upcoming_window(client, class_id):
    add(client, class_id, title="overdue", due_date=days_from_now(-2))
    add(client, class_id, title="tomorrow", due_date=days_from_now(1))
    add(client, class_id, title="next month", due_date=days_from_now(30))
    add(client, class_id, title="no date")
    done = add(client, class_id, title="finished", due_date=days_from_now(1))
    client.patch(f"/assignments/{done['id']}/complete")

    titles = [a["title"] for a in client.get("/assignments/upcoming?days=7").json()]
    assert titles == ["overdue", "tomorrow"]


def test_upcoming_spans_all_classes(client, class_id):
    other = client.post("/classes", json={"subject": "MATH200", "professor": "Lee"}).json()["id"]
    add(client, class_id, title="cs", due_date=days_from_now(2))
    add(client, other, title="math", due_date=days_from_now(1))
    titles = [a["title"] for a in client.get("/assignments/upcoming").json()]
    assert titles == ["math", "cs"]


def test_upcoming_rejects_bad_days(client):
    assert client.get("/assignments/upcoming?days=0").status_code == 422


def test_deleting_syllabus_unlinks_its_assignments(client, session, class_id):
    syllabus_id = client.post(
        f"/classes/{class_id}/syllabus",
        files={"file": ("s.pdf", b"%PDF fake", "application/pdf")},
    ).json()["id"]

    # No route sets syllabus_id yet (AI extraction will), so link it directly in the DB
    a = add(client, class_id)
    row = session.get(Assignment, a["id"])
    row.syllabus_id = syllabus_id
    session.add(row)
    session.commit()

    client.delete(f"/syllabus/{syllabus_id}")
    body = client.get(f"/assignments/{a['id']}").json()
    assert body["syllabus_id"] is None
