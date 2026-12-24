import copy
import time
from datetime import UTC, datetime, timedelta, timezone
from typing import Any
from unittest.mock import patch

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pydantic import ValidationError
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.auth import Role
from app.schemas.milestone import (
    MilestoneCreateRequest,
    MilestonePriority,
    MilestoneStatus,
    MilestoneUpdateRequest,
)

TEST_JWT_SECRET = "s" * 48


def _test_settings() -> Settings:
    return Settings(
        _env_file=None,
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
    )


def _make_user(email: str, role: Role = Role.USER) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "email": email,
        "full_name": "Test User",
        "hashed_password": hash_password("StrongPassword123!"),
        "role": role.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }


def _make_project(owner_id: str, title: str = "EcoCart AI") -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "user_id": owner_id,
        "title": title,
        "description": "AI grocery planning assistant reducing household food waste.",
        "industry": "CleanTech",
        "target_location": "India",
        "target_customers": "Urban households",
        "initial_budget": 50000.0,
        "currency": "INR",
        "status": "draft",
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

            def _key(doc: dict[str, Any], f: str = field):
                val = doc.get(f)
                if isinstance(val, datetime):
                    ts = val.replace(tzinfo=UTC) if val.tzinfo is None else val
                    return (1, ts.timestamp())
                return (1, str(val or ""))

            self._docs.sort(key=_key, reverse=reverse)
        return self

    def __iter__(self):
        return iter(self._docs)


def _apply_projection(
    doc: dict[str, Any], projection: dict[str, int] | None
) -> dict[str, Any]:
    if not projection:
        return copy.deepcopy(doc)
    included = {k for k, v in projection.items() if v}
    return {k: copy.deepcopy(doc[k]) for k in included if k in doc}


class FakeCollection:
    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs: list[dict[str, Any]] = [copy.deepcopy(d) for d in (docs or [])]

    def insert_one(self, doc: dict[str, Any]) -> FakeInsertResult:
        oid = doc.get("_id") or ObjectId()
        stored = copy.deepcopy(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return FakeInsertResult(oid)

    def find_one(self, query: dict[str, Any], projection=None):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return _apply_projection(doc, projection)
        return None

    def find(self, query: dict[str, Any], projection=None):
        matched = [
            _apply_projection(doc, projection)
            for doc in self.docs
            if all(doc.get(k) == v for k, v in query.items())
        ]
        return FakeCursor(matched)

    def find_one_and_update(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
        projection=None,
        return_document=None,
    ):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                if "$set" in update:
                    for field, val in update["$set"].items():
                        doc[field] = copy.deepcopy(val)
                return _apply_projection(doc, projection)
        return None

    def delete_one(self, query: dict[str, Any]) -> FakeDeleteResult:
        for idx, doc in enumerate(self.docs):
            if all(doc.get(k) == v for k, v in query.items()):
                self.docs.pop(idx)
                return FakeDeleteResult(1)
        return FakeDeleteResult(0)


def _getter(users: FakeCollection, projects: FakeCollection, milestones: FakeCollection):
    mapping = {"users": users, "projects": projects, "milestones": milestones}
    return lambda name: mapping[name]


def test_milestone_schema_validation_and_utc_normalization() -> None:
    ist = timezone(timedelta(hours=5, minutes=30))
    req = MilestoneCreateRequest(
        title="  Launch beta  ",
        description="  Invite 20 households  ",
        status=MilestoneStatus.IN_PROGRESS,
        priority=MilestonePriority.HIGH,
        due_date=datetime(2027, 1, 15, 17, 30, tzinfo=ist),
    )
    assert req.title == "Launch beta"
    assert req.description == "Invite 20 households"
    assert req.due_date == datetime(2027, 1, 15, 12, 0, tzinfo=UTC)

    # Naive datetime normalized to UTC
    naive_req = MilestoneCreateRequest(
        title="Draft deck",
        due_date=datetime(2027, 2, 1, 9, 0),
    )
    assert naive_req.due_date == datetime(2027, 2, 1, 9, 0, tzinfo=UTC)

    with pytest.raises(ValidationError):
        MilestoneCreateRequest(title=" ")
    with pytest.raises(ValidationError):
        MilestoneCreateRequest(title="a")
    with pytest.raises(ValidationError):
        MilestoneCreateRequest(title="Valid", description="x" * 2001)
    with pytest.raises(ValidationError):
        MilestoneUpdateRequest()
    with pytest.raises(ValidationError):
        MilestoneUpdateRequest(title=None)
    with pytest.raises(ValidationError):
        MilestoneUpdateRequest(status=None)

    # Explicit due_date=None is permitted so users can clear due dates
    clear_due = MilestoneUpdateRequest(due_date=None)
    assert "due_date" in clear_due.model_fields_set
    assert clear_due.due_date is None


def test_milestone_crud_lifecycle_filtering_and_progress() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    milestones = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, milestones)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.milestone_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        headers = _bearer(alice, settings)
        # Empty progress
        empty = client.get(f"/api/v1/milestones/{project_id}", headers=headers)
        assert empty.status_code == 200
        assert empty.json()["items"] == []
        assert empty.json()["progress"] == {
            "total": 0,
            "completed": 0,
            "in_progress": 0,
            "pending": 0,
            "blocked": 0,
            "completion_percent": 0.0,
        }

        # Create 3 milestones (ignoring spoofed ownership fields)
        m1 = client.post(
            f"/api/v1/milestones/{project_id}",
            headers=headers,
            json={
                "title": "Customer interviews",
                "description": "Talk to 20 families",
                "status": "completed",
                "priority": "high",
                "due_date": "2027-01-10T10:00:00Z",
                "user_id": "attacker",
                "project_id": "fake",
            },
        )
        m2 = client.post(
            f"/api/v1/milestones/{project_id}",
            headers=headers,
            json={"title": "Build MVP", "status": "in_progress", "priority": "medium"},
        )
        m3 = client.post(
            f"/api/v1/milestones/{project_id}",
            headers=headers,
            json={"title": "Pilot launch", "status": "blocked", "priority": "low"},
        )
        assert m1.status_code == 201 and m2.status_code == 201 and m3.status_code == 201
        assert m1.json()["user_id"] == str(alice["_id"])
        assert m1.json()["project_id"] == project_id

        # Filtered list returns only matching items, but progress reflects ALL 3 milestones
        filtered = client.get(
            f"/api/v1/milestones/{project_id}?status=completed",
            headers=headers,
        )
        assert filtered.status_code == 200
        assert len(filtered.json()["items"]) == 1
        assert filtered.json()["items"][0]["id"] == m1.json()["id"]
        assert filtered.json()["progress"] == {
            "total": 3,
            "completed": 1,
            "in_progress": 1,
            "pending": 0,
            "blocked": 1,
            "completion_percent": 33.33,
        }

        # Partial update & clearing due_date
        old_updated_at = m1.json()["updated_at"]
        time.sleep(0.01)
        cleared = client.patch(
            f"/api/v1/milestones/{m1.json()['id']}",
            headers=headers,
            json={"due_date": None},
        )
        assert cleared.status_code == 200
        assert cleared.json()["due_date"] is None
        assert cleared.json()["title"] == "Customer interviews"
        assert cleared.json()["updated_at"] != old_updated_at

        # Complete remaining milestones -> 100.0%
        assert client.patch(
            f"/api/v1/milestones/{m2.json()['id']}",
            headers=headers,
            json={"status": "completed"},
        ).status_code == 200
        assert client.patch(
            f"/api/v1/milestones/{m3.json()['id']}",
            headers=headers,
            json={"status": "completed"},
        ).status_code == 200
        done = client.get(f"/api/v1/milestones/{project_id}", headers=headers)
        assert done.json()["progress"]["completion_percent"] == 100.0

        # Invalid payloads rejected with 422
        assert client.post(
            f"/api/v1/milestones/{project_id}",
            headers=headers,
            json={"title": "Bad", "status": "unknown"},
        ).status_code == 422
        assert client.post(
            f"/api/v1/milestones/{project_id}",
            headers=headers,
            json={"title": "Bad", "priority": "urgent"},
        ).status_code == 422
        assert client.post(
            f"/api/v1/milestones/{project_id}",
            headers=headers,
            json={"title": "Bad date", "due_date": "not-a-date"},
        ).status_code == 422
        assert client.patch(
            f"/api/v1/milestones/{m1.json()['id']}",
            headers=headers,
            json={},
        ).status_code == 422

        # Delete single milestone; project & sibling milestones remain intact
        deleted = client.delete(f"/api/v1/milestones/{m3.json()['id']}", headers=headers)
        assert deleted.status_code == 204
        assert client.delete(f"/api/v1/milestones/{m3.json()['id']}", headers=headers).status_code == 404
        assert len(projects.docs) == 1
        assert len(milestones.docs) == 2


def test_milestones_enforce_ownership_for_users_and_admins() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", Role.USER)
    bob = _make_user("bob@example.com", Role.USER)
    admin = _make_user("admin@example.com", Role.ADMIN)
    proj = _make_project(str(alice["_id"]))
    now = datetime.now(UTC)
    ms_doc = {
        "_id": ObjectId(),
        "project_id": str(proj["_id"]),
        "user_id": str(alice["_id"]),
        "title": "Private milestone",
        "description": "",
        "status": "pending",
        "priority": "medium",
        "due_date": None,
        "created_at": now,
        "updated_at": now,
    }
    users = FakeCollection([alice, bob, admin])
    projects = FakeCollection([proj])
    milestones = FakeCollection([ms_doc])
    client = TestClient(create_app())
    getter = _getter(users, projects, milestones)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.milestone_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            assert (
                client.post(
                    f"/api/v1/milestones/{proj['_id']}",
                    headers=headers,
                    json={"title": "Sneaky"},
                ).status_code
                == 404
            )
            assert client.get(f"/api/v1/milestones/{proj['_id']}", headers=headers).status_code == 404
            assert (
                client.patch(
                    f"/api/v1/milestones/{ms_doc['_id']}",
                    headers=headers,
                    json={"status": "completed"},
                ).status_code
                == 404
            )
            assert client.delete(f"/api/v1/milestones/{ms_doc['_id']}", headers=headers).status_code == 404

        alice_headers = _bearer(alice, settings)
        assert (
            client.post("/api/v1/milestones/bad-id", headers=alice_headers, json={"title": "Valid"}).status_code
            == 400
        )
        assert client.get("/api/v1/milestones/bad-id", headers=alice_headers).status_code == 400
        assert (
            client.patch("/api/v1/milestones/bad-id", headers=alice_headers, json={"status": "completed"}).status_code
            == 400
        )
        assert client.delete("/api/v1/milestones/bad-id", headers=alice_headers).status_code == 400

        assert client.post(f"/api/v1/milestones/{proj['_id']}", json={"title": "Valid"}).status_code == 401
        assert client.get(f"/api/v1/milestones/{proj['_id']}").status_code == 401
        assert client.patch(f"/api/v1/milestones/{ms_doc['_id']}", json={"status": "completed"}).status_code == 401
        assert client.delete(f"/api/v1/milestones/{ms_doc['_id']}").status_code == 401

    assert len(milestones.docs) == 1


def test_milestones_return_503_when_database_unavailable() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    users = FakeCollection([alice])
    client = TestClient(create_app())
    some_id = str(ObjectId())

    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw db error secret@cluster"),
    ):
        with (
            patch("app.api.deps.get_collection", return_value=users),
            patch("app.services.project_service.get_collection", side_effect=error),
            patch("app.services.milestone_service.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            headers = _bearer(alice, settings)
            assert (
                client.post(f"/api/v1/milestones/{some_id}", headers=headers, json={"title": "Valid"}).status_code
                == 503
            )
            assert client.get(f"/api/v1/milestones/{some_id}", headers=headers).status_code == 503
            assert (
                client.patch(f"/api/v1/milestones/{some_id}", headers=headers, json={"status": "completed"}).status_code
                == 503
            )
            assert client.delete(f"/api/v1/milestones/{some_id}", headers=headers).status_code == 503


def test_openapi_includes_milestone_routes() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert set(paths["/api/v1/milestones/{project_id}"].keys()) >= {"post", "get"}
    assert set(paths["/api/v1/milestones/{milestone_id}"].keys()) >= {"patch", "delete"}
