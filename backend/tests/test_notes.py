from urllib.parse import urlencode


def add_assignment(client, class_id, **fields):
    response = client.post(f"/classes/{class_id}/assignments", json={"title": "HW", **fields})
    assert response.status_code == 201
    return response.json()


# ---------- notes ----------

def test_add_and_list_notes_newest_first(client, class_id):
    assignment = add_assignment(client, class_id)
    first = client.post(f"/assignments/{assignment['id']}/notes", json={"body": "  read chapter 3  "})
    assert first.status_code == 201
    assert first.json()["body"] == "read chapter 3"
    assert first.json()["updated_at"] is None
    client.post(f"/assignments/{assignment['id']}/notes", json={"body": "ask about Q4"})

    notes = client.get(f"/assignments/{assignment['id']}/notes").json()
    assert [n["body"] for n in notes] == ["ask about Q4", "read chapter 3"]


def test_blank_note_is_rejected(client, class_id):
    assignment = add_assignment(client, class_id)
    for body in ["", "   "]:
        response = client.post(f"/assignments/{assignment['id']}/notes", json={"body": body})
        assert response.status_code == 422


def test_note_too_long_is_rejected(client, class_id):
    assignment = add_assignment(client, class_id)
    response = client.post(f"/assignments/{assignment['id']}/notes", json={"body": "x" * 5001})
    assert response.status_code == 422


def test_edit_note_sets_updated_at(client, class_id):
    assignment = add_assignment(client, class_id)
    note = client.post(f"/assignments/{assignment['id']}/notes", json={"body": "draft"}).json()

    response = client.patch(f"/notes/{note['id']}", json={"body": "final"})
    assert response.status_code == 200
    assert response.json()["body"] == "final"
    assert response.json()["updated_at"] is not None


def test_delete_note(client, class_id):
    assignment = add_assignment(client, class_id)
    note = client.post(f"/assignments/{assignment['id']}/notes", json={"body": "temp"}).json()

    assert client.delete(f"/notes/{note['id']}").status_code == 204
    assert client.get(f"/assignments/{assignment['id']}/notes").json() == []
    assert client.delete(f"/notes/{note['id']}").status_code == 404


def test_deleting_assignment_deletes_its_notes(client, class_id, session):
    from sqlmodel import select

    from models.note import Note

    assignment = add_assignment(client, class_id)
    client.post(f"/assignments/{assignment['id']}/notes", json={"body": "gone soon"})
    client.delete(f"/assignments/{assignment['id']}")
    assert session.exec(select(Note)).all() == []


def test_notes_on_missing_assignment_404(client):
    assert client.get("/assignments/999/notes").status_code == 404
    assert client.post("/assignments/999/notes", json={"body": "x"}).status_code == 404


def test_other_user_cannot_touch_notes(client, other_client, class_id):
    assignment = add_assignment(client, class_id)
    note = client.post(f"/assignments/{assignment['id']}/notes", json={"body": "private"}).json()

    assert other_client.get(f"/assignments/{assignment['id']}/notes").status_code == 404
    assert other_client.post(f"/assignments/{assignment['id']}/notes", json={"body": "x"}).status_code == 404
    assert other_client.patch(f"/notes/{note['id']}", json={"body": "hacked"}).status_code == 404
    assert other_client.delete(f"/notes/{note['id']}").status_code == 404
    assert client.get(f"/assignments/{assignment['id']}/notes").json()[0]["body"] == "private"


def test_notes_require_login(anon_client):
    assert anon_client.get("/assignments/1/notes").status_code == 401
    assert anon_client.delete("/notes/1").status_code == 401


# ---------- all assignments (calendar) ----------

def test_list_all_assignments_across_classes(client, class_id):
    other_class = client.post("/classes", json={"subject": "MATH", "professor": "Lee"}).json()["id"]
    add_assignment(client, class_id, title="A", due_date="2027-01-10T12:00:00Z")
    add_assignment(client, other_class, title="B", due_date="2027-01-05T12:00:00Z")
    add_assignment(client, class_id, title="No date")

    titles = [a["title"] for a in client.get("/assignments").json()]
    assert titles == ["B", "A", "No date"]


def test_list_all_assignments_date_range(client, class_id):
    add_assignment(client, class_id, title="Dec", due_date="2026-12-31T23:00:00Z")
    add_assignment(client, class_id, title="Jan start", due_date="2027-01-01T00:00:00Z")
    add_assignment(client, class_id, title="Jan end", due_date="2027-01-31T23:59:00Z")
    add_assignment(client, class_id, title="Feb", due_date="2027-02-01T00:00:00Z")
    add_assignment(client, class_id, title="No date")

    query = urlencode({"start": "2027-01-01T00:00:00Z", "end": "2027-02-01T00:00:00Z"})
    titles = [a["title"] for a in client.get(f"/assignments?{query}").json()]
    assert titles == ["Jan start", "Jan end"]


def test_list_all_assignments_rejects_naive_dates(client):
    assert client.get("/assignments?start=2027-01-01T00:00:00").status_code == 422


def test_list_all_assignments_only_shows_own(client, other_client, class_id):
    add_assignment(client, class_id, title="Mine")
    assert other_client.get("/assignments").json() == []
    assert [a["title"] for a in client.get("/assignments").json()] == ["Mine"]


def test_list_all_assignments_requires_login(anon_client):
    assert anon_client.get("/assignments").status_code == 401
