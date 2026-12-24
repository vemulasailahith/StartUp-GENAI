import copy
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.auth import Role

TEST_JWT_SECRET = "r" * 48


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


def _make_report(
    project_id: str,
    owner_id: str,
    report_type: str,
    *,
    created_at: datetime,
    model_id: str = "openai/gpt-oss-20b",
    search_provider: str | None = None,
    search_query: str | None = None,
    analysis: dict[str, Any] | None = None,
) -> dict[str, Any]:
    doc: dict[str, Any] = {
        "_id": ObjectId(),
        "project_id": project_id,
        "user_id": owner_id,
        "report_type": report_type,
        "model_id": model_id,
        "analysis": analysis if analysis is not None else {"summary": f"{report_type} body"},
        "created_at": created_at,
        "updated_at": created_at,
    }
    if search_provider is not None:
        doc["search_provider"] = search_provider
    if search_query is not None:
        doc["search_query"] = search_query
    return doc


def _bearer(user_doc: dict[str, Any], settings: Settings) -> dict[str, str]:
    with patch("app.core.security.get_settings", return_value=settings):
        token, _ = create_access_token(
            subject=str(user_doc["_id"]),
            role=user_doc["role"],
        )
    return {"Authorization": f"Bearer {token}"}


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

    def skip(self, count: int) -> "FakeCursor":
        self._docs = self._docs[count:]
        return self

    def limit(self, count: int) -> "FakeCursor":
        self._docs = self._docs[:count]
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

    def count_documents(self, query: dict[str, Any]) -> int:
        return sum(
            1 for doc in self.docs if all(doc.get(k) == v for k, v in query.items())
        )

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

    def delete_one(self, query: dict[str, Any]) -> FakeDeleteResult:
        for idx, doc in enumerate(self.docs):
            if all(doc.get(k) == v for k, v in query.items()):
                self.docs.pop(idx)
                return FakeDeleteResult(1)
        return FakeDeleteResult(0)


def _getter(users: FakeCollection, projects: FakeCollection, reports: FakeCollection):
    mapping = {"users": users, "projects": projects, "reports": reports}
    return lambda name: mapping[name]


def test_list_reports_filtering_pagination_and_empty_list() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    proj_a = _make_project(str(alice["_id"]), "Proj A")
    proj_empty = _make_project(str(alice["_id"]), "Empty Proj")
    now = datetime.now(UTC)

    r1 = _make_report(
        str(proj_a["_id"]),
        str(alice["_id"]),
        "idea_analysis",
        created_at=now - timedelta(minutes=30),
    )
    r2 = _make_report(
        str(proj_a["_id"]),
        str(alice["_id"]),
        "market_research",
        created_at=now - timedelta(minutes=15),
        search_provider="tavily",
        search_query="india cleantech",
    )
    r3 = _make_report(
        str(proj_a["_id"]),
        str(alice["_id"]),
        "business_plan",
        created_at=now,
    )
    users = FakeCollection([alice])
    projects = FakeCollection([proj_a, proj_empty])
    reports = FakeCollection([r1, r2, r3])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.report_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        headers = _bearer(alice, settings)
        # Empty list
        empty = client.get(f"/api/v1/reports/project/{proj_empty['_id']}", headers=headers)
        assert empty.status_code == 200
        assert empty.json() == {
            "items": [],
            "total": 0,
            "page": 1,
            "limit": 10,
            "total_pages": 0,
        }

        # Pagination + newest first + summary omits full analysis body
        page1 = client.get(
            f"/api/v1/reports/project/{proj_a['_id']}?page=1&limit=2",
            headers=headers,
        )
        assert page1.status_code == 200
        b1 = page1.json()
        assert b1["total"] == 3
        assert b1["total_pages"] == 2
        assert [item["id"] for item in b1["items"]] == [str(r3["_id"]), str(r2["_id"])]
        assert "analysis" not in b1["items"][0]
        assert "search_query" not in b1["items"][1]
        assert b1["items"][1]["search_provider"] == "tavily"

        page2 = client.get(
            f"/api/v1/reports/project/{proj_a['_id']}?page=2&limit=2",
            headers=headers,
        )
        assert page2.status_code == 200
        assert [item["id"] for item in page2.json()["items"]] == [str(r1["_id"])]

        # Filter by report_type
        filtered = client.get(
            f"/api/v1/reports/project/{proj_a['_id']}?report_type=market_research",
            headers=headers,
        )
        assert filtered.status_code == 200
        assert filtered.json()["total"] == 1
        assert filtered.json()["items"][0]["id"] == str(r2["_id"])

        # Invalid report_type rejected
        bad_filter = client.get(
            f"/api/v1/reports/project/{proj_a['_id']}?report_type=invalid_type",
            headers=headers,
        )
        assert bad_filter.status_code == 422


def test_get_and_delete_report_preserves_other_reports_and_project() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    proj = _make_project(str(alice["_id"]))
    now = datetime.now(UTC)
    fin_report = _make_report(
        str(proj["_id"]),
        str(alice["_id"]),
        "financial_plan",
        created_at=now - timedelta(minutes=10),
        model_id="deterministic-python",
        analysis={"currency": "INR", "calculations": {"monthly_revenue": 5000.0}},
    )
    bp_report = _make_report(
        str(proj["_id"]),
        str(alice["_id"]),
        "business_plan",
        created_at=now,
        analysis={"sections": {"executive_summary": "Complete saved plan."}},
    )
    users = FakeCollection([alice])
    projects = FakeCollection([proj])
    reports = FakeCollection([fin_report, bp_report])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.report_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        headers = _bearer(alice, settings)
        detail = client.get(f"/api/v1/reports/{bp_report['_id']}", headers=headers)
        assert detail.status_code == 200
        body = detail.json()
        assert body["id"] == str(bp_report["_id"])
        assert body["project_id"] == str(proj["_id"])
        assert body["report_type"] == "business_plan"
        assert body["analysis"]["sections"]["executive_summary"] == "Complete saved plan."
        assert "_id" not in body

        deleted = client.delete(f"/api/v1/reports/{bp_report['_id']}", headers=headers)
        assert deleted.status_code == 204
        # Repeated delete returns 404
        assert client.delete(f"/api/v1/reports/{bp_report['_id']}", headers=headers).status_code == 404
        assert client.get(f"/api/v1/reports/{bp_report['_id']}", headers=headers).status_code == 404

    # Project and upstream financial report remain completely untouched
    assert len(projects.docs) == 1
    assert projects.docs[0]["_id"] == proj["_id"]
    assert len(reports.docs) == 1
    assert reports.docs[0]["_id"] == fin_report["_id"]


def test_reports_enforce_ownership_for_users_and_admins() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", Role.USER)
    bob = _make_user("bob@example.com", Role.USER)
    admin = _make_user("admin@example.com", Role.ADMIN)
    proj = _make_project(str(alice["_id"]))
    rep = _make_report(
        str(proj["_id"]),
        str(alice["_id"]),
        "idea_analysis",
        created_at=datetime.now(UTC),
    )
    users = FakeCollection([alice, bob, admin])
    projects = FakeCollection([proj])
    reports = FakeCollection([rep])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.report_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            assert client.get(f"/api/v1/reports/project/{proj['_id']}", headers=headers).status_code == 404
            assert client.get(f"/api/v1/reports/{rep['_id']}", headers=headers).status_code == 404
            assert client.delete(f"/api/v1/reports/{rep['_id']}", headers=headers).status_code == 404

        alice_headers = _bearer(alice, settings)
        assert client.get("/api/v1/reports/project/bad-id", headers=alice_headers).status_code == 400
        assert client.get("/api/v1/reports/bad-id", headers=alice_headers).status_code == 400
        assert client.delete("/api/v1/reports/bad-id", headers=alice_headers).status_code == 400

        assert client.get(f"/api/v1/reports/project/{proj['_id']}").status_code == 401
        assert client.get(f"/api/v1/reports/{rep['_id']}").status_code == 401
        assert client.delete(f"/api/v1/reports/{rep['_id']}").status_code == 401

    assert len(reports.docs) == 1


def test_reports_return_503_when_database_unavailable() -> None:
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
            patch("app.services.report_service.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            headers = _bearer(alice, settings)
            assert client.get(f"/api/v1/reports/project/{some_id}", headers=headers).status_code == 503
            assert client.get(f"/api/v1/reports/{some_id}", headers=headers).status_code == 503
            assert client.delete(f"/api/v1/reports/{some_id}", headers=headers).status_code == 503


def test_openapi_includes_report_management_routes() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert "get" in paths["/api/v1/reports/project/{project_id}"]
    assert set(paths["/api/v1/reports/{report_id}"].keys()) >= {"get", "delete"}
