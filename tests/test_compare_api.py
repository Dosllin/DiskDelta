import pytest


def test_compare_without_account(client):
    before = {"root_name": "demo", "files": [{"path": "docs/a", "size_bytes": 4}]}
    after = {"root_name": "demo", "files": [{"path": "docs/a", "size_bytes": 9}]}
    response = client.post("/api/compare", json={"before": before, "after": after})
    assert response.status_code == 200
    changes = response.json()
    assert changes["files"] == [{"path": "docs/a", "before": 4, "after": 9, "delta": 5, "status": "changed"}]
    assert {row["path"]: row["delta"] for row in changes["folders"]} == {".": 5, "docs": 5}


@pytest.mark.parametrize("path", ["", "  ", "../x", "/x", "C:/x", "a\\b", "a//b", "./x"])
def test_compare_requires_relative_file_paths(client, path):
    before = {"root_name": "demo", "files": []}
    after = {**before, "files": [{"path": path, "size_bytes": 0}]}
    assert client.post("/api/compare", json={"before": before, "after": after}).status_code == 422


def test_compare_favorites_orders_snapshots_and_checks_owner(member, sign_in):
    payload = {"root_name": "demo", "files": []}
    older = member.post("/api/snapshots", json=payload).json()["id"]
    newer = member.post("/api/snapshots", json=payload).json()["id"]
    url = "/favorites/compare"
    pair = {"before_id": newer, "after_id": older}
    response = member.get(url, params=pair)
    assert response.status_code == 200
    assert response.context["before"]["id"] == older
    assert response.context["after"]["id"] == newer
    assert member.get(url, params={**pair, "before_id": older}).status_code == 400
    assert sign_in("bob").get(url, params=pair).status_code == 404
