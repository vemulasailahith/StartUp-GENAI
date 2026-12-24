import logging
from dataclasses import dataclass
from typing import Any

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import ConfigurationError, PyMongoError

from app.core.config import get_settings

logger = logging.getLogger("startupgen.database")

APPROVED_COLLECTIONS: frozenset[str] = frozenset(
    {
        "users",
        "projects",
        "reports",
        "conversations",
        "milestones",
        "rate_limits",
    }
)


@dataclass(frozen=True)
class IndexSpec:
    """Immutable definition for a managed MongoDB index."""

    collection: str
    name: str
    keys: tuple[tuple[str, int], ...]
    unique: bool = False
    expire_after_seconds: int | None = None


INDEX_SPECS: tuple[IndexSpec, ...] = (
    IndexSpec(
        collection="users",
        name="idx_users_email_unique",
        keys=(("email", ASCENDING),),
        unique=True,
    ),
    IndexSpec(
        collection="projects",
        name="idx_projects_user_updated",
        keys=(("user_id", ASCENDING), ("updated_at", DESCENDING)),
    ),
    IndexSpec(
        collection="reports",
        name="idx_reports_project_created",
        keys=(("project_id", ASCENDING), ("created_at", DESCENDING)),
    ),
    IndexSpec(
        collection="conversations",
        name="idx_conversations_user_created",
        keys=(("user_id", ASCENDING), ("created_at", DESCENDING)),
    ),
    IndexSpec(
        collection="milestones",
        name="idx_milestones_project_status",
        keys=(("project_id", ASCENDING), ("status", ASCENDING)),
    ),
    IndexSpec(
        collection="rate_limits",
        name="idx_rate_limits_expires_ttl",
        keys=(("expires_at", ASCENDING),),
        expire_after_seconds=0,
    ),
)


class DatabaseUnavailableError(RuntimeError):
    """Raised when MongoDB is not configured or cannot be reached."""


class InvalidCollectionError(ValueError):
    """Raised when accessing a collection outside the approved allowlist."""


def _index_already_present(
    existing_indexes: dict[str, Any], spec: IndexSpec
) -> bool:
    """Return True if an index with the same name or identical definition exists."""
    if spec.name in existing_indexes:
        return True

    target_keys = list(spec.keys)
    for info in existing_indexes.values():
        existing_keys = [tuple(item) for item in info.get("key", [])]
        existing_unique = bool(info.get("unique", False))
        if existing_keys == list(target_keys) and existing_unique == spec.unique:
            return True

    return False


class MongoDBManager:
    """Manages a single synchronous PyMongo client, database, and indexes."""

    def __init__(self) -> None:
        self._client: MongoClient | None = None
        self._database: Database | None = None
        self._database_name: str | None = None
        self._connected: bool = False
        self._indexes_ensured: bool = False

    @property
    def is_connected(self) -> bool:
        return self._connected and self._client is not None and self._database is not None

    @property
    def indexes_ensured(self) -> bool:
        return self._indexes_ensured

    def connect(
        self,
        uri: str | None = None,
        database_name: str | None = None,
        server_selection_timeout_ms: int | None = None,
        connect_timeout_ms: int | None = None,
        socket_timeout_ms: int | None = None,
    ) -> bool:
        """Initialize the managed MongoClient, verify connectivity, and ensure indexes.

        Returns True when MongoDB is reachable and ready, False otherwise.
        Never raises on missing URI or unreachable database so the app can run
        in degraded mode. Never logs URIs, credentials, or raw driver messages.
        """
        settings = get_settings()
        resolved_uri = (settings.mongodb_uri if uri is None else uri).strip()
        resolved_db_name = (
            settings.mongodb_database if database_name is None else database_name
        ).strip()

        if not resolved_uri:
            logger.warning(
                "MongoDB URI is not configured; application starting in degraded mode."
            )
            self._connected = False
            self._indexes_ensured = False
            return False

        if not resolved_db_name:
            logger.warning(
                "MongoDB database name is empty; application starting in degraded mode."
            )
            self._connected = False
            self._indexes_ensured = False
            return False

        if self._client is None:
            try:
                self._client = MongoClient(
                    resolved_uri,
                    serverSelectionTimeoutMS=(
                        settings.mongodb_server_selection_timeout_ms
                        if server_selection_timeout_ms is None
                        else server_selection_timeout_ms
                    ),
                    connectTimeoutMS=(
                        settings.mongodb_connect_timeout_ms
                        if connect_timeout_ms is None
                        else connect_timeout_ms
                    ),
                    socketTimeoutMS=(
                        settings.mongodb_socket_timeout_ms
                        if socket_timeout_ms is None
                        else socket_timeout_ms
                    ),
                )
                self._database_name = resolved_db_name
                self._database = self._client[resolved_db_name]
            except (ConfigurationError, PyMongoError, ValueError) as exc:
                logger.warning(
                    "Failed to initialize MongoDB client (error_type=%s); starting in degraded mode.",
                    type(exc).__name__,
                )
                self.close()
                return False

        if not self.ping():
            logger.warning(
                "MongoDB ping failed during startup; starting in degraded mode."
            )
            return False

        logger.info(
            "Connected to MongoDB database '%s'.",
            self._database_name,
        )
        return True

    def ping(self) -> bool:
        """Perform a fresh MongoDB ping command.

        Returns True on success and False when unconfigured or unreachable.
        Ensures required indexes once if MongoDB recovers after degraded startup.
        """
        if self._client is None:
            self._connected = False
            return False

        try:
            self._client.admin.command("ping")
        except (PyMongoError, OSError) as exc:
            self._connected = False
            logger.warning(
                "MongoDB ping failed (error_type=%s).",
                type(exc).__name__,
            )
            return False

        self._connected = True
        if self._database is not None and not self._indexes_ensured:
            try:
                self.ensure_indexes()
            except (PyMongoError, OSError, DatabaseUnavailableError) as exc:
                logger.warning(
                    "MongoDB index initialization incomplete (error_type=%s).",
                    type(exc).__name__,
                )
        return True

    def ensure_indexes(self) -> dict[str, list[str]]:
        """Idempotently ensure required indexes exist for all approved collections."""
        if self._database is None:
            raise DatabaseUnavailableError("Database service is unavailable.")

        created: list[str] = []
        skipped: list[str] = []
        index_cache: dict[str, dict[str, Any]] = {}

        for spec in INDEX_SPECS:
            collection = self._database[spec.collection]
            if spec.collection not in index_cache:
                index_cache[spec.collection] = collection.index_information()

            existing = index_cache[spec.collection]
            label = f"{spec.collection}:{spec.name}"
            if _index_already_present(existing, spec):
                skipped.append(label)
                continue

            index_kwargs: dict[str, Any] = {
                "name": spec.name,
                "unique": spec.unique,
            }
            if spec.expire_after_seconds is not None:
                index_kwargs["expireAfterSeconds"] = spec.expire_after_seconds

            collection.create_index(list(spec.keys), **index_kwargs)
            existing[spec.name] = {
                "key": list(spec.keys),
                "unique": spec.unique,
            }
            created.append(label)

        self._indexes_ensured = True
        logger.info(
            "MongoDB indexes verified (created=%d, skipped=%d).",
            len(created),
            len(skipped),
        )
        return {"created": created, "skipped": skipped}

    def get_database(self) -> Database:
        """Return the active MongoDB database handle or raise DatabaseUnavailableError."""
        if self._database is None or not self._connected:
            raise DatabaseUnavailableError("Database service is unavailable.")
        return self._database

    def get_collection(self, name: str) -> Collection:
        """Return an approved MongoDB collection handle.

        Raises InvalidCollectionError for non-approved names and
        DatabaseUnavailableError when MongoDB is unavailable.
        """
        if name not in APPROVED_COLLECTIONS:
            raise InvalidCollectionError(f"Collection '{name}' is not allowed.")
        return self.get_database()[name]

    def close(self) -> None:
        """Close the managed MongoClient and reset internal state safely."""
        if self._client is not None:
            try:
                self._client.close()
                logger.info("MongoDB client closed.")
            except Exception as exc:
                logger.warning(
                    "Error while closing MongoDB client (error_type=%s).",
                    type(exc).__name__,
                )
        self._client = None
        self._database = None
        self._database_name = None
        self._connected = False
        self._indexes_ensured = False


mongodb = MongoDBManager()


def get_database() -> Database:
    """Return the managed MongoDB database instance."""
    return mongodb.get_database()


def get_collection(name: str) -> Collection:
    """Return an approved managed MongoDB collection instance."""
    return mongodb.get_collection(name)
