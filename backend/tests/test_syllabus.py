PDF = ("syllabus.pdf", b"%PDF-1.4 fake pdf bytes", "application/pdf")


def upload(client, class_id, file=PDF):
    return client.post(f"/classes/{class_id}/syllabus", files={"file": file})


def test_upload_saves_file_and_hides_stored_name(client, class_id, tmp_path):
    response = upload(client, class_id)
    assert response.status_code == 201
    body = response.json()
    assert body["original_filename"] == "syllabus.pdf"
    assert "stored_filename" not in body
    assert len(list(tmp_path.iterdir())) == 1


def test_upload_rejects_wrong_type(client, class_id):
    response = upload(client, class_id, ("notes.txt", b"hello", "text/plain"))
    assert response.status_code == 415


def test_upload_rejects_empty_file(client, class_id):
    assert upload(client, class_id, ("empty.pdf", b"", "application/pdf")).status_code == 400


def test_upload_to_missing_class_is_404(client):
    assert upload(client, 999).status_code == 404


def test_list_syllabi(client, class_id):
    upload(client, class_id)
    response = client.get(f"/classes/{class_id}/syllabus")
    assert response.status_code == 200
    assert len(response.json()) == 1


def test_download_returns_original_file(client, class_id):
    syllabus_id = upload(client, class_id).json()["id"]
    response = client.get(f"/syllabus/{syllabus_id}/download")
    assert response.status_code == 200
    assert response.content == PDF[1]
    assert "syllabus.pdf" in response.headers["content-disposition"]


def test_download_with_missing_file_is_404(client, class_id, tmp_path):
    syllabus_id = upload(client, class_id).json()["id"]
    for f in tmp_path.iterdir():
        f.unlink()
    assert client.get(f"/syllabus/{syllabus_id}/download").status_code == 404


def test_delete_syllabus_removes_file(client, class_id, tmp_path):
    syllabus_id = upload(client, class_id).json()["id"]
    assert client.delete(f"/syllabus/{syllabus_id}").status_code == 204
    assert list(tmp_path.iterdir()) == []
    assert client.get(f"/classes/{class_id}/syllabus").json() == []
