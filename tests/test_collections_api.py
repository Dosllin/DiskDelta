def test_create_list_and_move(member):
    created = member.post("/api/collections", json={"name": " Beta "})
    assert created.status_code == 201
    first = created.json()
    second = member.post("/api/collections", json={"name": "Alpha"}).json()
    assert first["name"] == "Beta"
    assert member.post("/api/collections", json={"name": "   "}).status_code == 422
    assert member.get("/api/collections").json()["collections"] == [second, first]

    snapshot = {"root_name": "Downloads", "files": [], "collection_id": first["id"]}
    created = member.post("/api/snapshots", json=snapshot)
    assert created.status_code == 201
    sid = created.json()["id"]
    row, = member.get("/api/snapshots").json()["snapshots"]
    assert (row["collection_id"], row["file_count"], row["total_size_bytes"]) == (first["id"], 0, 0)
    assert member.post(f"/api/collections/change/{sid}/collection", json={"collection_id": second['id']}).status_code == 200
    row, = member.get("/api/snapshots").json()["snapshots"]
    assert (row["id"], row["collection_id"]) == (sid, second["id"])
    assert member.post(f"/api/collections/change/{sid}/collection", json={"collection_id": 99999}).status_code == 404
    assert member.get("/api/snapshots").json()["snapshots"][0]["collection_id"] == second["id"]
    assert member.post(f"/api/collections/change/{sid}/collection", json={"collection_id": None}).json()["collection_id"] is None


def test_collections_belong_to_their_owner(member, sign_in):
    alice_collection = member.post("/api/collections", json={"name": "Study"}).json()["id"]
    payload = {"root_name": "demo", "files": []}
    alice_snapshot = member.post("/api/snapshots", json=payload).json()["id"]

    bob = sign_in("bob")
    assert bob.get("/api/collections").json()["collections"] == []
    for collection_id in (alice_collection, 99999):
        response = bob.post("/api/snapshots", json={**payload, "collection_id": collection_id})
        assert response.status_code == 404
    assert bob.get("/api/snapshots").json()["snapshots"] == []
    bob_snapshot = bob.post("/api/snapshots", json=payload).json()["id"]
    bob_collection = bob.post("/api/collections", json={"name": "Work"}).json()["id"]
    assert bob.post(f"/api/collections/change/{alice_snapshot}/collection", json={"collection_id": bob_collection}).status_code == 404
    assert bob.post(f"/api/collections/change/{bob_snapshot}/collection", json={"collection_id": alice_collection}).status_code == 404
    assert bob.get("/api/snapshots").json()["snapshots"][0]["collection_id"] is None
