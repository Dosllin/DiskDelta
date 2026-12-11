import pytest


def test_registration_login_and_logout(client):
    credentials = {"username": " alice ", "password": "test-password"}
    created = client.post("/api/auth/register", json=credentials)
    assert created.status_code == 201
    user = created.json()
    assert set(user) == {"id", "username"}
    assert user["username"] == "alice"
    assert client.post("/api/auth/register", json=credentials).status_code == 409
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/login", json={**credentials, "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json=credentials).json() == user
    assert client.get("/api/auth/me").json() == user
    assert client.post("/api/auth/logout", follow_redirects=False).status_code == 303
    assert client.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize(("method", "url", "payload"), [
    ("GET", "/favorites", None),
    ("GET", "/api/snapshots", None),
    ("POST", "/api/snapshots", {"root_name": "demo", "files": []}),
    ("GET", "/api/collections", None),
    ("POST", "/api/collections", {"name": "Demo"}),
    ("POST", "/api/collections/change/1/collection", {"collection_id": None}),
    ("POST", "/api/snapshots/delete?snapshots_id=1", None),
])
def test_guest_needs_login(client, method, url, payload):
    assert client.request(method, url, json=payload).status_code == 401
