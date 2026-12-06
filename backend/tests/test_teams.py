def signup(client, name, email):
    response = client.post("/api/auth/signup", json={"name": name, "email": email, "password": "correct-horse"})
    assert response.status_code == 201
    return {"Authorization": f"Bearer {response.json()['token']}"}


def test_teamspace_pages_are_shared_with_members(client, auth_headers):
    grace = signup(client, "Grace", "grace@example.com")
    team = client.post("/api/teams", headers=auth_headers, json={"name": "Design", "icon": "🎨"}).json()
    assert team["role"] == "owner" and [m["email"] for m in team["members"]] == ["ada@example.com"]

    wiki = client.post("/api/pages", headers=auth_headers, json={"title": "Wiki", "team_id": team["id"]}).json()
    child = client.post("/api/pages", headers=auth_headers, json={"title": "Child", "parent_id": wiki["id"]}).json()
    assert child["team_id"] == team["id"]

    # Not a member yet: nothing to see, and no way to post into the teamspace.
    assert client.get(f"/api/pages/{wiki['id']}", headers=grace).status_code == 404
    assert client.post("/api/pages", headers=grace, json={"team_id": team["id"]}).status_code == 404

    assert client.post(f"/api/teams/{team['id']}/members", headers=auth_headers, json={"email": "nobody@example.com"}).status_code == 404
    added = client.post(f"/api/teams/{team['id']}/members", headers=auth_headers, json={"email": "GRACE@example.com"})
    assert added.status_code == 201 and len(added.json()["members"]) == 2

    assert {p["id"] for p in client.get("/api/pages", headers=grace).json()} == {wiki["id"], child["id"]}
    edited = client.patch(f"/api/pages/{wiki['id']}", headers=grace, json={"title": "Team wiki", "is_favorite": True}).json()
    assert edited["edited_by_id"] != wiki["user_id"] and edited["is_favorite"] is True
    # Favourites are per person.
    assert client.get(f"/api/pages/{wiki['id']}", headers=auth_headers).json()["is_favorite"] is False

    # Members cannot manage the team; owners cannot leave it ownerless.
    assert client.patch(f"/api/teams/{team['id']}", headers=grace, json={"name": "X"}).status_code == 403
    ada_id = wiki["user_id"]
    assert client.delete(f"/api/teams/{team['id']}/members/{ada_id}", headers=auth_headers).status_code == 400


def test_moving_pages_between_private_and_a_teamspace(client, auth_headers):
    grace = signup(client, "Grace", "grace@example.com")
    team = client.post("/api/teams", headers=auth_headers, json={"name": "Ops"}).json()
    client.post(f"/api/teams/{team['id']}/members", headers=auth_headers, json={"email": "grace@example.com"})

    mine = client.post("/api/pages", headers=auth_headers, json={"title": "Plan"}).json()
    sub = client.post("/api/pages", headers=auth_headers, json={"title": "Sub", "parent_id": mine["id"]}).json()
    moved = client.patch(f"/api/pages/{mine['id']}", headers=auth_headers, json={"parent_id": None, "team_id": team["id"]})
    assert moved.status_code == 200 and moved.json()["team_id"] == team["id"]
    assert client.get(f"/api/pages/{sub['id']}", headers=grace).json()["team_id"] == team["id"]

    # Grace takes it into her own Private: it becomes hers, and Ada loses it.
    client.patch(f"/api/pages/{mine['id']}", headers=grace, json={"parent_id": None, "team_id": None})
    assert client.get(f"/api/pages/{sub['id']}", headers=auth_headers).status_code == 404
    assert client.get(f"/api/pages/{sub['id']}", headers=grace).json()["team_id"] is None

    # Leaving the teamspace hides its pages; deleting it removes them.
    wiki = client.post("/api/pages", headers=auth_headers, json={"title": "Wiki", "team_id": team["id"]}).json()
    grace_id = client.get("/api/auth/me", headers=grace).json()["id"]
    assert client.delete(f"/api/teams/{team['id']}/members/{grace_id}", headers=grace).status_code == 204
    assert client.get(f"/api/pages/{wiki['id']}", headers=grace).status_code == 404
    assert client.delete(f"/api/teams/{team['id']}", headers=auth_headers).status_code == 204
    assert client.get(f"/api/pages/{wiki['id']}", headers=auth_headers).status_code == 404


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def test_image_upload(client, auth_headers):
    response = client.post("/api/uploads", headers=auth_headers, files={"file": ("cat.png", PNG, "image/png")})
    assert response.status_code == 201
    url = response.json()["url"]
    assert url.startswith("/api/uploads/") and url.endswith(".png")
    image = client.get(url)
    assert image.status_code == 200 and image.content == PNG and image.headers["content-type"] == "image/png"

    fake = client.post("/api/uploads", headers=auth_headers, files={"file": ("x.png", b"<svg onload=alert(1)>", "image/png")})
    assert fake.status_code == 415
    assert client.post("/api/uploads", files={"file": ("cat.png", PNG, "image/png")}).status_code == 401
    assert client.get("/api/uploads/../../etc/passwd").status_code == 404

    page = client.post("/api/pages", headers=auth_headers, json={"title": "Pics", "cover": url}).json()
    assert page["cover"] == url

