def test_signup_login_and_profile(client, auth_headers):
    me = client.get("/api/auth/me", headers=auth_headers)
    assert me.status_code == 200
    assert me.json()["email"] == "ada@example.com"
    login = client.post("/api/auth/login", json={"email": "ada@example.com", "password": "correct-horse"})
    assert login.status_code == 200
    assert client.post("/api/auth/login", json={"email": "ada@example.com", "password": "wrong-pass"}).status_code == 401


def test_page_crud_search_and_privacy(client, auth_headers):
    created = client.post("/api/pages", headers=auth_headers, json={
        "title": "Ideas", "content": [{"id": "a", "type": "p", "text": "Grow <b>tomatoes</b>"}],
    })
    assert created.status_code == 201
    page = created.json()
    child = client.post("/api/pages", headers=auth_headers, json={"parent_id": page["id"], "title": "Child"}).json()
    assert child["parent_id"] == page["id"]

    hits = client.get("/api/pages/search?q=tomatoes", headers=auth_headers).json()
    assert [hit["id"] for hit in hits] == [page["id"]]
    assert client.get("/api/pages/search?q=tomatoes&title_only=true", headers=auth_headers).json() == []

    updated = client.patch(f"/api/pages/{page['id']}", headers=auth_headers, json={"is_favorite": True, "icon": "💡"})
    assert updated.json()["is_favorite"] is True
    assert client.patch(f"/api/pages/{page['id']}", headers=auth_headers, json={"parent_id": child["id"]}).status_code == 400

    other = client.post("/api/auth/signup", json={"name": "Grace", "email": "grace@example.com", "password": "another-pass"}).json()
    other_headers = {"Authorization": f"Bearer {other['token']}"}
    assert client.get(f"/api/pages/{page['id']}", headers=other_headers).status_code == 404
    assert client.get("/api/pages", headers=other_headers).json() == []


def test_database_rows_duplicate_trash_and_restore(client, auth_headers):
    database = {"properties": [{"id": "title", "name": "Name", "type": "title"}], "views": [{"id": "v", "name": "Table", "type": "table"}]}
    host = client.post("/api/pages", headers=auth_headers, json={"title": "Host"}).json()
    db = client.post("/api/pages", headers=auth_headers, json={"parent_id": host["id"], "kind": "database", "title": "Tasks", "database": database}).json()
    client.patch(f"/api/pages/{host['id']}", headers=auth_headers, json={"content": [{"id": "b", "type": "database", "pageId": db["id"]}]})
    client.post("/api/pages", headers=auth_headers, json={"parent_id": db["id"], "title": "Row", "props": {"status": "done"}})

    copies = client.post(f"/api/pages/{host['id']}/duplicate", headers=auth_headers).json()
    assert [c["title"] for c in copies] == ["Host (copy)", "Tasks", "Row"]
    host_copy = client.get(f"/api/pages/{copies[0]['id']}", headers=auth_headers).json()
    assert host_copy["content"][0]["pageId"] == copies[1]["id"]

    trashed = client.post(f"/api/pages/{host['id']}/trash", headers=auth_headers).json()
    assert len(trashed) == 3
    assert client.get("/api/pages/search?q=Row", headers=auth_headers).json()[0]["id"] != trashed[2]["id"]
    restored = client.post(f"/api/pages/{host['id']}/restore", headers=auth_headers).json()
    assert len(restored) == 3

    assert client.delete(f"/api/pages/{host['id']}", headers=auth_headers).status_code == 400
    client.post(f"/api/pages/{host['id']}/trash", headers=auth_headers)
    assert client.delete("/api/pages/trash", headers=auth_headers).status_code == 204
    assert len(client.get("/api/pages", headers=auth_headers).json()) == 3


def test_markdown_export(client, auth_headers):
    page = client.post("/api/pages", headers=auth_headers, json={"title": "Plan", "content": [
        {"id": "1", "type": "h2", "text": "Goals"}, {"id": "2", "type": "todo", "text": "Ship", "checked": True},
    ]}).json()
    response = client.get(f"/api/pages/{page['id']}/markdown", headers=auth_headers)
    assert response.text == "# Plan\n\n## Goals\n- [x] Ship\n"
