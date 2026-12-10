from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Snapshots, SnapshotFile, User


def test_save_snapshot_file(test_engine):
    with Session(test_engine) as db:
        owner = User(username="alice", password_hash="test-hash")
        db.add(owner)
        db.flush()
        snapshot = Snapshots(root_name="Test", user_id=owner.id)
        db.add(snapshot)
        db.flush()

        snapshot_id = snapshot.id
        file = SnapshotFile(
            snapshot_id = snapshot_id,
            path="cache/data.bin",
            size_bytes = 350,
        )
        db.add(file)
        db.commit()

    with Session(test_engine) as db:
        saved_snapshot = db.get(Snapshots, snapshot_id)

        query = select(SnapshotFile).where(SnapshotFile.snapshot_id == snapshot_id)
        saved_file = db.scalars(query).one()

    assert saved_snapshot is not None
    assert saved_snapshot.root_name == "Test"
    assert saved_file.path == "cache/data.bin"
    assert saved_file.size_bytes == 350
