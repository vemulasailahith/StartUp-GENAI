import copy
import time
from datetime import UTC, datetime, timedelta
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
from app.schemas.mentor import (
    MAX_CONVERSATION_MESSAGES,
    MAX_MENTOR_MESSAGE_LENGTH,
    MENTOR_CONTEXT_WINDOW_MESSAGES,
    CreateConversationRequest,
    MentorTopic,
    SendMessageRequest,
)
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
)

TEST_JWT_SECRET = "m" * 48
TEST_GROQ_KEY = "gsk_test_phase12_mentor_secret"


def _test_settings() -> Settings:
    return Settings(
        _env_file=None,
        ai_provider="groq",
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
        groq_api_key=TEST_GROQ_KEY,
        groq_model_id="openai/gpt-oss-20b",
        groq_base_url="https://api.groq.com/openai/v1",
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


class FakeUpdateResult:
    def __init__(self, matched_count: int) -> None:
        self.matched_count = matched_count
        self.modified_count = matched_count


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
    result: dict[str, Any] = {}
    for key in included:
        if key in doc:
            result[key] = copy.deepcopy(doc[key])
    return result


class FakeCollection:
    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs: list[dict[str, Any]] = [copy.deepcopy(d) for d in (docs or [])]

    def insert_one(self, doc: dict[str, Any]) -> FakeInsertResult:
        oid = doc.get("_id") or ObjectId()
        stored = copy.deepcopy(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return FakeInsertResult(oid)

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

    def update_one(self, query: dict[str, Any], update: dict[str, Any]) -> FakeUpdateResult:
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                if "$push" in update:
                    for field, val in update["$push"].items():
                        doc.setdefault(field, [])
                        if isinstance(val, dict) and "$each" in val:
                            doc[field].extend(copy.deepcopy(val["$each"]))
                        else:
                            doc[field].append(copy.deepcopy(val))
                if "$set" in update:
                    for field, val in update["$set"].items():
                        doc[field] = copy.deepcopy(val)
                if "$inc" in update:
                    for field, delta in update["$inc"].items():
                        doc[field] = doc.get(field, 0) + delta
                return FakeUpdateResult(1)
        return FakeUpdateResult(0)

    def delete_one(self, query: dict[str, Any]) -> FakeDeleteResult:
        for idx, doc in enumerate(self.docs):
            if all(doc.get(k) == v for k, v in query.items()):
                self.docs.pop(idx)
                return FakeDeleteResult(1)
        return FakeDeleteResult(0)


def _getter(
    users: FakeCollection,
    projects: FakeCollection,
    conversations: FakeCollection,
):
    mapping = {
        "users": users,
        "projects": projects,
        "conversations": conversations,
    }
    return lambda name: mapping[name]


def test_mentor_request_schema_validation_and_trimming() -> None:
    req = CreateConversationRequest(
        message="  What is product-market fit?  ",
        title="  PMF basics  ",
        project_id="  " + str(ObjectId()) + "  ",
        topic=MentorTopic.TERMINOLOGY,
    )
    assert req.message == "What is product-market fit?"
    assert req.title == "PMF basics"
    assert req.topic == MentorTopic.TERMINOLOGY

    with pytest.raises(ValidationError):
        CreateConversationRequest(message="   ")
    with pytest.raises(ValidationError):
        CreateConversationRequest(message="x" * (MAX_MENTOR_MESSAGE_LENGTH + 1))
    with pytest.raises(ValidationError):
        CreateConversationRequest(message="Valid", title="   ")
    with pytest.raises(ValidationError):
        CreateConversationRequest(message="Valid", project_id="   ")

    follow_up = SendMessageRequest(message="  Next steps?  ")
    assert follow_up.message == "Next steps?"
    assert follow_up.topic is None

    with pytest.raises(ValidationError):
        SendMessageRequest(message="")
    with pytest.raises(ValidationError):
        SendMessageRequest(message="a" * (MAX_MENTOR_MESSAGE_LENGTH + 1))


def test_create_general_and_project_linked_conversations_with_auto_title() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    conversations = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, conversations)

    long_opening = (
        "How should an early-stage SaaS founder design a practical 90-day validation "
        "roadmap before spending money on paid advertising campaigns?"
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.mentor_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.mentor_service.generate_mentor_reply",
            return_value=("Start with 15 problem interviews.", "openai/gpt-oss-20b"),
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        r_general = client.post(
            "/api/v1/mentor/conversations",
            headers=headers,
            json={"message": long_opening, "topic": "roadmap"},
        )
        assert r_general.status_code == 201
        gen = r_general.json()
        assert gen["project_id"] is None
        assert gen["topic"] == "roadmap"
        assert gen["message_count"] == 2
        assert gen["version"] == 1
        assert gen["model_id"] == "openai/gpt-oss-20b"
        assert gen["title"].endswith("...")
        assert len(gen["title"]) <= 80
        assert [m["role"] for m in gen["messages"]] == ["user", "assistant"]
        assert mock_ai.call_args.kwargs["project"] is None

        r_linked = client.post(
            "/api/v1/mentor/conversations",
            headers=headers,
            json={
                "message": "Which business model fits best?",
                "title": "Monetization chat",
                "project_id": project_id,
                "topic": "business_model",
            },
        )
        assert r_linked.status_code == 201
        linked = r_linked.json()
        assert linked["project_id"] == project_id
        assert linked["title"] == "Monetization chat"
        assert mock_ai.call_args.kwargs["project"].id == project_id


def test_send_message_windows_latest_12_and_persists_atomically() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    now = datetime.now(UTC)
    existing_messages = [
        {
            "role": "user" if i % 2 == 0 else "assistant",
            "content": f"msg-{i}",
            "created_at": now + timedelta(seconds=i),
        }
        for i in range(16)
    ]
    conv_doc = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": None,
        "title": "Long thread",
        "topic": "general",
        "messages": existing_messages,
        "message_count": 16,
        "last_message_preview": "msg-15",
        "model_id": "openai/gpt-oss-20b",
        "version": 8,
        "created_at": now,
        "updated_at": now,
    }
    conv_id = str(conv_doc["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([])
    conversations = FakeCollection([conv_doc])
    client = TestClient(create_app())
    getter = _getter(users, projects, conversations)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.mentor_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.mentor_service.generate_mentor_reply",
            return_value=("Follow-up advice.", "openai/gpt-oss-20b"),
        ) as mock_ai,
    ):
        resp = client.post(
            f"/api/v1/mentor/conversations/{conv_id}/messages",
            headers=_bearer(alice, settings),
            json={"message": "What about pricing?", "topic": "business_model"},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["conversation_id"] == conv_id
    assert body["message_count"] == 18
    assert body["version"] == 9
    assert body["user_message"]["content"] == "What about pricing?"
    assert body["assistant_message"]["content"] == "Follow-up advice."

    sent_history = mock_ai.call_args.kwargs["history"]
    assert len(sent_history) == MENTOR_CONTEXT_WINDOW_MESSAGES
    assert [m["content"] for m in sent_history] == [f"msg-{i}" for i in range(4, 16)]

    # All 18 messages preserved in MongoDB (no silent truncation)
    stored = conversations.docs[0]
    assert len(stored["messages"]) == 18
    assert stored["messages"][0]["content"] == "msg-0"
    assert stored["messages"][-2]["content"] == "What about pricing?"
    assert stored["messages"][-1]["content"] == "Follow-up advice."
    assert stored["topic"] == "business_model"


def test_send_message_enforces_100_message_cap_and_conflict_409() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    now = datetime.now(UTC)

    full_conv = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": None,
        "title": "At cap",
        "topic": None,
        "messages": [
            {"role": "user" if i % 2 == 0 else "assistant", "content": f"m{i}", "created_at": now}
            for i in range(MAX_CONVERSATION_MESSAGES)
        ],
        "message_count": MAX_CONVERSATION_MESSAGES,
        "last_message_preview": "last",
        "model_id": "openai/gpt-oss-20b",
        "version": 50,
        "created_at": now,
        "updated_at": now,
    }
    race_conv = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": None,
        "title": "Race thread",
        "topic": None,
        "messages": [
            {"role": "user", "content": "hi", "created_at": now},
            {"role": "assistant", "content": "hello", "created_at": now},
        ],
        "message_count": 2,
        "last_message_preview": "hello",
        "model_id": "openai/gpt-oss-20b",
        "version": 1,
        "created_at": now,
        "updated_at": now,
    }
    users = FakeCollection([alice])
    projects = FakeCollection([])
    conversations = FakeCollection([full_conv, race_conv])
    client = TestClient(create_app())
    getter = _getter(users, projects, conversations)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.mentor_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.mentor_service.generate_mentor_reply") as mock_ai,
    ):
        headers = _bearer(alice, settings)
        capped = client.post(
            f"/api/v1/mentor/conversations/{full_conv['_id']}/messages",
            headers=headers,
            json={"message": "One more?"},
        )
        assert capped.status_code == 409
        mock_ai.assert_not_called()

        # Simulate concurrent writer bumping version during AI call
        def _simulate_concurrent_write(**kwargs):
            conversations.docs[1]["version"] += 1
            conversations.docs[1]["message_count"] += 2
            conversations.docs[1]["messages"].extend(
                [
                    {"role": "user", "content": "other", "created_at": now},
                    {"role": "assistant", "content": "other-reply", "created_at": now},
                ]
            )
            return "My reply", "openai/gpt-oss-20b"

        mock_ai.side_effect = _simulate_concurrent_write
        conflict = client.post(
            f"/api/v1/mentor/conversations/{race_conv['_id']}/messages",
            headers=headers,
            json={"message": "Concurrent question"},
        )
        assert conflict.status_code == 409
        # Conflicting request must NOT overwrite or append over the concurrent writer
        assert len(conversations.docs[1]["messages"]) == 4
        assert conversations.docs[1]["messages"][-1]["content"] == "other-reply"


def test_list_get_delete_conversations_pagination_and_filter() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    proj_a = _make_project(str(alice["_id"]), "Proj A")
    proj_b = _make_project(str(alice["_id"]), "Proj B")
    now = datetime.now(UTC)

    c1 = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": str(proj_a["_id"]),
        "title": "Oldest A",
        "topic": None,
        "messages": [{"role": "user", "content": "u1", "created_at": now}],
        "message_count": 1,
        "last_message_preview": "u1",
        "model_id": "openai/gpt-oss-20b",
        "version": 1,
        "created_at": now - timedelta(minutes=30),
        "updated_at": now - timedelta(minutes=30),
    }
    c2 = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": str(proj_b["_id"]),
        "title": "Middle B",
        "topic": "funding",
        "messages": [{"role": "user", "content": "u2", "created_at": now}],
        "message_count": 1,
        "last_message_preview": "u2",
        "model_id": "openai/gpt-oss-20b",
        "version": 1,
        "created_at": now - timedelta(minutes=15),
        "updated_at": now - timedelta(minutes=15),
    }
    c3 = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": str(proj_a["_id"]),
        "title": "Newest A",
        "topic": "roadmap",
        "messages": [
            {"role": "user", "content": "u3", "created_at": now},
            {"role": "assistant", "content": "a3", "created_at": now},
        ],
        "message_count": 2,
        "last_message_preview": "a3",
        "model_id": "openai/gpt-oss-20b",
        "version": 1,
        "created_at": now,
        "updated_at": now,
    }
    users = FakeCollection([alice])
    projects = FakeCollection([proj_a, proj_b])
    conversations = FakeCollection([c1, c2, c3])
    client = TestClient(create_app())
    getter = _getter(users, projects, conversations)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.mentor_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        headers = _bearer(alice, settings)
        page1 = client.get("/api/v1/mentor/conversations?page=1&limit=2", headers=headers)
        assert page1.status_code == 200
        body1 = page1.json()
        assert body1["total"] == 3
        assert body1["total_pages"] == 2
        assert [i["title"] for i in body1["items"]] == ["Newest A", "Middle B"]
        assert "messages" not in body1["items"][0]

        filtered = client.get(
            f"/api/v1/mentor/conversations?project_id={proj_a['_id']}",
            headers=headers,
        )
        assert filtered.status_code == 200
        assert [i["title"] for i in filtered.json()["items"]] == ["Newest A", "Oldest A"]

        assert (
            client.get("/api/v1/mentor/conversations?project_id=not-an-id", headers=headers).status_code
            == 400
        )

        detail = client.get(f"/api/v1/mentor/conversations/{c3['_id']}", headers=headers)
        assert detail.status_code == 200
        assert [m["content"] for m in detail.json()["messages"]] == ["u3", "a3"]

        deleted = client.delete(f"/api/v1/mentor/conversations/{c3['_id']}", headers=headers)
        assert deleted.status_code == 204
        assert client.delete(f"/api/v1/mentor/conversations/{c3['_id']}", headers=headers).status_code == 404
        assert client.get(f"/api/v1/mentor/conversations/{c3['_id']}", headers=headers).status_code == 404


def test_mentor_enforces_ownership_for_users_and_admins() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", Role.USER)
    bob = _make_user("bob@example.com", Role.USER)
    admin = _make_user("admin@example.com", Role.ADMIN)
    alice_project = _make_project(str(alice["_id"]))
    now = datetime.now(UTC)
    alice_conv = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": str(alice_project["_id"]),
        "title": "Private",
        "topic": None,
        "messages": [{"role": "user", "content": "secret", "created_at": now}],
        "message_count": 1,
        "last_message_preview": "secret",
        "model_id": "openai/gpt-oss-20b",
        "version": 1,
        "created_at": now,
        "updated_at": now,
    }
    users = FakeCollection([alice, bob, admin])
    projects = FakeCollection([alice_project])
    conversations = FakeCollection([alice_conv])
    client = TestClient(create_app())
    getter = _getter(users, projects, conversations)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.mentor_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.mentor_service.generate_mentor_reply") as mock_ai,
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            # Cannot link a conversation to Alice's project
            assert (
                client.post(
                    "/api/v1/mentor/conversations",
                    headers=headers,
                    json={"message": "Sneaky", "project_id": str(alice_project["_id"])},
                ).status_code
                == 404
            )
            assert client.get(f"/api/v1/mentor/conversations/{alice_conv['_id']}", headers=headers).status_code == 404
            assert (
                client.post(
                    f"/api/v1/mentor/conversations/{alice_conv['_id']}/messages",
                    headers=headers,
                    json={"message": "Hijack"},
                ).status_code
                == 404
            )
            assert client.delete(f"/api/v1/mentor/conversations/{alice_conv['_id']}", headers=headers).status_code == 404
        mock_ai.assert_not_called()

        # Invalid ObjectId & unauthenticated checks
        assert client.get("/api/v1/mentor/conversations/bad-id", headers=_bearer(alice, settings)).status_code == 400
        assert client.post("/api/v1/mentor/conversations", json={"message": "hi"}).status_code == 401
        assert client.get("/api/v1/mentor/conversations").status_code == 401
        assert client.delete(f"/api/v1/mentor/conversations/{alice_conv['_id']}").status_code == 401


@pytest.mark.parametrize(
    ("exc", "expected_status"),
    [
        (AIConfigurationError("AI service is not configured."), 503),
        (AIAuthenticationError("AI provider authentication failed."), 503),
        (AIBillingError("AI provider credits exhausted or billing required."), 402),
        (AIRateLimitError("AI provider rate limit exceeded."), 429),
        (AITimeoutError("AI provider request timed out."), 504),
        (AIUpstreamError("AI provider request failed."), 502),
        (AIMalformedResponseError("AI response was empty."), 502),
    ],
)
def test_mentor_maps_ai_errors_without_saving_orphaned_messages(
    exc: Exception, expected_status: int
) -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    now = datetime.now(UTC)
    existing = {
        "_id": ObjectId(),
        "user_id": str(alice["_id"]),
        "project_id": None,
        "title": "Existing",
        "topic": None,
        "messages": [
            {"role": "user", "content": "q1", "created_at": now},
            {"role": "assistant", "content": "a1", "created_at": now},
        ],
        "message_count": 2,
        "last_message_preview": "a1",
        "model_id": "openai/gpt-oss-20b",
        "version": 1,
        "created_at": now,
        "updated_at": now,
    }
    users = FakeCollection([alice])
    projects = FakeCollection([])
    conversations = FakeCollection([existing])
    client = TestClient(create_app())
    getter = _getter(users, projects, conversations)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.mentor_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.mentor_service.generate_mentor_reply", side_effect=exc),
    ):
        headers = _bearer(alice, settings)
        r_create = client.post(
            "/api/v1/mentor/conversations",
            headers=headers,
            json={"message": "Will fail"},
        )
        assert r_create.status_code == expected_status
        assert TEST_GROQ_KEY not in r_create.text
        assert len(conversations.docs) == 1

        r_append = client.post(
            f"/api/v1/mentor/conversations/{existing['_id']}/messages",
            headers=headers,
            json={"message": "Will fail too"},
        )
        assert r_append.status_code == expected_status
        assert TEST_GROQ_KEY not in r_append.text
        assert len(conversations.docs[0]["messages"]) == 2
        assert conversations.docs[0]["version"] == 1


def test_mentor_returns_503_when_database_unavailable() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    users = FakeCollection([alice])
    client = TestClient(create_app())
    conv_id = str(ObjectId())

    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw db error secret@cluster"),
    ):
        with (
            patch("app.api.deps.get_collection", return_value=users),
            patch("app.services.mentor_service.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            headers = _bearer(alice, settings)
            assert client.get("/api/v1/mentor/conversations", headers=headers).status_code == 503
            assert client.get(f"/api/v1/mentor/conversations/{conv_id}", headers=headers).status_code == 503
            assert (
                client.post(
                    f"/api/v1/mentor/conversations/{conv_id}/messages",
                    headers=headers,
                    json={"message": "hi"},
                ).status_code
                == 503
            )
            assert client.delete(f"/api/v1/mentor/conversations/{conv_id}", headers=headers).status_code == 503


def test_openapi_includes_all_five_mentor_endpoints() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert set(paths["/api/v1/mentor/conversations"].keys()) >= {"post", "get"}
    assert set(paths["/api/v1/mentor/conversations/{conversation_id}"].keys()) >= {"get", "delete"}
    assert "post" in paths["/api/v1/mentor/conversations/{conversation_id}/messages"]
