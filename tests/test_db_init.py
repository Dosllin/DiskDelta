import os
import sqlite3
import subprocess
import sys


def test_module_creates_database_tables(tmp_path):
    database_path = tmp_path / "diskdelta.db"
    environment = os.environ.copy()
    environment["DATABASE_URL"] = f"sqlite:///{database_path}"

    subprocess.run(
        [sys.executable, "-m", "app.db.init"],
        check=True,
        env=environment,
    )

    with sqlite3.connect(database_path) as database:
        tables = {
            row[0]
            for row in database.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }

    assert {"users", "collections", "snapshots", "snapshot_files"} <= tables
