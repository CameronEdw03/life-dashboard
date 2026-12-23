from datetime import datetime, timedelta, timezone

from sqlmodel import select

from models.project import ProjectNote, ProjectTask


def iso(days=0):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def add_project(client, class_id, **fields):
    response = client.post(f"/classes/{class_id}/projects", json={"name": "Final project", **fields})
    assert response.status_code == 201, response.text
    return response.json()


def add_task(client, project_id, title, **fields):
    response = client.post(f"/projects/{project_id}/tasks", json={"title": title, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def board(client, project_id):
    # {status: [titles in order]}
    columns = {"todo": [], "in_progress": [], "done": []}
    for t in client.get(f"/projects/{project_id}/tasks").json():
        columns[t["status"]].append(t["title"])
    return columns


# ---------- projects ----------

def test_create_and_list_projects(client, class_id):
    created = add_project(client, class_id, name="  Group app  ", description="  Build a todo app  ", due_date=iso(10))
    assert created["name"] == "Group app"
    assert created["description"] == "Build a todo app"
    assert created["class_id"] == class_id
    assert (created["todo_count"], created["in_progress_count"], created["done_count"]) == (0, 0, 0)

    add_project(client, class_id, name="Undated")
    add_project(client, class_id, name="Sooner", due_date=iso(3))

    names = [p["name"] for p in client.get(f"/classes/{class_id}/projects").json()]
    assert names == ["Sooner", "Group app", "Undated"]  # soonest first, undated last
    assert [p["name"] for p in client.get("/projects").json()] == ["Group app", "Undated", "Sooner"]


def test_blank_or_missing_name_is_rejected(client, class_id):
    for body in [{}, {"name": ""}, {"name": "   "}, {"name": "x" * 201}]:
        assert client.post(f"/classes/{class_id}/projects", json=body).status_code == 422


def test_blank_description_is_stored_as_null(client, class_id):
    assert add_project(client, class_id, description="   ")["description"] is None


def test_update_project(client, class_id):
    project = add_project(client, class_id, description="old", due_date=iso(5))

    response = client.patch(f"/projects/{project['id']}", json={"name": "Renamed"})
    assert response.status_code == 200
    assert response.json()["name"] == "Renamed"
    assert response.json()["description"] == "old"  # untouched fields stay

    cleared = client.patch(f"/projects/{project['id']}", json={"description": None, "due_date": None}).json()
    assert cleared["description"] is None and cleared["due_date"] is None

    assert client.patch(f"/projects/{project['id']}", json={"name": None}).status_code == 422


def test_project_counts_tasks_per_column(client, class_id):
    project = add_project(client, class_id)
    add_task(client, project["id"], "a")
    add_task(client, project["id"], "b")
    add_task(client, project["id"], "c", status="in_progress")
    add_task(client, project["id"], "d", status="done")

    fetched = client.get(f"/projects/{project['id']}").json()
    assert (fetched["todo_count"], fetched["in_progress_count"], fetched["done_count"]) == (2, 1, 1)


def test_projects_are_private(client, other_client, class_id):
    project = add_project(client, class_id)
    task = add_task(client, project["id"], "mine")
    note = client.post(f"/projects/{project['id']}/notes", json={"title": "secret"}).json()

    assert other_client.get("/projects").json() == []
    assert other_client.get(f"/classes/{class_id}/projects").status_code == 404
    assert other_client.post(f"/classes/{class_id}/projects", json={"name": "x"}).status_code == 404
    assert other_client.get(f"/projects/{project['id']}").status_code == 404
    assert other_client.patch(f"/projects/{project['id']}", json={"name": "x"}).status_code == 404
    assert other_client.delete(f"/projects/{project['id']}").status_code == 404
    assert other_client.post(f"/projects/{project['id']}/move", json={"status": "done", "index": 0}).status_code == 404
    assert other_client.get(f"/projects/{project['id']}/tasks").status_code == 404
    assert other_client.post(f"/projects/{project['id']}/tasks", json={"title": "x"}).status_code == 404
    assert other_client.patch(f"/tasks/{task['id']}", json={"title": "x"}).status_code == 404
    assert other_client.post(f"/tasks/{task['id']}/move", json={"status": "done", "index": 0}).status_code == 404
    assert other_client.delete(f"/tasks/{task['id']}").status_code == 404
    assert other_client.get(f"/projects/{project['id']}/notes").status_code == 404
    assert other_client.patch(f"/project-notes/{note['id']}", json={"body": "x"}).status_code == 404
    assert other_client.delete(f"/project-notes/{note['id']}").status_code == 404
    assert other_client.get("/tasks/due").json() == []


def project_board(client):
    columns = {"todo": [], "in_progress": [], "done": []}
    for p in client.get("/projects").json():
        columns[p["status"]].append(p["name"])
    return columns


def test_new_projects_go_to_the_bottom_of_their_column(client, class_id):
    other_class = client.post("/classes", json={"subject": "MATH", "professor": "Lee"}).json()["id"]
    a = add_project(client, class_id, name="A")
    add_project(client, other_class, name="B")
    c = add_project(client, class_id, name="C", status="in_progress")
    assert (a["status"], a["position"]) == ("todo", 0)
    assert (c["status"], c["position"]) == ("in_progress", 0)
    assert project_board(client) == {"todo": ["A", "B"], "in_progress": ["C"], "done": []}


def test_move_project_between_columns_and_within_one(client, class_id):
    a, b, c = (add_project(client, class_id, name=n) for n in "ABC")

    response = client.post(f"/projects/{b['id']}/move", json={"status": "done", "index": 0})
    assert response.status_code == 200
    assert {p["name"]: (p["status"], p["position"]) for p in response.json()} == {
        "A": ("todo", 0), "C": ("todo", 1), "B": ("done", 0),
    }

    client.post(f"/projects/{c['id']}/move", json={"status": "todo", "index": 0})
    client.post(f"/projects/{a['id']}/move", json={"status": "done", "index": 99})
    assert project_board(client) == {"todo": ["C"], "in_progress": [], "done": ["B", "A"]}


def test_move_project_rejects_bad_input(client, class_id):
    project = add_project(client, class_id)
    for body in [{"status": "nope", "index": 0}, {"status": "done", "index": -1}, {"status": "done"}]:
        assert client.post(f"/projects/{project['id']}/move", json=body).status_code == 422


def test_deleting_project_closes_the_gap(client, class_id):
    a, b, c = (add_project(client, class_id, name=n) for n in "ABC")
    client.delete(f"/projects/{b['id']}")
    assert [(p["name"], p["position"]) for p in client.get("/projects").json()] == [("A", 0), ("C", 1)]


def test_project_boards_are_per_user(client, other_client, class_id):
    add_project(client, class_id, name="Mine")
    theirs_class = other_client.post("/classes", json={"subject": "ART", "professor": "Kim"}).json()["id"]
    theirs = add_project(other_client, theirs_class, name="Theirs")
    assert theirs["position"] == 0
    assert project_board(other_client)["todo"] == ["Theirs"]


def test_projects_require_login(anon_client):
    assert anon_client.get("/projects").status_code == 401


def test_deleting_project_deletes_tasks_and_notes(client, class_id, session):
    project = add_project(client, class_id)
    add_task(client, project["id"], "a")
    client.post(f"/projects/{project['id']}/notes", json={"title": "n"})

    assert client.delete(f"/projects/{project['id']}").status_code == 204
    assert client.get(f"/projects/{project['id']}").status_code == 404
    assert session.exec(select(ProjectTask)).all() == []
    assert session.exec(select(ProjectNote)).all() == []


def test_deleting_class_deletes_its_projects(client, class_id, session):
    project = add_project(client, class_id)
    add_task(client, project["id"], "a")

    assert client.delete(f"/classes/{class_id}").status_code == 204
    assert client.get("/projects").json() == []
    assert session.exec(select(ProjectTask)).all() == []


# ---------- tasks ----------

def test_new_tasks_go_to_the_bottom_of_their_column(client, class_id):
    project = add_project(client, class_id)
    add_task(client, project["id"], "first")
    add_task(client, project["id"], "second")
    add_task(client, project["id"], "started", status="in_progress")

    assert board(client, project["id"]) == {"todo": ["first", "second"], "in_progress": ["started"], "done": []}


def test_task_created_in_done_is_marked_completed(client, class_id):
    project = add_project(client, class_id)
    assert add_task(client, project["id"], "a", status="done")["completed_at"] is not None
    assert add_task(client, project["id"], "b")["completed_at"] is None


def test_blank_task_title_is_rejected(client, class_id):
    project = add_project(client, class_id)
    for title in ["", "   "]:
        assert client.post(f"/projects/{project['id']}/tasks", json={"title": title}).status_code == 422


def test_update_task(client, class_id):
    project = add_project(client, class_id)
    task = add_task(client, project["id"], "Draft", details="outline")

    updated = client.patch(f"/tasks/{task['id']}", json={"title": "Final draft", "due_date": iso(2)}).json()
    assert updated["title"] == "Final draft"
    assert updated["details"] == "outline"
    assert updated["due_date"] is not None

    assert client.patch(f"/tasks/{task['id']}", json={"details": None}).json()["details"] is None
    assert client.patch(f"/tasks/{task['id']}", json={"title": None}).status_code == 422


def test_move_between_columns(client, class_id):
    project = add_project(client, class_id)
    a = add_task(client, project["id"], "a")
    add_task(client, project["id"], "b")
    add_task(client, project["id"], "c")
    add_task(client, project["id"], "x", status="in_progress")

    response = client.post(f"/tasks/{a['id']}/move", json={"status": "in_progress", "index": 0})
    assert response.status_code == 200
    # the response is the whole board, already renumbered
    moved = {t["title"]: t for t in response.json()}
    assert moved["a"]["status"] == "in_progress" and moved["a"]["position"] == 0
    assert moved["x"]["position"] == 1
    assert (moved["b"]["position"], moved["c"]["position"]) == (0, 1)  # gap in To do closed

    assert board(client, project["id"]) == {"todo": ["b", "c"], "in_progress": ["a", "x"], "done": []}


def test_reorder_within_a_column(client, class_id):
    project = add_project(client, class_id)
    a = add_task(client, project["id"], "a")
    add_task(client, project["id"], "b")
    c = add_task(client, project["id"], "c")

    client.post(f"/tasks/{a['id']}/move", json={"status": "todo", "index": 2})
    assert board(client, project["id"])["todo"] == ["b", "c", "a"]

    client.post(f"/tasks/{c['id']}/move", json={"status": "todo", "index": 0})
    assert board(client, project["id"])["todo"] == ["c", "b", "a"]


def test_move_past_the_end_goes_last(client, class_id):
    project = add_project(client, class_id)
    a = add_task(client, project["id"], "a")
    add_task(client, project["id"], "d", status="done")

    client.post(f"/tasks/{a['id']}/move", json={"status": "done", "index": 99})
    assert board(client, project["id"])["done"] == ["d", "a"]


def test_move_rejects_bad_input(client, class_id):
    project = add_project(client, class_id)
    a = add_task(client, project["id"], "a")
    assert client.post(f"/tasks/{a['id']}/move", json={"status": "blocked", "index": 0}).status_code == 422
    assert client.post(f"/tasks/{a['id']}/move", json={"status": "done", "index": -1}).status_code == 422


def test_moving_to_done_and_back_sets_and_clears_completed_at(client, class_id):
    project = add_project(client, class_id)
    a = add_task(client, project["id"], "a")

    done = client.post(f"/tasks/{a['id']}/move", json={"status": "done", "index": 0}).json()
    assert done[0]["completed_at"] is not None
    reopened = client.post(f"/tasks/{a['id']}/move", json={"status": "todo", "index": 0}).json()
    assert reopened[0]["completed_at"] is None


def test_delete_task_closes_the_gap(client, class_id):
    project = add_project(client, class_id)
    add_task(client, project["id"], "a")
    b = add_task(client, project["id"], "b")
    add_task(client, project["id"], "c")

    assert client.delete(f"/tasks/{b['id']}").status_code == 204
    tasks = client.get(f"/projects/{project['id']}/tasks").json()
    assert [(t["title"], t["position"]) for t in tasks] == [("a", 0), ("c", 1)]
    assert client.delete(f"/tasks/{b['id']}").status_code == 404


def test_due_tasks(client, class_id):
    project = add_project(client, class_id, name="Robot")
    add_task(client, project["id"], "overdue", due_date=iso(-1))
    add_task(client, project["id"], "soon", due_date=iso(2))
    add_task(client, project["id"], "later", due_date=iso(30))
    add_task(client, project["id"], "no date")
    add_task(client, project["id"], "finished", status="done", due_date=iso(1))

    due = client.get("/tasks/due").json()
    assert [t["title"] for t in due] == ["overdue", "soon"]
    assert due[0]["project_name"] == "Robot" and due[0]["class_id"] == class_id

    assert [t["title"] for t in client.get("/tasks/due?days=60").json()] == ["overdue", "soon", "later"]
    assert client.get("/tasks/due?days=0").status_code == 422


# ---------- project notes ----------

def test_project_notes(client, class_id):
    project = add_project(client, class_id)

    blank = client.post(f"/projects/{project['id']}/notes", json={})
    assert blank.status_code == 201
    assert (blank.json()["title"], blank.json()["body"]) == ("", "")

    second = client.post(f"/projects/{project['id']}/notes", json={"title": "  Meeting 1  ", "body": "Agenda"}).json()
    assert second["title"] == "Meeting 1"

    # editing a note moves it to the top
    edited = client.patch(f"/project-notes/{blank.json()['id']}", json={"body": "  keep my spacing\n"}).json()
    assert edited["body"] == "  keep my spacing\n"
    assert edited["updated_at"] >= second["updated_at"]
    notes = client.get(f"/projects/{project['id']}/notes").json()
    assert [n["id"] for n in notes] == [blank.json()["id"], second["id"]]

    assert client.patch(f"/project-notes/{second['id']}", json={"title": None}).status_code == 422
    assert client.delete(f"/project-notes/{second['id']}").status_code == 204
    assert len(client.get(f"/projects/{project['id']}/notes").json()) == 1


def test_project_note_too_long_is_rejected(client, class_id):
    project = add_project(client, class_id)
    response = client.post(f"/projects/{project['id']}/notes", json={"body": "x" * 50_001})
    assert response.status_code == 422
