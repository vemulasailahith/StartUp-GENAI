from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from pymongo import ASCENDING, DESCENDING
from pymongo.errors import ConnectionFailure, ConfigurationError

from app.core.config import Settings
from app.database.mongodb import (
    APPROVED_COLLECTIONS,
    INDEX_SPECS,
    DatabaseUnavailableError,
    InvalidCollectionError,
    MongoDBManager,
    get_collection,
    get_database,
    mongodb,
)
from app.main import create_app


class FakeCollection:
    """In-memory fake PyMongo collection supporting index inspection/creation."""

    def __init__(self, name: str) -> None:
        self.name = name
        self._indexes: dict[str, dict] = {
            "_id_": {"key": [("_id", ASCENDING)], "unique": False}
        }
        self.create_index_calls: list[tuple[list[tuple[str, int]], str, bool]] = []

    def index_information(self) -> dict:
        return dict(self._indexes)

    def create_index(
        self,
        keys: list[tuple[str, int]],
        *,
        name: str,
        unique: bool = False,
        **kwargs,
    ) -> str:
        self.create_index_calls.append((keys, name, unique))
        self._indexes[name] = {"key": list(keys), "unique": unique, **kwargs}
        return name


class FakeDatabase:
    """In-memory fake PyMongo database."""

    def __init__(self, name: str) -> None:
        self.name = name
        self.collections: dict[str, FakeCollection] = {}

    def __getitem__(self, name: str) -> FakeCollection:
        if name not in self.collections:
            self.collections[name] = FakeCollection(name)
        return self.collections[name]


class FakeAdmin:
    """In-memory fake admin database for ping commands."""

    def __init__(self, ping_error: Exception | None = None) -> None:
        self.ping_error = ping_error
        self.ping_count = 0

    def command(self, name: str) -> dict:
        if name == "ping":
            self.ping_count += 1
            if self.ping_error is not None:
                raise self.ping_error
            return {"ok": 1.0}
        raise ValueError(f"Unsupported command: {name}")


class FakeMongoClient:
    """In-memory fake PyMongo MongoClient."""

    def __init__(
        self,
        uri: str,
        *,
        ping_error: Exception | None = None,
        **kwargs,
    ) -> None:
        self.uri = uri
        self.kwargs = kwargs
        self.admin = FakeAdmin(ping_error=ping_error)
        self.databases: dict[str, FakeDatabase] = {}
        self.closed = False

    def __getitem__(self, name: str) -> FakeDatabase:
        if name not in self.databases:
            self.databases[name] = FakeDatabase(name)
        return self.databases[name]

    def close(self) -> None:
        self.closed = True


def test_connect_with_missing_uri_enters_degraded_mode() -> None:
    manager = MongoDBManager()

    with patch("app.database.mongodb.MongoClient") as mock_client:
        result = manager.connect(uri="", database_name="startupgen_ai")

    assert result is False
    assert manager.is_connected is False
    mock_client.assert_not_called()


def test_connect_initializes_single_client_pings_and_creates_indexes() -> None:
    created_clients: list[FakeMongoClient] = []

    def factory(uri: str, **kwargs) -> FakeMongoClient:
        client = FakeMongoClient(uri, **kwargs)
        created_clients.append(client)
        return client

    manager = MongoDBManager()
    with patch("app.database.mongodb.MongoClient", side_effect=factory):
        first = manager.connect(
            uri="mongodb+srv://user:secret@cluster.example.net/",
            database_name="startupgen_ai",
            server_selection_timeout_ms=3000,
            connect_timeout_ms=2000,
            socket_timeout_ms=4000,
        )
        second = manager.connect(
            uri="mongodb+srv://user:secret@cluster.example.net/",
            database_name="startupgen_ai",
        )

    assert first is True
    assert second is True
    assert len(created_clients) == 1
    fake_client = created_clients[0]
    assert fake_client.kwargs == {
        "serverSelectionTimeoutMS": 3000,
        "connectTimeoutMS": 2000,
        "socketTimeoutMS": 4000,
    }
    assert fake_client.admin.ping_count == 2
    assert manager.is_connected is True
    assert manager.indexes_ensured is True

    db = manager.get_database()
    assert set(db.collections.keys()) == APPROVED_COLLECTIONS
    assert db["users"]._indexes["idx_users_email_unique"] == {
        "key": [("email", ASCENDING)],
        "unique": True,
    }
    assert db["projects"]._indexes["idx_projects_user_updated"] == {
        "key": [("user_id", ASCENDING), ("updated_at", DESCENDING)],
        "unique": False,
    }
    assert db["reports"]._indexes["idx_reports_project_created"] == {
        "key": [("project_id", ASCENDING), ("created_at", DESCENDING)],
        "unique": False,
    }
    assert db["conversations"]._indexes["idx_conversations_user_created"] == {
        "key": [("user_id", ASCENDING), ("created_at", DESCENDING)],
        "unique": False,
    }
    assert db["milestones"]._indexes["idx_milestones_project_status"] == {
        "key": [("project_id", ASCENDING), ("status", ASCENDING)],
        "unique": False,
    }


def test_connect_handles_invalid_uri_configuration_error() -> None:
    manager = MongoDBManager()

    with patch(
        "app.database.mongodb.MongoClient",
        side_effect=ConfigurationError("bad uri user:secret@host"),
    ):
        result = manager.connect(
            uri="invalid://user:secret@host",
            database_name="startupgen_ai",
        )

    assert result is False
    assert manager.is_connected is False


def test_connect_and_ping_failure_returns_false_without_crashing() -> None:
    fake_client = FakeMongoClient(
        "mongodb+srv://user:secret@cluster.example.net/",
        ping_error=ConnectionFailure("cluster unreachable user:secret"),
    )
    manager = MongoDBManager()

    with patch("app.database.mongodb.MongoClient", return_value=fake_client):
        result = manager.connect(
            uri="mongodb+srv://user:secret@cluster.example.net/",
            database_name="startupgen_ai",
        )

    assert result is False
    assert manager.is_connected is False
    assert manager.ping() is False
    assert fake_client.admin.ping_count == 2


def test_index_creation_is_idempotent() -> None:
    fake_client = FakeMongoClient("mongodb+srv://example/")
    manager = MongoDBManager()

    with patch("app.database.mongodb.MongoClient", return_value=fake_client):
        assert manager.connect(
            uri="mongodb+srv://example/",
            database_name="startupgen_ai",
        )

    second_run = manager.ensure_indexes()
    assert second_run["created"] == []
    assert len(second_run["skipped"]) == len(INDEX_SPECS)

    db = manager.get_database()
    for name in APPROVED_COLLECTIONS:
        assert len(db[name].create_index_calls) == 1


def test_database_and_collection_accessors() -> None:
    manager = MongoDBManager()
    with pytest.raises(DatabaseUnavailableError):
        manager.get_database()

    with pytest.raises(DatabaseUnavailableError):
        manager.get_collection("users")

    fake_client = FakeMongoClient("mongodb+srv://example/")
    with patch("app.database.mongodb.MongoClient", return_value=fake_client):
        assert manager.connect(
            uri="mongodb+srv://example/",
            database_name="startupgen_ai",
        )

    assert manager.get_database().name == "startupgen_ai"
    for name in APPROVED_COLLECTIONS:
        assert manager.get_collection(name).name == name


def test_invalid_collection_name_rejected() -> None:
    manager = MongoDBManager()
    with pytest.raises(InvalidCollectionError):
        manager.get_collection("secrets")

    fake_client = FakeMongoClient("mongodb+srv://example/")
    with patch("app.database.mongodb.MongoClient", return_value=fake_client):
        assert manager.connect(
            uri="mongodb+srv://example/",
            database_name="startupgen_ai",
        )

    with pytest.raises(InvalidCollectionError):
        manager.get_collection("system.users")


def test_close_shuts_down_client_and_resets_state() -> None:
    fake_client = FakeMongoClient("mongodb+srv://example/")
    manager = MongoDBManager()

    with patch("app.database.mongodb.MongoClient", return_value=fake_client):
        assert manager.connect(
            uri="mongodb+srv://example/",
            database_name="startupgen_ai",
        )

    manager.close()
    assert fake_client.closed is True
    assert manager.is_connected is False
    assert manager.indexes_ensured is False
    with pytest.raises(DatabaseUnavailableError):
        manager.get_database()


def test_module_accessors_delegate_to_singleton() -> None:
    fake_client = FakeMongoClient("mongodb+srv://example/")
    with patch("app.database.mongodb.MongoClient", return_value=fake_client):
        try:
            assert mongodb.connect(
                uri="mongodb+srv://example/",
                database_name="startupgen_ai",
            )
            assert get_database().name == "startupgen_ai"
            assert get_collection("projects").name == "projects"
        finally:
            mongodb.close()


def test_readiness_and_health_when_connected() -> None:
    fake_client = FakeMongoClient("mongodb+srv://user:secret@cluster.example.net/")
    fake_settings = Settings(
        mongodb_uri="mongodb+srv://user:secret@cluster.example.net/",
        mongodb_database="startupgen_ai",
    )

    with (
        patch("app.main.get_settings", return_value=fake_settings),
        patch("app.database.mongodb.get_settings", return_value=fake_settings),
        patch("app.database.mongodb.MongoClient", return_value=fake_client),
    ):
        app = create_app()
        with TestClient(app) as client:
            health = client.get("/health")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"

            ready = client.get("/ready")
            assert ready.status_code == 200
            assert ready.json() == {
                "status": "ready",
                "database": "connected",
            }
            assert "secret" not in ready.text

            openapi = client.get("/openapi.json")
            assert openapi.status_code == 200
            assert "/ready" in openapi.json()["paths"]
            assert "/health" in openapi.json()["paths"]

    assert fake_client.closed is True


def test_readiness_and_health_when_disconnected_or_missing_uri() -> None:
    fake_settings = Settings(
        mongodb_uri="",
        mongodb_database="startupgen_ai",
    )

    with (
        patch("app.main.get_settings", return_value=fake_settings),
        patch("app.database.mongodb.get_settings", return_value=fake_settings),
    ):
        app = create_app()
        with TestClient(app) as client:
            health = client.get("/health")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"

            ready = client.get("/ready")
            assert ready.status_code == 503
            assert ready.json() == {
                "status": "not_ready",
                "database": "unavailable",
            }


def test_readiness_drops_to_503_when_ping_fails_after_connect() -> None:
    fake_client = FakeMongoClient("mongodb+srv://user:secret@cluster.example.net/")
    fake_settings = Settings(
        mongodb_uri="mongodb+srv://user:secret@cluster.example.net/",
        mongodb_database="startupgen_ai",
    )

    with (
        patch("app.main.get_settings", return_value=fake_settings),
        patch("app.database.mongodb.get_settings", return_value=fake_settings),
        patch("app.database.mongodb.MongoClient", return_value=fake_client),
    ):
        app = create_app()
        with TestClient(app) as client:
            assert client.get("/ready").status_code == 200

            fake_client.admin.ping_error = ConnectionFailure(
                "topology failure user:secret@cluster"
            )
            ready = client.get("/ready")
            assert ready.status_code == 503
            assert ready.json() == {
                "status": "not_ready",
                "database": "unavailable",
            }
            assert "secret" not in ready.text
            assert "topology" not in ready.text

            # Health remains 200 even when MongoDB disconnects.
            assert client.get("/health").status_code == 200
