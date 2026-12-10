from datetime import datetime

import pytest
from sqlalchemy.orm import Session

from app.db.models import Snapshots


def test_create_and_get_snapshot(member):
    snapshot = {
        "root_name": "Test",
        "files": [{"path": "cache/data.bin", "size_bytes": 350}],
    }

    created = member.post("/api/snapshots", json=snapshot)
    assert created.status_code == 201
    snapshot_id = created.json()["id"]

    response = member.get(f"/api/snapshots/{snapshot_id}")
    assert response.status_code == 200
    loaded = response.json()
    datetime.fromisoformat(loaded.pop("created_at"))
    assert loaded == {"id": snapshot_id, **snapshot}
    row, = member.get("/api/snapshots").json()["snapshots"]
    assert (row["id"], row["collection_id"], row["total_size_bytes"], row["file_count"]) == (snapshot_id, None, 350, 1)


def test_get_missing_snapshot(member):
    response = member.get("/api/snapshots/99999")

    assert response.status_code == 404


@pytest.mark.parametrize("files", [
    [{"path": "a", "size_bytes": -1}],
    [{"path": "a", "size_bytes": "10"}],
    [{"path": "a", "size_bytes": 1}] * 2,
])
def test_invalid_snapshot_is_not_saved(member, files):
    assert member.post("/api/snapshots", json={"root_name": "demo", "files": files}).status_code == 422
    assert member.get("/api/snapshots").json()["snapshots"] == []


def test_soft_delete_snapshot(member, test_engine):
    sid = member.post("/api/snapshots", json={"root_name": "demo", "files": []}).json()["id"]
    response = member.post("/api/snapshots/delete", params={"snapshots_id": sid})
    assert response.is_success
    assert member.get(f"/api/snapshots/{sid}").status_code == 404
    assert member.get("/api/snapshots").json()["snapshots"] == []
    with Session(test_engine) as db:
        assert db.get(Snapshots, sid).is_deleted
    assert member.post("/api/snapshots/delete", params={"snapshots_id": sid}).status_code == 404


def test_missing_snapshot_delete(member):
    assert member.post("/api/snapshots/delete", params={"snapshots_id": 99999}).status_code == 404


def test_other_account_cannot_read_or_delete_snapshot(member, sign_in, test_engine):
    sid = member.post("/api/snapshots", json={"root_name": "demo", "files": []}).json()["id"]
    other = sign_in("bob")
    assert other.get("/api/snapshots").json()["snapshots"] == []
    assert other.get(f"/api/snapshots/{sid}").status_code == 404
    assert other.post("/api/snapshots/delete", params={"snapshots_id": sid}).status_code == 404
    with Session(test_engine) as db:
        assert not db.get(Snapshots, sid).is_deleted
