from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.auth import Role

TEST_SECRET = "d" * 48  # Test-only secret >= 32 chars.


def _to_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


class FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, keys: list[tuple[str, int]]) -> "FakeCursor":
        for field, direction in reversed(keys):
            reverse = direction < 0

            def _key(doc: dict[str, Any], f: str = field) -> tuple[int, float | str]:
                val = doc.get(f)
                if val is None:
                    return (0, 0.0)
                if isinstance(val, datetime):
                    return (1, _to_utc(val).timestamp())
                return (1, str(val))

            self._docs.sort(key=_key, reverse=reverse)
        return self

    def limit(self, count: int) -> "FakeCursor":
        self._docs = self._docs[:count]
        return self

    def __iter__(self):
        return iter(self._docs)


def _matches(doc: dict[str, Any], query: dict[str, Any]) -> bool:
    for field, condition in query.items():
        value = doc.get(field)
        if isinstance(condition, dict):
            if "$type" in condition and condition["$type"] == "date":
                if not isinstance(value, datetime):
                    return False
            if "$gte" in condition:
                if not isinstance(value, datetime):
                    return False
                if _to_utc(value) < _to_utc(condition["$gte"]):
                    return False
        else:
            if value != condition:
                return False
    return True


def _apply_projection(
    doc: dict[str, Any],
    projection: dict[str, int] | None,
) -> dict[str, Any]:
    if projection is None:
        return dict(doc)
    include_keys = {k for k, v in projection.items() if v}
    return {k: v for k, v in doc.items() if k in include_keys}


class FakeCollection:
    """In-memory fake PyMongo collection implementing projections & pipelines."""

    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs: list[dict[str, Any]] = [dict(d) for d in (docs or [])]
        self.recorded_projections: list[dict[str, int] | None] = []
        self.recorded_find_filters: list[dict[str, Any]] = []

    def find_one(
        self,
        query: dict[str, Any],
        projection: dict[str, int] | None = None,
    ) -> dict[str, Any] | None:
        for doc in self.docs:
            if _matches(doc, query):
                return _apply_projection(doc, projection)
        return None

    def find(
        self,
        query: dict[str, Any],
        projection: dict[str, int] | None = None,
    ) -> FakeCursor:
        self.recorded_find_filters.append(dict(query))
        self.recorded_projections.append(projection)
        matched = [
            _apply_projection(doc, projection)
            for doc in self.docs
            if _matches(doc, query)
        ]
        return FakeCursor(matched)

    def count_documents(self, query: dict[str, Any]) -> int:
        return sum(1 for doc in self.docs if _matches(doc, query))

    def aggregate(self, pipeline: list[dict[str, Any]]) -> list[dict[str, Any]]:
        rows = [dict(d) for d in self.docs]
        for stage in pipeline:
            if "$match" in stage:
                query = stage["$match"]
                rows = [r for r in rows if _matches(r, query)]
            elif "$group" in stage:
                spec = stage["$group"]
                id_expr = spec["_id"]
                grouped: dict[Any, int] = {}
                for row in rows:
                    if isinstance(id_expr, dict) and "$ifNull" in id_expr:
                        field_ref, fallback = id_expr["$ifNull"]
                        field_name = field_ref.lstrip("$")
                        val = row.get(field_name)
                        key = fallback if val is None else val
                    elif isinstance(id_expr, dict) and "$dateToString" in id_expr:
                        cfg = id_expr["$dateToString"]
                        field_name = cfg["date"].lstrip("$")
                        val = row.get(field_name)
                        key = (
                            _to_utc(val).strftime("%Y-%m-%d")
                            if isinstance(val, datetime)
                            else None
                        )
                    else:
                        key = id_expr
                    grouped[key] = grouped.get(key, 0) + 1
                rows = [{"_id": k, "count": v} for k, v in grouped.items()]
            elif "$sort" in stage:
                sort_spec = stage["$sort"]
                for field, direction in reversed(list(sort_spec.items())):
                    rows.sort(
                        key=lambda r, f=field: str(r.get(f, "")),
                        reverse=(direction < 0),
                    )
        return rows


def _test_settings() -> Settings:
    return Settings(
        jwt_secret_key=TEST_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
        mongodb_uri="",
        mongodb_database="startupgen_ai",
    )


def _make_user(
    *,
    email: str,
    full_name: str,
    role: Role,
    is_active: bool = True,
    created_at: datetime | None = None,
) -> dict[str, Any]:
    oid = ObjectId()
    now = created_at or datetime.now(UTC)
    return {
        "_id": oid,
        "email": email,
        "full_name": full_name,
        "hashed_password": hash_password("StrongPassword123!"),
        "role": role.value,
        "is_active": is_active,
        "created_at": now,
        "updated_at": now,
    }


def _collection_router(
    users: FakeCollection,
    projects: FakeCollection,
):
    def _get_collection(name: str) -> FakeCollection:
        if name == "users":
            return users
        if name == "projects":
            return projects
        raise AssertionError(f"Unexpected collection requested: {name}")

    return _get_collection


def _bearer(user_doc: dict[str, Any], settings: Settings) -> dict[str, str]:
    with patch("app.core.security.get_settings", return_value=settings):
        token, _ = create_access_token(
            subject=str(user_doc["_id"]),
            role=user_doc["role"],
        )
    return {"Authorization": f"Bearer {token}"}


def test_empty_user_and_admin_dashboards() -> None:
    settings = _test_settings()
    admin_doc = _make_user(
        email="admin@example.com",
        full_name="Admin",
        role=Role.ADMIN,
    )
    users = FakeCollection([admin_doc])
    projects = FakeCollection([])
    client = TestClient(create_app())

    getter = _collection_router(users, projects)
    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.dashboard_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        user_res = client.get("/api/v1/dashboard", headers=_bearer(admin_doc, settings))
        admin_res = client.get(
            "/api/v1/admin/dashboard",
            headers=_bearer(admin_doc, settings),
        )

    assert user_res.status_code == 200
    assert user_res.json() == {
        "total_projects": 0,
        "projects_by_status": {},
        "recent_projects": [],
        "recent_activity": [],
        "quick_access_projects": [],
    }

    assert admin_res.status_code == 200
    admin_body = admin_res.json()
    assert admin_body["total_users"] == 1
    assert admin_body["active_users"] == 1
    assert admin_body["users_by_role"] == {"admin": 1}
    assert admin_body["total_projects"] == 0
    assert admin_body["projects_by_status"] == {}
    assert len(admin_body["registration_stats"]) == 1
    assert len(admin_body["recent_activity"]) == 1
    assert "hashed_password" not in admin_res.text
    assert "admin@example.com" not in admin_res.text


def test_user_dashboard_isolation_status_grouping_and_sorting() -> None:
    settings = _test_settings()
    alice = _make_user(email="alice@example.com", full_name="Alice", role=Role.USER)
    bob = _make_user(email="bob@example.com", full_name="Bob", role=Role.USER)
    now = datetime.now(UTC)
    alice_id = str(alice["_id"])
    bob_id = str(bob["_id"])

    project_docs = [
        {
            "_id": ObjectId(),
            "user_id": alice_id,
            "title": "Alpha",
            "status": "draft",
            "created_at": now - timedelta(days=6),
            "updated_at": now - timedelta(days=6),
        },
        {
            "_id": ObjectId(),
            "user_id": alice_id,
            "title": "Beta",
            "status": "validated",
            "created_at": now - timedelta(days=5),
            "updated_at": now - timedelta(days=2),
        },
        {
            "_id": ObjectId(),
            "user_id": alice_id,
            "title": "Gamma",
            "status": "pivoting",  # Unexpected status must be handled safely
            "created_at": now - timedelta(days=4),
            "updated_at": now - timedelta(hours=3),
        },
        {
            "_id": ObjectId(),
            "user_id": alice_id,
            "title": "Delta",
            # Missing status and naive UTC timestamp must be handled safely
            "created_at": (now - timedelta(days=3)).replace(tzinfo=None),
            "updated_at": (now - timedelta(hours=1)).replace(tzinfo=None),
        },
        {
            "_id": ObjectId(),
            "user_id": alice_id,
            "title": "Epsilon",
            "status": "draft",
            "created_at": now - timedelta(days=2),
            "updated_at": now - timedelta(minutes=30),
        },
        {
            "_id": ObjectId(),
            "user_id": alice_id,
            "title": "Zeta",
            "status": None,  # Explicit None status -> unknown
            # Missing updated_at and created_at -> sorts last
        },
        {
            "_id": ObjectId(),
            "user_id": bob_id,
            "title": "Bob Secret Project",
            "status": "validated",
            "created_at": now,
            "updated_at": now,
        },
    ]

    users = FakeCollection([alice, bob])
    projects = FakeCollection(project_docs)
    client = TestClient(create_app())
    getter = _collection_router(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.dashboard_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        # Attempted user_id override via query param must be ignored.
        response = client.get(
            f"/api/v1/dashboard?user_id={bob_id}",
            headers=_bearer(alice, settings),
        )

    assert response.status_code == 200
    body = response.json()
    assert body["total_projects"] == 6
    assert body["projects_by_status"] == {
        "draft": 2,
        "pivoting": 1,
        "unknown": 2,
        "validated": 1,
    }
    assert len(body["recent_projects"]) == 5
    assert [p["title"] for p in body["recent_projects"]] == [
        "Epsilon",
        "Delta",
        "Gamma",
        "Beta",
        "Alpha",
    ]
    assert len(body["quick_access_projects"]) == 5
    assert len(body["recent_activity"]) == 5
    assert "Bob Secret Project" not in response.text
    assert body["recent_activity"][0]["type"] == "project_updated"
    assert body["recent_activity"][0]["title"] == "Epsilon"

    # Explicit owner filter & projection were enforced.
    assert projects.recorded_find_filters == [{"user_id": alice_id}]
    assert projects.recorded_projections[0] is not None
    assert "user_id" not in projects.recorded_projections[0]


def test_user_dashboard_custom_recent_limit_keeps_quick_access_capped() -> None:
    settings = _test_settings()
    alice = _make_user(email="alice@example.com", full_name="Alice", role=Role.USER)
    now = datetime.now(UTC)
    alice_id = str(alice["_id"])
    project_docs = [
        {
            "_id": ObjectId(),
            "user_id": alice_id,
            "title": f"Project {i}",
            "status": "draft",
            "created_at": now - timedelta(days=i),
            "updated_at": now - timedelta(hours=i),
        }
        for i in range(6)
    ]

    users = FakeCollection([alice])
    projects = FakeCollection(project_docs)
    client = TestClient(create_app())
    getter = _collection_router(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.dashboard_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        response = client.get(
            "/api/v1/dashboard?recent_limit=2",
            headers=_bearer(alice, settings),
        )

    assert response.status_code == 200
    body = response.json()
    assert len(body["recent_projects"]) == 2
    assert len(body["recent_activity"]) == 2
    assert len(body["quick_access_projects"]) == 5


def test_admin_dashboard_stats_trends_activity_and_privacy() -> None:
    settings = _test_settings()
    now = datetime.now(UTC)
    day_today = now.strftime("%Y-%m-%d")
    day_2_ago = (now - timedelta(days=2)).strftime("%Y-%m-%d")

    admin = _make_user(
        email="admin@example.com",
        full_name="Secret Admin Name",
        role=Role.ADMIN,
        created_at=now - timedelta(days=2),
    )
    user_recent = _make_user(
        email="private.user@example.com",
        full_name="Private User Fullname",
        role=Role.USER,
        created_at=now - timedelta(hours=2),
    )
    user_inactive = _make_user(
        email="inactive@example.com",
        full_name="Inactive Person",
        role=Role.USER,
        is_active=False,
        created_at=now - timedelta(days=40),  # Outside 30-day window
    )
    user_missing_date = {
        "_id": ObjectId(),
        "email": "nodate@example.com",
        "full_name": "No Date",
        "hashed_password": hash_password("StrongPassword123!"),
        "role": "user",
        "is_active": True,
    }

    projects = FakeCollection(
        [
            {
                "_id": ObjectId(),
                "user_id": str(user_recent["_id"]),
                "title": "AI Pitch Copilot",
                "status": "validated",
                "created_at": now - timedelta(days=3),
                "updated_at": now - timedelta(minutes=15),
            },
            {
                "_id": ObjectId(),
                "user_id": str(user_recent["_id"]),
                "title": "Market Lens",
                "status": "draft",
                "created_at": now - timedelta(hours=5),
                "updated_at": now - timedelta(hours=5),
            },
            {
                "_id": ObjectId(),
                "user_id": str(user_inactive["_id"]),
                "title": "Legacy Idea",
                # missing status
                "created_at": now - timedelta(days=10),
                "updated_at": now - timedelta(days=10),
            },
        ]
    )
    users = FakeCollection([admin, user_recent, user_inactive, user_missing_date])
    client = TestClient(create_app())
    getter = _collection_router(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.dashboard_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        response = client.get(
            "/api/v1/admin/dashboard?recent_limit=4&days=30",
            headers=_bearer(admin, settings),
        )

    assert response.status_code == 200
    body = response.json()
    assert body["total_users"] == 4
    assert body["active_users"] == 3
    assert body["users_by_role"] == {"admin": 1, "user": 3}
    assert body["total_projects"] == 3
    assert body["projects_by_status"] == {
        "draft": 1,
        "unknown": 1,
        "validated": 1,
    }

    expected_dates = sorted(
        {
            d: sum(
                1
                for u in (admin, user_recent)
                if _to_utc(u["created_at"]).strftime("%Y-%m-%d") == d
            )
            for d in (day_2_ago, day_today)
        }.items()
    )
    assert body["registration_stats"] == [
        {"date": d, "count": c} for d, c in expected_dates
    ]

    assert len(body["recent_activity"]) == 4
    assert body["recent_activity"][0]["title"] == "AI Pitch Copilot"
    assert body["recent_activity"][0]["type"] == "project_updated"

    # Sensitive data must NEVER appear in admin dashboard response.
    raw = response.text
    for sensitive in (
        "hashed_password",
        "$argon2id$",
        "private.user@example.com",
        "Private User Fullname",
        "admin@example.com",
        "Secret Admin Name",
        "inactive@example.com",
        "nodate@example.com",
    ):
        assert sensitive not in raw

    # Explicit projection must exclude hashed_password/email/full_name on users.find.
    assert users.recorded_projections
    for proj in users.recorded_projections:
        assert proj is not None
        assert "hashed_password" not in proj
        assert "email" not in proj
        assert "full_name" not in proj


def test_dashboard_auth_and_admin_authorization() -> None:
    settings = _test_settings()
    regular = _make_user(email="user@example.com", full_name="User", role=Role.USER)
    admin = _make_user(email="admin@example.com", full_name="Admin", role=Role.ADMIN)
    users = FakeCollection([regular, admin])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_router(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.dashboard_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        assert client.get("/api/v1/dashboard").status_code == 401
        assert client.get("/api/v1/admin/dashboard").status_code == 401
        assert (
            client.get(
                "/api/v1/admin/dashboard",
                headers=_bearer(regular, settings),
            ).status_code
            == 403
        )
        assert (
            client.get(
                "/api/v1/dashboard",
                headers=_bearer(regular, settings),
            ).status_code
            == 200
        )
        assert (
            client.get(
                "/api/v1/admin/dashboard",
                headers=_bearer(admin, settings),
            ).status_code
            == 200
        )


@pytest.mark.parametrize(
    "path",
    [
        "/api/v1/dashboard?recent_limit=0",
        "/api/v1/dashboard?recent_limit=21",
        "/api/v1/admin/dashboard?recent_limit=0",
        "/api/v1/admin/dashboard?recent_limit=21",
        "/api/v1/admin/dashboard?days=0",
        "/api/v1/admin/dashboard?days=366",
    ],
)
def test_dashboard_query_parameter_bounds_validated(path: str) -> None:
    settings = _test_settings()
    admin = _make_user(email="admin@example.com", full_name="Admin", role=Role.ADMIN)
    users = FakeCollection([admin])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_router(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.dashboard_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        response = client.get(path, headers=_bearer(admin, settings))

    assert response.status_code == 422


def test_dashboard_endpoints_return_503_when_database_unavailable() -> None:
    settings = _test_settings()
    admin = _make_user(email="admin@example.com", full_name="Admin", role=Role.ADMIN)
    users = FakeCollection([admin])
    client = TestClient(create_app())

    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw driver failure secret@cluster"),
    ):
        with (
            patch("app.api.deps.get_collection", return_value=users),
            patch(
                "app.services.dashboard_service.get_collection",
                side_effect=error,
            ),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            user_res = client.get(
                "/api/v1/dashboard",
                headers=_bearer(admin, settings),
            )
            admin_res = client.get(
                "/api/v1/admin/dashboard",
                headers=_bearer(admin, settings),
            )

        assert user_res.status_code == 503
        assert admin_res.status_code == 503
        assert "secret@cluster" not in user_res.text
        assert "secret@cluster" not in admin_res.text


def test_openapi_includes_dashboard_and_existing_routes() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    for expected in (
        "/health",
        "/ready",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/me",
        "/api/v1/dashboard",
        "/api/v1/admin/dashboard",
    ):
        assert expected in paths
