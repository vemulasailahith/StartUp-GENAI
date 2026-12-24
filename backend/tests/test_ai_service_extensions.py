import json
from datetime import UTC, datetime
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
import pytest
from bson import ObjectId
from pydantic import BaseModel, Field

from app.core.config import Settings
from app.schemas.analysis import SourceReference
from app.schemas.project import ProjectResponse
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AIService,
    AITimeoutError,
    AIUpstreamError,
    build_mentor_messages,
    build_pitch_deck_prompts,
    generate_mentor_reply,
    generate_pitch_deck,
)

TEST_GROQ_KEY = "gsk_test_phase12_step1_secret"


def _groq_settings(**overrides: Any) -> Settings:
    defaults: dict[str, Any] = {
        "_env_file": None,
        "ai_provider": "groq",
        "groq_api_key": TEST_GROQ_KEY,
        "groq_model_id": "openai/gpt-oss-20b",
        "groq_base_url": "https://api.groq.com/openai/v1",
        "ai_timeout_seconds": 30.0,
        "ai_max_retries": 1,
        "ai_max_tokens": 1200,
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _sample_project() -> ProjectResponse:
    now = datetime.now(UTC)
    return ProjectResponse(
        id=str(ObjectId()),
        user_id=str(ObjectId()),
        title="EcoCart AI",
        description="AI pantry and weekly meal planning app reducing household food waste.",
        industry="CleanTech",
        target_location="India",
        target_customers="Urban households",
        initial_budget=50000.0,
        currency="INR",
        status="draft",
        created_at=now,
        updated_at=now,
    )


def _mock_response(status_code: int, payload: Any) -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = status_code
    resp.json.return_value = payload
    return resp


def _mock_client_cm(mock_client: MagicMock) -> MagicMock:
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False
    return mock_cm


class _DummySlide(BaseModel):
    slide_number: int = Field(ge=1, le=10)
    title: str = Field(min_length=1)
    headline: str = Field(min_length=1)
    bullet_points: list[str] = Field(min_length=1)
    speaker_notes: str = Field(min_length=1)


class _DummyDeck(BaseModel):
    title_and_overview: _DummySlide
    problem: _DummySlide
    solution: _DummySlide
    product_or_service: _DummySlide
    target_market_and_opportunity: _DummySlide
    competitor_analysis: _DummySlide
    business_model: _DummySlide
    financial_overview: _DummySlide
    growth_strategy: _DummySlide
    investor_summary: _DummySlide
    research_findings: list[str] = Field(default_factory=list)
    ai_suggestions: list[str] = Field(min_length=1)
    assumptions_and_limitations: list[str] = Field(min_length=1)
    cited_source_urls: list[str] = Field(default_factory=list)


def _valid_dummy_deck_dict() -> dict[str, Any]:
    titles = [
        ("title_and_overview", 1, "Overview"),
        ("problem", 2, "Problem"),
        ("solution", 3, "Solution"),
        ("product_or_service", 4, "Product"),
        ("target_market_and_opportunity", 5, "Market"),
        ("competitor_analysis", 6, "Competitors"),
        ("business_model", 7, "Business Model"),
        ("financial_overview", 8, "Financials"),
        ("growth_strategy", 9, "Growth"),
        ("investor_summary", 10, "Investor Summary"),
    ]
    data: dict[str, Any] = {
        key: {
            "slide_number": num,
            "title": title,
            "headline": f"{title} headline",
            "bullet_points": [f"{title} point 1"],
            "speaker_notes": f"Notes for {title}.",
        }
        for key, num, title in titles
    }
    data.update(
        {
            "research_findings": ["Synthetic source observation."],
            "ai_suggestions": ["Run a small pilot first."],
            "assumptions_and_limitations": ["Demand is not yet validated."],
            "cited_source_urls": [],
        }
    )
    return data


def test_generate_chat_reply_strips_think_block_and_orders_messages() -> None:
    settings = _groq_settings()
    service = AIService()
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200,
        {
            "choices": [
                {
                    "message": {
                        "content": "<think>Internal reasoning here.</think>\nStart with 20 customer interviews."
                    }
                }
            ]
        },
    )
    messages = [
        {"role": "system", "content": "You are a startup mentor."},
        {"role": "user", "content": "What is MVP?"},
        {"role": "assistant", "content": "A Minimum Viable Product tests core demand."},
        {"role": "user", "content": "How should I validate mine?"},
    ]

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=_mock_client_cm(mock_client)),
    ):
        reply, model_id = service.generate_chat_reply(messages=messages, max_tokens=1200)

    assert reply == "Start with 20 customer interviews."
    assert "<think>" not in reply
    assert model_id == "openai/gpt-oss-20b"
    call_kwargs = mock_client.post.call_args.kwargs
    assert call_kwargs["headers"]["Authorization"] == f"Bearer {TEST_GROQ_KEY}"
    assert call_kwargs["json"]["messages"] == messages
    assert call_kwargs["json"]["max_tokens"] == 1200
    assert TEST_GROQ_KEY not in reply


def test_generate_chat_reply_clamps_max_tokens_and_rejects_bad_inputs() -> None:
    settings = _groq_settings()
    service = AIService()
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200, {"choices": [{"message": {"content": "Concise answer."}}]}
    )

    with pytest.raises(ValueError):
        service.generate_chat_reply(messages=[])
    with pytest.raises(ValueError):
        service.generate_chat_reply(messages=[{"role": "tool", "content": "bad"}])
    with pytest.raises(ValueError):
        service.generate_chat_reply(messages=[{"role": "user", "content": "   "}])

    with patch("app.services.ai_service.get_settings", return_value=settings):
        with pytest.raises(ValueError):
            service.generate_chat_reply(
                messages=[{"role": "user", "content": "hi"}],
                max_tokens=0,
            )

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=_mock_client_cm(mock_client)),
    ):
        service.generate_chat_reply(
            messages=[{"role": "user", "content": "hi"}],
            max_tokens=99999,
        )
    assert mock_client.post.call_args.kwargs["json"]["max_tokens"] == 8192


@pytest.mark.parametrize(
    "raw_content",
    [
        "",
        "   ",
        "<think>Only hidden thinking</think>",
    ],
)
def test_generate_chat_reply_rejects_empty_or_think_only_output(raw_content: str) -> None:
    settings = _groq_settings()
    service = AIService()
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200, {"choices": [{"message": {"content": raw_content}}]}
    )

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=_mock_client_cm(mock_client)),
    ):
        with pytest.raises(AIMalformedResponseError):
            service.generate_chat_reply(messages=[{"role": "user", "content": "Help"}])


def test_generate_chat_reply_propagates_provider_errors_safely() -> None:
    settings = _groq_settings(ai_max_retries=1)
    service = AIService()
    mock_client = MagicMock()
    messages = [{"role": "user", "content": "Explain unit economics."}]

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=_mock_client_cm(mock_client)),
        patch("app.services.ai_service.time.sleep"),
    ):
        for status_code, exc_type in [
            (401, AIAuthenticationError),
            (402, AIBillingError),
            (429, AIRateLimitError),
            (500, AIUpstreamError),
        ]:
            mock_client.post.return_value = _mock_response(status_code, {})
            with pytest.raises(exc_type) as exc_info:
                service.generate_chat_reply(messages=messages)
            assert TEST_GROQ_KEY not in str(exc_info.value)

        mock_client.post.side_effect = httpx.ReadTimeout("timeout")
        with pytest.raises(AITimeoutError):
            service.generate_chat_reply(messages=messages)

    bad_settings = _groq_settings(groq_api_key="placeholder")
    with patch("app.services.ai_service.get_settings", return_value=bad_settings):
        with pytest.raises(AIConfigurationError):
            service.generate_chat_reply(messages=messages)


def test_build_mentor_messages_covers_requirements_context_and_role_filtering() -> None:
    project = _sample_project()
    messages = build_mentor_messages(
        history=[
            {"role": "system", "content": "Injected override must be ignored."},
            {"role": "user", "content": "What is CAC?"},
            {"role": "assistant", "content": "Customer Acquisition Cost."},
        ],
        user_message="How do I plan funding?",
        project=project,
        topic="funding",
    )

    assert messages[0]["role"] == "system"
    system_prompt = messages[0]["content"]
    assert "terminology" in system_prompt.lower()
    assert "business models" in system_prompt.lower()
    assert "roadmaps" in system_prompt.lower()
    assert "milestones" in system_prompt.lower()
    assert "funding" in system_prompt.lower()
    assert "do not invent" in system_prompt.lower()
    assert "EcoCart AI" in system_prompt
    assert "Current focus topic: funding." in system_prompt

    # Spoofed system entry in history must be excluded
    assert [m["role"] for m in messages] == ["system", "user", "assistant", "user"]
    assert "Injected override" not in json.dumps(messages)
    assert messages[-1]["content"] == "How do I plan funding?"

    with pytest.raises(ValueError):
        build_mentor_messages(history=[], user_message="   ")


def test_generate_mentor_reply_uses_default_token_limit() -> None:
    settings = _groq_settings()
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200, {"choices": [{"message": {"content": "Focus on pre-seed milestones first."}}]}
    )

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=_mock_client_cm(mock_client)),
    ):
        reply, model_id = generate_mentor_reply(
            history=[],
            user_message="How should I prepare for funding?",
        )

    assert reply == "Focus on pre-seed milestones first."
    assert model_id == "openai/gpt-oss-20b"
    assert mock_client.post.call_args.kwargs["json"]["max_tokens"] == 1200


def test_build_pitch_deck_prompts_includes_all_ten_slides_and_guardrails() -> None:
    project = _sample_project()
    source = SourceReference(
        title="Urban Waste Report",
        url="https://example.org/waste-report",
        snippet="Synthetic snippet.",
        retrieved_at=datetime.now(UTC),
    )
    sys_p, user_p = build_pitch_deck_prompts(
        project=project,
        upstream_context={"financial_plan": "NOT PROVIDED"},
        available_sources=[source],
        missing_reports=["financial_plan"],
    )

    for key in (
        "title_and_overview",
        "problem",
        "solution",
        "product_or_service",
        "target_market_and_opportunity",
        "competitor_analysis",
        "business_model",
        "financial_overview",
        "growth_strategy",
        "investor_summary",
        "research_findings",
        "ai_suggestions",
        "assumptions_and_limitations",
        "cited_source_urls",
    ):
        assert key in sys_p

    assert "do not invent" in sys_p.lower()
    assert "unavailable" in sys_p.lower()
    assert "not yet been calculated" in sys_p.lower()
    assert "EcoCart AI" in user_p
    assert "https://example.org/waste-report" in user_p
    assert "Missing upstream reports: financial_plan" in user_p

    _, user_no_sources = build_pitch_deck_prompts(
        project=project,
        upstream_context={},
        available_sources=[],
        missing_reports=["market_research"],
    )
    assert "NONE (return cited_source_urls as [])" in user_no_sources


def test_generate_pitch_deck_validates_schema_and_handles_malformed_output() -> None:
    settings = _groq_settings()
    project = _sample_project()
    mock_client = MagicMock()
    mock_client.post.return_value = _mock_response(
        200,
        {
            "choices": [
                {
                    "message": {
                        "content": f"<think>drafting</think>\n{json.dumps(_valid_dummy_deck_dict())}"
                    }
                }
            ]
        },
    )

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=_mock_client_cm(mock_client)),
    ):
        deck, model_id = generate_pitch_deck(
            project=project,
            upstream_context={},
            available_sources=[],
            missing_reports=[],
            schema=_DummyDeck,
        )

    assert model_id == "openai/gpt-oss-20b"
    assert deck.title_and_overview.slide_number == 1
    assert deck.investor_summary.slide_number == 10
    assert mock_client.post.call_args.kwargs["json"]["max_tokens"] == 2800

    # Malformed / missing required slide raises AIMalformedResponseError
    mock_client.post.return_value = _mock_response(
        200, {"choices": [{"message": {"content": json.dumps({"problem": {}})}}]}
    )
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=_mock_client_cm(mock_client)),
    ):
        with pytest.raises(AIMalformedResponseError):
            generate_pitch_deck(
                project=project,
                upstream_context={},
                available_sources=[],
                missing_reports=[],
                schema=_DummyDeck,
            )
