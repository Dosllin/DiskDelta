from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Snapshots, SnapshotFile


def test_save_snapshot_file(test_engine):
    with Session(test_engine) as session:
        snapshot = Snapshots(root_name = "Test")
        session.add(snapshot)
        session.flush()

        snapshot_id = snapshot.id
        file = SnapshotFile(
            snapshot_id = snapshot_id,
            path="cache/data.bin",
            size_bytes = 350,
        )
        session.add(file)
        session.commit()

    with Session(test_engine) as session:
        saved_snapshot = session.get(Snapshots, snapshot_id)

        query = select(SnapshotFile).where(SnapshotFile.snapshot_id == snapshot_id)
        saved_file = session.scalars(query).one()

    assert saved_snapshot is not None
    assert saved_snapshot.root_name == "Test"
    assert saved_file.path == "cache/data.bin"
    assert saved_file.size_bytes == 350
