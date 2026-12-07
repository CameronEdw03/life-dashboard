def test_create_and_get_class(client):
    response = client.post("/classes", json={"subject": "CS101", "professor": "Smith"})
    assert response.status_code == 201
    created = response.json()
    assert created["subject"] == "CS101"

    response = client.get(f"/classes/{created['id']}")
    assert response.status_code == 200
    assert response.json() == created


def test_create_ignores_client_id(client):
    response = client.post("/classes", json={"id": 99, "subject": "CS101", "professor": "Smith"})
    assert response.json()["id"] != 99


def test_list_classes(client, class_id):
    response = client.get("/classes")
    assert [c["id"] for c in response.json()] == [class_id]


def test_get_missing_class_is_404(client):
    assert client.get("/classes/999").status_code == 404


def test_patch_changes_only_sent_fields(client, class_id):
    response = client.patch(f"/classes/{class_id}", json={"professor": "Jones"})
    assert response.status_code == 200
    assert response.json() == {"id": class_id, "subject": "CS101", "professor": "Jones"}


def test_patch_rejects_null(client, class_id):
    assert client.patch(f"/classes/{class_id}", json={"subject": None}).status_code == 422


def test_delete_class_removes_its_assignments_and_files(client, class_id, tmp_path):
    assignment = client.post(f"/classes/{class_id}/assignments", json={"title": "HW 1"}).json()
    client.post(
        f"/classes/{class_id}/syllabus",
        files={"file": ("syllabus.pdf", b"%PDF-1.4 fake", "application/pdf")},
    )
    assert len(list(tmp_path.iterdir())) == 1

    assert client.delete(f"/classes/{class_id}").status_code == 204
    assert client.get(f"/classes/{class_id}").status_code == 404
    assert client.get(f"/assignments/{assignment['id']}").status_code == 404
    assert list(tmp_path.iterdir()) == []
