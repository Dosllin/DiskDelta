"""Create missing tables for a fresh DiskDelta installation."""

from app.db.connection import engine
from app.db.models import Base

if __name__ == "__main__":
    Base.metadata.create_all(engine)
