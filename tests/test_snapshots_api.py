def test_create_and_get_snapshot(client):
    snapshot = {
        "root_name": "Test",
        "files": [{"path": "cache/data.bin", "size_bytes": 350}],
    }

    created = client.post("/api/snapshots", json=snapshot)
    assert created.status_code == 201
    snapshot_id = created.json()["id"]

    response = client.get(f"/api/snapshots/{snapshot_id}")
    assert response.status_code == 200
    assert response.json() == {"id": snapshot_id, **snapshot}


def test_get_missing_snapshot(client):
    response = client.get("/api/snapshots/99999")

    assert response.status_code == 404
