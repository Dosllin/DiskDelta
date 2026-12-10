import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from app.db.models import Base


@pytest.fixture
def test_engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'test.db'}")
    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    try:
        Base.metadata.create_all(engine)
        yield engine
    finally:
        engine.dispose()


@pytest.fixture
def client(test_engine, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", str(test_engine.url))
    monkeypatch.setenv("SESSION_SECRET", "diskdelta-test-only")
    from app.db.connection import get_db
    from app.main import app

    def override_db():
        with Session(test_engine) as db:
            yield db

    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_db)


@pytest.fixture
def sign_in(client):
    def register_and_login(username):
        credentials = {"username": username, "password": "test-password"}
        assert client.post("/api/auth/register", json=credentials).status_code == 201
        assert client.post("/api/auth/login", json=credentials).status_code == 200
        return client

    return register_and_login


@pytest.fixture
def member(sign_in):
    return sign_in("alice")
