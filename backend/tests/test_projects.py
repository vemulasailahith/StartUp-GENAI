import re
import time
from datetime import UTC, datetime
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

TEST_SECRET = "p" * 48  # Test-only secret >= 32 chars.


def _to_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _matches(doc: dict[str, Any], query: dict[str, Any]) -> bool:
    for field, condition in query.items():
        value = doc.get(field)
        if isinstance(condition, dict):
            if "$regex" in condition:
                if not isinstance(value, str):
                    return False
                flags = re.IGNORECASE if "i" in condition.get("$options", "") else 0
                if re.search(condition["$regex"], value, flags) is None:
                    return False
            else:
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


class FakeInsertResult:
    def __init__(self, inserted_id: ObjectId) -> None:
        self.inserted_id = inserted_id


class FakeDeleteResult:
    def __init__(self, deleted_count: int) -> None:
        self.deleted_count = deleted_count


class FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, keys: list[tuple[str, int]]) -> "FakeCursor":
        for field, direction in reversed(keys):
            reverse = direction < 0

            def _key(doc: dict[str, Any], f: str = field) -> tuple[int, Any]:
                val = doc.get(f)
                if val is None:
                    return (0, 0)
                if isinstance(val, datetime):
                    return (1, _to_utc(val).timestamp())
                if isinstance(val, (int, float)):
                    return (1, float(val))
                if isinstance(val, str):
                    return (1, val.lower())
                return (1, str(val))

            self._docs.sort(key=_key, reverse=reverse)
        return self

    def skip(self, count: int) -> "FakeCursor":
        self._docs = self._docs[count:]
        return self

    def limit(self, count: int) -> "FakeCursor":
        self._docs = self._docs[:count]
        return self

    def __iter__(self):
        return iter(self._docs)


class FakeCollection:
    """In-memory fake PyMongo collection supporting CRUD, projections & pipelines."""

    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs: list[dict[str, Any]] = [dict(d) for d in (docs or [])]
        self.recorded_queries: list[dict[str, Any]] = []
        self.recorded_projections: list[dict[str, int] | None] = []

    def insert_one(self, doc: dict[str, Any]) -> FakeInsertResult:
        oid = doc.get("_id") or ObjectId()
        stored = dict(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return FakeInsertResult(oid)

    def find_one(
        self,
        query: dict[str, Any],
        projection: dict[str, int] | None = None,
    ) -> dict[str, Any] | None:
        self.recorded_queries.append(dict(query))
        self.recorded_projections.append(projection)
        for doc in self.docs:
            if _matches(doc, query):
                return _apply_projection(doc, projection)
        return None

    def find(
        self,
        query: dict[str, Any],
        projection: dict[str, int] | None = None,
    ) -> FakeCursor:
        self.recorded_queries.append(dict(query))
        self.recorded_projections.append(projection)
        matched = [
            _apply_projection(doc, projection)
            for doc in self.docs
            if _matches(doc, query)
        ]
        return FakeCursor(matched)

    def count_documents(self, query: dict[str, Any]) -> int:
        return sum(1 for doc in self.docs if _matches(doc, query))

    def find_one_and_update(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
        *,
        projection: dict[str, int] | None = None,
        return_document: Any = None,
    ) -> dict[str, Any] | None:
        self.recorded_queries.append(dict(query))
        self.recorded_projections.append(projection)
        for doc in self.docs:
            if _matches(doc, query):
                doc.update(update.get("$set", {}))
                return _apply_projection(doc, projection)
        return None

    def delete_one(self, query: dict[str, Any]) -> FakeDeleteResult:
        self.recorded_queries.append(dict(query))
        for idx, doc in enumerate(self.docs):
            if _matches(doc, query):
                del self.docs[idx]
                return FakeDeleteResult(1)
        return FakeDeleteResult(0)

    def delete_many(self, query: dict[str, Any]) -> FakeDeleteResult:
        self.recorded_queries.append(dict(query))
        remaining: list[dict[str, Any]] = []
        deleted = 0
        for doc in self.docs:
            if _matches(doc, query):
                deleted += 1
            else:
                remaining.append(doc)
        self.docs = remaining
        return FakeDeleteResult(deleted)

    def update_many(self, query: dict[str, Any], update: dict[str, Any]) -> Any:
        self.recorded_queries.append(dict(query))
        matched = 0
        for doc in self.docs:
            if _matches(doc, query):
                matched += 1
                doc.update(update.get("$set", {}))
        return type("UpdateManyResult", (), {"matched_count": matched, "modified_count": matched})()

    def aggregate(self, pipeline: list[dict[str, Any]]) -> list[dict[str, Any]]:
        rows = [dict(d) for d in self.docs]
        for stage in pipeline:
            if "$match" in stage:
                query = stage["$match"]
                rows = [r for r in rows if _matches(r, query)]
            elif "$group" in stage:
                id_expr = stage["$group"]["_id"]
                grouped: dict[Any, int] = {}
                for row in rows:
                    if isinstance(id_expr, dict) and "$ifNull" in id_expr:
                        field_ref, fallback = id_expr["$ifNull"]
                        val = row.get(field_ref.lstrip("$"))
                        key = fallback if val is None else val
                    else:
                        key = id_expr
                    grouped[key] = grouped.get(key, 0) + 1
                rows = [{"_id": k, "count": v} for k, v in grouped.items()]
            elif "$sort" in stage:
                for field, direction in reversed(list(stage["$sort"].items())):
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


def _make_user(email: str, full_name: str, role: Role = Role.USER) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "email": email,
        "full_name": full_name,
        "hashed_password": hash_password("StrongPassword123!"),
        "role": role.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }


def _bearer(user_doc: dict[str, Any], settings: Settings) -> dict[str, str]:
    with patch("app.core.security.get_settings", return_value=settings):
        token, _ = create_access_token(
            subject=str(user_doc["_id"]),
            role=user_doc["role"],
        )
    return {"Authorization": f"Bearer {token}"}


def _collection_getter(
    users: FakeCollection,
    projects: FakeCollection,
    reports: FakeCollection | None = None,
    milestones: FakeCollection | None = None,
    conversations: FakeCollection | None = None,
):
    extra = {
        "reports": reports or FakeCollection([]),
        "milestones": milestones or FakeCollection([]),
        "conversations": conversations or FakeCollection([]),
    }

    def _get(name: str) -> FakeCollection:
        if name == "users":
            return users
        if name == "projects":
            return projects
        if name in extra:
            return extra[name]
        raise AssertionError(f"Unexpected collection: {name}")

    return _get


def _valid_payload(**overrides) -> dict[str, Any]:
    data = {
        "title": "EcoCart AI",
        "description": "An AI assistant that optimizes grocery lists for low waste.",
        "industry": "CleanTech",
        "target_location": "India",
        "target_customers": "Urban households and busy professionals",
        "initial_budget": 15000.5,
        "currency": "usd",
    }
    data.update(overrides)
    return data


def test_create_project_forces_owner_draft_status_and_normalizes_fields() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    users = FakeCollection([alice])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        response = client.post(
            "/api/v1/projects",
            headers=_bearer(alice, settings),
            json=_valid_payload(
                title="  EcoCart AI  ",
                industry="  CleanTech  ",
                currency=" eur ",
                user_id="attacker-supplied-id",
                _id="000000000000000000000000",
                status="completed",
            ),
        )

    assert response.status_code == 201
    body = response.json()
    assert body["user_id"] == str(alice["_id"])
    assert body["title"] == "EcoCart AI"
    assert body["industry"] == "CleanTech"
    assert body["currency"] == "EUR"
    assert body["status"] == "draft"
    assert body["initial_budget"] == 15000.5
    assert body["id"] != "000000000000000000000000"
    assert "_id" not in body
    assert body["created_at"] is not None
    assert body["updated_at"] is not None


@pytest.mark.parametrize(
    "bad_override",
    [
        {"title": "A"},
        {"title": "   "},
        {"description": "Too short"},
        {"industry": "X"},
        {"target_location": " "},
        {"target_customers": "a"},
        {"initial_budget": -1},
        {"currency": "US"},
        {"currency": "123"},
        {"currency": "USDT"},
    ],
)
def test_create_project_validation_errors(bad_override: dict[str, Any]) -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    users = FakeCollection([alice])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        response = client.post(
            "/api/v1/projects",
            headers=_bearer(alice, settings),
            json=_valid_payload(**bad_override),
        )

    assert response.status_code == 422


def test_list_projects_empty_pagination_filtering_and_sorting() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    users = FakeCollection([alice])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        empty = client.get("/api/v1/projects", headers=_bearer(alice, settings))
        assert empty.status_code == 200
        assert empty.json() == {
            "items": [],
            "total": 0,
            "page": 1,
            "limit": 10,
            "pages": 0,
        }

        created_ids = []
        specs = [
            ("Alpha SaaS", "FinTech", 5000),
            ("Beta Health", "HealthTech", 20000),
            ("Gamma Pay", "FinTech", 12000),
            ("Delta Care", "AI+Tools", 8000),
        ]
        for title, industry, budget in specs:
            res = client.post(
                "/api/v1/projects",
                headers=_bearer(alice, settings),
                json=_valid_payload(
                    title=title,
                    industry=industry,
                    initial_budget=budget,
                ),
            )
            assert res.status_code == 201
            created_ids.append(res.json()["id"])

        # Mark one project validated
        patch_res = client.patch(
            f"/api/v1/projects/{created_ids[0]}",
            headers=_bearer(alice, settings),
            json={"status": "validated"},
        )
        assert patch_res.status_code == 200

        # Pagination
        page1 = client.get(
            "/api/v1/projects?page=1&limit=2&sort_by=title&sort_order=asc",
            headers=_bearer(alice, settings),
        )
        page2 = client.get(
            "/api/v1/projects?page=2&limit=2&sort_by=title&sort_order=asc",
            headers=_bearer(alice, settings),
        )
        assert page1.status_code == 200
        assert page1.json()["total"] == 4
        assert page1.json()["pages"] == 2
        assert [p["title"] for p in page1.json()["items"]] == [
            "Alpha SaaS",
            "Beta Health",
        ]
        assert [p["title"] for p in page2.json()["items"]] == [
            "Delta Care",
            "Gamma Pay",
        ]

        # Sort by budget desc
        by_budget = client.get(
            "/api/v1/projects?sort_by=initial_budget&sort_order=desc",
            headers=_bearer(alice, settings),
        )
        assert by_budget.status_code == 200
        assert [p["title"] for p in by_budget.json()["items"]] == [
            "Beta Health",
            "Gamma Pay",
            "Delta Care",
            "Alpha SaaS",
        ]

        # Status filter
        validated = client.get(
            "/api/v1/projects?status=validated",
            headers=_bearer(alice, settings),
        )
        assert validated.status_code == 200
        assert validated.json()["total"] == 1
        assert validated.json()["items"][0]["title"] == "Alpha SaaS"

        # Case-insensitive escaped industry filter (special regex char '+')
        fintech = client.get(
            "/api/v1/projects?industry=fintech",
            headers=_bearer(alice, settings),
        )
        assert fintech.status_code == 200
        assert fintech.json()["total"] == 2

        plus_industry = client.get(
            "/api/v1/projects?industry=AI%2BTools",
            headers=_bearer(alice, settings),
        )
        assert plus_industry.status_code == 200
        assert plus_industry.json()["total"] == 1
        assert plus_industry.json()["items"][0]["title"] == "Delta Care"

        # Invalid pagination / sort_by rejected
        assert (
            client.get(
                "/api/v1/projects?limit=51",
                headers=_bearer(alice, settings),
            ).status_code
            == 422
        )
        assert (
            client.get(
                "/api/v1/projects?sort_by=user_id",
                headers=_bearer(alice, settings),
            ).status_code
            == 422
        )


def test_get_update_delete_and_updated_at_refresh() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    users = FakeCollection([alice])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        created = client.post(
            "/api/v1/projects",
            headers=_bearer(alice, settings),
            json=_valid_payload(initial_budget=0),  # Zero budget allowed
        )
        assert created.status_code == 201
        project = created.json()
        project_id = project["id"]
        assert project["initial_budget"] == 0.0

        # Get one
        fetched = client.get(
            f"/api/v1/projects/{project_id}",
            headers=_bearer(alice, settings),
        )
        assert fetched.status_code == 200
        assert fetched.json()["id"] == project_id

        # Empty update and ownership-only update rejected
        assert (
            client.patch(
                f"/api/v1/projects/{project_id}",
                headers=_bearer(alice, settings),
                json={},
            ).status_code
            == 422
        )
        assert (
            client.patch(
                f"/api/v1/projects/{project_id}",
                headers=_bearer(alice, settings),
                json={"user_id": "other-user"},
            ).status_code
            == 422
        )
        assert (
            client.patch(
                f"/api/v1/projects/{project_id}",
                headers=_bearer(alice, settings),
                json={"title": None},
            ).status_code
            == 422
        )

        # Partial update refreshes updated_at
        old_updated_at = project["updated_at"]
        time.sleep(0.01)
        updated = client.patch(
            f"/api/v1/projects/{project_id}",
            headers=_bearer(alice, settings),
            json={"title": "EcoCart AI v2", "status": "in_progress"},
        )
        assert updated.status_code == 200
        updated_body = updated.json()
        assert updated_body["title"] == "EcoCart AI v2"
        assert updated_body["status"] == "in_progress"
        assert updated_body["industry"] == "CleanTech"
        assert updated_body["updated_at"] > old_updated_at

        # Delete & repeated delete
        deleted = client.delete(
            f"/api/v1/projects/{project_id}",
            headers=_bearer(alice, settings),
        )
        assert deleted.status_code == 204
        assert deleted.text == ""

        deleted_again = client.delete(
            f"/api/v1/projects/{project_id}",
            headers=_bearer(alice, settings),
        )
        assert deleted_again.status_code == 404
        assert (
            client.get(
                f"/api/v1/projects/{project_id}",
                headers=_bearer(alice, settings),
            ).status_code
            == 404
        )


def test_cross_user_and_admin_ownership_isolation() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice", Role.USER)
    bob = _make_user("bob@example.com", "Bob", Role.USER)
    admin = _make_user("admin@example.com", "Admin", Role.ADMIN)
    users = FakeCollection([alice, bob, admin])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        alice_proj = client.post(
            "/api/v1/projects",
            headers=_bearer(alice, settings),
            json=_valid_payload(title="Alice Private Startup"),
        )
        assert alice_proj.status_code == 201
        project_id = alice_proj.json()["id"]

        for other in (bob, admin):
            headers = _bearer(other, settings)
            listed = client.get("/api/v1/projects", headers=headers)
            assert listed.status_code == 200
            assert listed.json()["total"] == 0

            assert (
                client.get(f"/api/v1/projects/{project_id}", headers=headers).status_code
                == 404
            )
            assert (
                client.patch(
                    f"/api/v1/projects/{project_id}",
                    headers=headers,
                    json={"title": "Hijacked"},
                ).status_code
                == 404
            )
            assert (
                client.delete(
                    f"/api/v1/projects/{project_id}",
                    headers=headers,
                ).status_code
                == 404
            )

        # Confirm every single-project query included owner user_id filter.
        for query in projects.recorded_queries:
            assert "user_id" in query

        # Alice's project remains untouched.
        still_there = client.get(
            f"/api/v1/projects/{project_id}",
            headers=_bearer(alice, settings),
        )
        assert still_there.status_code == 200
        assert still_there.json()["title"] == "Alice Private Startup"


def test_invalid_object_id_and_unauthenticated_access() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    users = FakeCollection([alice])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        headers = _bearer(alice, settings)
        assert (
            client.get("/api/v1/projects/not-an-id", headers=headers).status_code == 400
        )
        assert (
            client.patch(
                "/api/v1/projects/not-an-id",
                headers=headers,
                json={"title": "Valid Title"},
            ).status_code
            == 400
        )
        assert (
            client.delete("/api/v1/projects/not-an-id", headers=headers).status_code
            == 400
        )

        # Unauthenticated access rejected on all endpoints
        assert client.post("/api/v1/projects", json=_valid_payload()).status_code == 401
        assert client.get("/api/v1/projects").status_code == 401
        assert client.get(f"/api/v1/projects/{ObjectId()}").status_code == 401
        assert (
            client.patch(
                f"/api/v1/projects/{ObjectId()}",
                json={"title": "Valid"},
            ).status_code
            == 401
        )
        assert client.delete(f"/api/v1/projects/{ObjectId()}").status_code == 401


def test_projects_endpoints_return_503_when_database_unavailable() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    users = FakeCollection([alice])
    client = TestClient(create_app())
    oid = str(ObjectId())

    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw connection error user:secret@cluster"),
    ):
        with (
            patch("app.api.deps.get_collection", return_value=users),
            patch("app.services.project_service.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            headers = _bearer(alice, settings)
            responses = [
                client.post("/api/v1/projects", headers=headers, json=_valid_payload()),
                client.get("/api/v1/projects", headers=headers),
                client.get(f"/api/v1/projects/{oid}", headers=headers),
                client.patch(
                    f"/api/v1/projects/{oid}",
                    headers=headers,
                    json={"title": "Updated Title"},
                ),
                client.delete(f"/api/v1/projects/{oid}", headers=headers),
            ]
        for res in responses:
            assert res.status_code == 503
            assert "secret@cluster" not in res.text


def test_project_crud_integrates_with_user_dashboard() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    users = FakeCollection([alice])
    projects = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.dashboard_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        headers = _bearer(alice, settings)
        created = client.post(
            "/api/v1/projects",
            headers=headers,
            json=_valid_payload(title="LaunchPad AI"),
        )
        assert created.status_code == 201
        project_id = created.json()["id"]

        dash_1 = client.get("/api/v1/dashboard", headers=headers)
        assert dash_1.status_code == 200
        assert dash_1.json()["total_projects"] == 1
        assert dash_1.json()["projects_by_status"] == {"draft": 1}
        assert dash_1.json()["recent_projects"][0]["title"] == "LaunchPad AI"
        assert dash_1.json()["recent_activity"][0]["type"] == "project_created"

        time.sleep(0.01)
        client.patch(
            f"/api/v1/projects/{project_id}",
            headers=headers,
            json={"status": "validated"},
        )
        dash_2 = client.get("/api/v1/dashboard", headers=headers)
        assert dash_2.status_code == 200
        assert dash_2.json()["projects_by_status"] == {"validated": 1}
        assert dash_2.json()["recent_activity"][0]["type"] == "project_updated"

        client.delete(f"/api/v1/projects/{project_id}", headers=headers)
        dash_3 = client.get("/api/v1/dashboard", headers=headers)
        assert dash_3.status_code == 200
        assert dash_3.json()["total_projects"] == 0


def test_delete_project_cleans_up_owned_children_and_unlinks_conversations() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    bob = _make_user("bob@example.com", "Bob")
    alice_id = str(alice["_id"])
    bob_id = str(bob["_id"])
    now = datetime.now(UTC)

    proj_a_id = ObjectId()
    proj_other_id = ObjectId()
    users = FakeCollection([alice, bob])
    projects = FakeCollection(
        [
            {"_id": proj_a_id, "user_id": alice_id, "title": "Proj A", "status": "draft", "created_at": now, "updated_at": now},
            {"_id": proj_other_id, "user_id": alice_id, "title": "Proj Other", "status": "draft", "created_at": now, "updated_at": now},
        ]
    )
    reports = FakeCollection(
        [
            {"_id": ObjectId(), "project_id": str(proj_a_id), "user_id": alice_id, "report_type": "idea_analysis"},
            {"_id": ObjectId(), "project_id": str(proj_other_id), "user_id": alice_id, "report_type": "idea_analysis"},
            {"_id": ObjectId(), "project_id": str(proj_a_id), "user_id": bob_id, "report_type": "idea_analysis"},
        ]
    )
    milestones = FakeCollection(
        [
            {"_id": ObjectId(), "project_id": str(proj_a_id), "user_id": alice_id, "title": "M1"},
            {"_id": ObjectId(), "project_id": str(proj_other_id), "user_id": alice_id, "title": "M2"},
        ]
    )
    conversations = FakeCollection(
        [
            {"_id": ObjectId(), "user_id": alice_id, "project_id": str(proj_a_id), "title": "Conv linked to A", "messages": [{"role": "user", "content": "hi"}], "updated_at": now},
            {"_id": ObjectId(), "user_id": alice_id, "project_id": str(proj_other_id), "title": "Conv linked to Other", "messages": [], "updated_at": now},
            {"_id": ObjectId(), "user_id": bob_id, "project_id": str(proj_a_id), "title": "Bob conv", "messages": [], "updated_at": now},
        ]
    )
    client = TestClient(create_app())
    getter = _collection_getter(users, projects, reports, milestones, conversations)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        resp = client.delete(
            f"/api/v1/projects/{proj_a_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 204
    assert len(projects.docs) == 1
    assert len(reports.docs) == 2
    assert all(r["project_id"] != str(proj_a_id) or r["user_id"] == bob_id for r in reports.docs)
    assert len(milestones.docs) == 1
    assert milestones.docs[0]["project_id"] == str(proj_other_id)
    assert len(conversations.docs) == 3
    assert conversations.docs[0]["project_id"] is None
    assert conversations.docs[0]["messages"] == [{"role": "user", "content": "hi"}]
    assert conversations.docs[1]["project_id"] == str(proj_other_id)
    assert conversations.docs[2]["project_id"] == str(proj_a_id)


def test_delete_project_partial_cleanup_failure_returns_503() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", "Alice")
    proj_id = ObjectId()
    users = FakeCollection([alice])
    projects = FakeCollection([{"_id": proj_id, "user_id": str(alice["_id"]), "title": "P", "status": "draft"}])
    reports = FakeCollection([])
    client = TestClient(create_app())

    def _failing_cleanup_getter(name: str):
        if name == "users":
            return users
        if name == "projects":
            return projects
        if name == "reports":
            return reports
        raise DatabaseUnavailableError("Milestones cleanup failed.")

    with (
        patch("app.api.deps.get_collection", side_effect=_failing_cleanup_getter),
        patch("app.services.project_service.get_collection", side_effect=_failing_cleanup_getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        resp = client.delete(f"/api/v1/projects/{proj_id}", headers=_bearer(alice, settings))

    assert resp.status_code == 503


def test_openapi_includes_project_and_existing_routes() -> None:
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
        "/api/v1/projects",
        "/api/v1/projects/{project_id}",
    ):
        assert expected in paths
