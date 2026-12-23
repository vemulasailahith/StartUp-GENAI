import json
from datetime import UTC, datetime
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.main import create_app
from app.schemas.analysis import IdeaAnalysisContent
from app.schemas.auth import Role
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIRateLimitError,
    AIService,
    AITimeoutError,
)

TEST_JWT_SECRET = "g" * 48
TEST_GROQ_KEY = "gsk_test_groq_secret_token_123456"


def _valid_analysis_dict() -> dict[str, Any]:
    return {
        "executive_summary": "A focused AI tool helping urban households cut food waste.",
        "problem_statement": "Households lose money from poor meal planning.",
        "proposed_solution": "Automated grocery list optimization using pantry cues.",
        "target_audience": "Urban families and working professionals.",
        "value_proposition": "Saves time and reduces weekly grocery waste.",
        "strengths": ["Clear consumer pain point"],
        "risks_and_challenges": ["Habit retention"],
        "key_assumptions": ["Users log pantry items weekly"],
        "recommended_next_steps": ["Interview 20 target households"],
        "feasibility_score": 76,
    }


def _groq_settings(**overrides) -> Settings:
    defaults = {
        "ai_provider": "groq",
        "jwt_secret_key": TEST_JWT_SECRET,
        "jwt_algorithm": "HS256",
        "access_token_expire_minutes": 60,
        "mongodb_uri": "",
        "mongodb_database": "startupgen_ai",
        "groq_api_key": TEST_GROQ_KEY,
        "groq_model_id": "llama-3.3-70b-versatile",
        "groq_base_url": "https://api.groq.com/openai/v1",
        "ai_timeout_seconds": 30.0,
        "ai_max_retries": 1,
        "ai_max_tokens": 1200,
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _mock_response(status_code: int, payload: Any) -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = status_code
    resp.json.return_value = payload
    return resp


def test_default_ai_provider_is_groq() -> None:
    settings = Settings(
        _env_file=None,
        groq_api_key=TEST_GROQ_KEY,
    )
    assert settings.ai_provider == "groq"
    assert settings.groq_base_url == "https://api.groq.com/openai/v1"


@pytest.mark.parametrize(
    "bad_override",
    [
        {"groq_api_key": ""},
        {"groq_api_key": "   "},
        {"groq_api_key": "your-groq-api-key"},
        {"groq_api_key": "gsk_xxx"},
        {"groq_model_id": ""},
        {"groq_base_url": "ftp://invalid"},
    ],
)
def test_groq_rejects_invalid_config(bad_override: dict[str, Any]) -> None:
    settings = _groq_settings(**bad_override)
    service = AIService()
    with patch("app.services.ai_service.get_settings", return_value=settings):
        with pytest.raises(AIConfigurationError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )


def test_groq_calls_openai_compatible_endpoint_with_bearer_auth() -> None:
    settings = _groq_settings()
    service = AIService()
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200,
        {
            "choices": [
                {
                    "message": {
                        "content": f"```json\n{json.dumps(_valid_analysis_dict())}\n```"
                    }
                }
            ]
        },
    )
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        result, model_id = service.generate_structured_json(
            system_prompt="sys",
            user_prompt="user",
            schema=IdeaAnalysisContent,
        )

    assert result.feasibility_score == 76
    assert model_id == "llama-3.3-70b-versatile"
    call_args = mock_client.post.call_args
    assert call_args.args[0] == "https://api.groq.com/openai/v1/chat/completions"
    assert call_args.kwargs["headers"]["Authorization"] == f"Bearer {TEST_GROQ_KEY}"
    assert call_args.kwargs["json"]["model"] == "llama-3.3-70b-versatile"
    assert call_args.kwargs["json"]["max_tokens"] == 1200


def test_groq_maps_auth_billing_rate_limit_and_timeout_safely() -> None:
    settings = _groq_settings(ai_max_retries=1)
    service = AIService()
    mock_client = MagicMock()
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
        patch("app.services.ai_service.time.sleep"),
    ):
        mock_client.post.return_value = _mock_response(401, {})
        with pytest.raises(AIAuthenticationError) as exc_info:
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )
        assert TEST_GROQ_KEY not in str(exc_info.value)

        mock_client.post.return_value = _mock_response(402, {})
        with pytest.raises(AIBillingError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )

        mock_client.post.return_value = _mock_response(429, {})
        with pytest.raises(AIRateLimitError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )

        mock_client.post.side_effect = httpx.ReadTimeout("timeout")
        with pytest.raises(AITimeoutError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )


def test_ollama_local_provider_omits_authorization_header() -> None:
    settings = Settings(
        _env_file=None,
        ai_provider="ollama",
        ollama_base_url="http://localhost:11434/v1",
        ollama_model_id="qwen3:8b",
    )
    service = AIService()
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200,
        {
            "choices": [
                {"message": {"content": json.dumps(_valid_analysis_dict())}}
            ]
        },
    )
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        result, model_id = service.generate_structured_json(
            system_prompt="sys",
            user_prompt="user",
            schema=IdeaAnalysisContent,
        )

    assert result.feasibility_score == 76
    assert model_id == "qwen3:8b"
    call_args = mock_client.post.call_args
    assert call_args.args[0] == "http://localhost:11434/v1/chat/completions"
    assert "Authorization" not in call_args.kwargs["headers"]


def test_analysis_endpoint_persists_groq_model_id() -> None:
    settings = _groq_settings()
    now = datetime.now(UTC)
    user_oid = ObjectId()
    project_oid = ObjectId()
    user_doc = {
        "_id": user_oid,
        "email": "alice@example.com",
        "full_name": "Alice",
        "hashed_password": hash_password("StrongPassword123!"),
        "role": Role.USER.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    project_doc = {
        "_id": project_oid,
        "user_id": str(user_oid),
        "title": "EcoCart AI",
        "description": "AI grocery planning assistant that cuts food waste.",
        "industry": "CleanTech",
        "target_location": "India",
        "target_customers": "Urban households",
        "initial_budget": 15000.0,
        "currency": "USD",
        "status": "draft",
        "created_at": now,
        "updated_at": now,
    }
    saved_reports: list[dict[str, Any]] = []

    class FakeCol:
        def __init__(self, docs: list[dict[str, Any]]) -> None:
            self.docs = docs

        def find_one(self, query: dict[str, Any], projection=None):
            for doc in self.docs:
                if all(doc.get(k) == v for k, v in query.items()):
                    return dict(doc)
            return None

        def insert_one(self, doc: dict[str, Any]):
            oid = ObjectId()
            stored = dict(doc)
            stored["_id"] = oid
            self.docs.append(stored)
            return MagicMock(inserted_id=oid)

    mapping = {
        "users": FakeCol([user_doc]),
        "projects": FakeCol([project_doc]),
        "reports": FakeCol(saved_reports),
    }
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200,
        {"choices": [{"message": {"content": json.dumps(_valid_analysis_dict())}}]},
    )
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.api.deps.get_collection", side_effect=lambda n: mapping[n]),
        patch("app.services.project_service.get_collection", side_effect=lambda n: mapping[n]),
        patch("app.services.analysis_service.get_collection", side_effect=lambda n: mapping[n]),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        token, _ = create_access_token(subject=str(user_oid), role="user")
        client = TestClient(create_app())
        resp = client.post(
            f"/api/v1/analysis/{project_oid}",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert resp.status_code == 201
    assert resp.json()["model_id"] == "llama-3.3-70b-versatile"
    assert len(saved_reports) == 1
    assert saved_reports[0]["model_id"] == "llama-3.3-70b-versatile"
