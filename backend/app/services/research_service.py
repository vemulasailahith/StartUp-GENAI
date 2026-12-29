import logging
from datetime import UTC, datetime
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import httpx

from app.core.config import get_settings
from app.schemas.analysis import SourceReference
from app.schemas.project import ProjectResponse

logger = logging.getLogger("startupgen.research")

_PLACEHOLDER_KEY_MARKERS = (
    "your-",
    "replace-",
    "changeme",
    "change-me",
    "placeholder",
    "tvly-xxx",
)


class ResearchServiceError(RuntimeError):
    """Base error for sanitized external research failures."""


class ResearchConfigurationError(ResearchServiceError):
    """Raised when Tavily credentials or settings are missing/invalid."""


class ResearchAuthenticationError(ResearchServiceError):
    """Raised when Tavily rejects authentication credentials."""


class ResearchRateLimitError(ResearchServiceError):
    """Raised when Tavily rate-limits requests."""


class ResearchTimeoutError(ResearchServiceError):
    """Raised when a Tavily request times out."""


class ResearchUpstreamError(ResearchServiceError):
    """Raised when Tavily returns an unexpected error or is unreachable."""


class ResearchNoResultsError(ResearchServiceError):
    """Raised when Tavily returns no usable source references."""


def _is_placeholder_key(api_key: str) -> bool:
    lowered = api_key.strip().lower()
    if not lowered:
        return True
    return any(
        lowered.startswith(marker) or lowered == marker
        for marker in _PLACEHOLDER_KEY_MARKERS
    )


def normalize_url(url: str) -> str:
    """Normalize a URL conservatively for reliable comparison against verified sources.

    - Lowercases scheme and host.
    - Drops default ports (:80 for http, :443 for https) and URL fragments.
    - Strips trailing slashes from the path.
    - Preserves query parameters (sorted deterministically) so distinct pages
      differing only by query parameters remain distinct.
    """
    raw = url.strip()
    if not raw:
        return ""
    try:
        parts = urlsplit(raw)
    except ValueError:
        return raw.rstrip("/")

    scheme = parts.scheme.lower()
    if scheme not in ("http", "https") or not parts.netloc:
        return raw.rstrip("/")

    hostname = (parts.hostname or "").lower()
    try:
        port = parts.port
    except ValueError:
        port = None
    if port is not None and not (
        (scheme == "http" and port == 80) or (scheme == "https" and port == 443)
    ):
        netloc = f"{hostname}:{port}"
    else:
        netloc = hostname

    path = parts.path.rstrip("/")
    query = (
        urlencode(sorted(parse_qsl(parts.query, keep_blank_values=True)))
        if parts.query
        else ""
    )
    return urlunsplit((scheme, netloc, path, query, ""))


def _is_http_url(url: str) -> bool:
    lowered = url.strip().lower()
    return lowered.startswith(("https://", "http://"))


def build_market_research_query(project: ProjectResponse) -> str:
    """Build a focused web search query for market research."""
    return (
        f"{project.industry} market trends customer demand "
        f"{project.target_customers} {project.target_location}"
    ).strip()


def build_competitor_search_query(project: ProjectResponse) -> str:
    """Build a focused web search query for competitor discovery."""
    return (
        f"{project.industry} competitors alternatives {project.title} "
        f"{project.target_location}"
    ).strip()


def build_comparison_competitor_query(project: ProjectResponse) -> str:
    """Build a competitor discovery query prioritizing domain keywords over startup title."""
    desc_keywords = " ".join(project.description.split()[:18])
    return (
        f"{project.industry} {desc_keywords} software platforms tools alternatives "
        f"pricing {project.target_customers} {project.target_location}"
    ).strip()[:400]


class TavilyResearchService:
    """Reusable REST client for grounded web search via Tavily."""

    def _get_validated_config(self) -> tuple[str, str, int, float, str]:
        settings = get_settings()
        api_key = settings.tavily_api_key.strip()
        if _is_placeholder_key(api_key):
            raise ResearchConfigurationError(
                "External research service is not configured."
            )

        base_url = settings.tavily_base_url.strip().rstrip("/")
        if not base_url.startswith(("https://", "http://")):
            raise ResearchConfigurationError(
                "External research base URL is not properly configured."
            )

        return (
            api_key,
            base_url,
            settings.tavily_max_results,
            settings.tavily_timeout_seconds,
            settings.tavily_search_depth,
        )

    def search(
        self,
        query: str,
        *,
        max_results: int | None = None,
    ) -> list[SourceReference]:
        """Search Tavily and return deduplicated, validated source references."""
        cleaned_query = query.strip()
        if not cleaned_query:
            raise ResearchUpstreamError("Search query cannot be empty.")

        (
            api_key,
            base_url,
            default_max_results,
            timeout_seconds,
            search_depth,
        ) = self._get_validated_config()

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        payload: dict[str, Any] = {
            "query": cleaned_query,
            "search_depth": search_depth,
            "max_results": (
                default_max_results if max_results is None else max_results
            ),
            "include_answer": False,
        }

        try:
            with httpx.Client(timeout=timeout_seconds) as client:
                response = client.post(
                    f"{base_url}/search",
                    headers=headers,
                    json=payload,
                )
        except httpx.TimeoutException as exc:
            logger.warning(
                "Research provider request timed out (error_type=%s).",
                type(exc).__name__,
            )
            raise ResearchTimeoutError(
                "External research request timed out."
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning(
                "Research provider transport error (error_type=%s).",
                type(exc).__name__,
            )
            raise ResearchUpstreamError(
                "Failed to communicate with external research provider."
            ) from exc

        status_code = response.status_code
        if status_code in (401, 403):
            logger.warning(
                "Research provider rejected authentication (status=%d).",
                status_code,
            )
            raise ResearchAuthenticationError(
                "External research authentication failed."
            )
        if status_code == 429:
            logger.warning("Research provider rate-limited request (status=429).")
            raise ResearchRateLimitError(
                "External research rate limit exceeded. Please try again shortly."
            )
        if status_code >= 400:
            logger.warning(
                "Research provider returned error status %d.",
                status_code,
            )
            raise ResearchUpstreamError("External research request failed.")

        try:
            data = response.json()
        except ValueError as exc:
            raise ResearchUpstreamError(
                "External research provider returned invalid JSON."
            ) from exc

        raw_results = data.get("results") if isinstance(data, dict) else None
        if not isinstance(raw_results, list):
            raise ResearchUpstreamError(
                "External research provider returned an unexpected response format."
            )

        retrieved_at = datetime.now(UTC)
        seen_urls: set[str] = set()
        sources: list[SourceReference] = []

        for item in raw_results:
            if not isinstance(item, dict):
                continue
            title = str(item.get("title") or "").strip()
            url = str(item.get("url") or "").strip()
            snippet = str(item.get("content") or item.get("snippet") or "").strip()
            if not title or not url or not snippet or not _is_http_url(url):
                continue
            norm = normalize_url(url)
            if norm in seen_urls:
                continue
            seen_urls.add(norm)
            raw_pub = item.get("published_date")
            published_date = (
                str(raw_pub).strip()[:100]
                if isinstance(raw_pub, str) and raw_pub.strip()
                else None
            )
            sources.append(
                SourceReference(
                    title=title[:500],
                    url=url[:2000],
                    snippet=snippet[:3000],
                    retrieved_at=retrieved_at,
                    published_date=published_date,
                    provider="tavily",
                )
            )

        if not sources:
            raise ResearchNoResultsError(
                "No grounded research sources were found for this project."
            )

        return sources


research_service = TavilyResearchService()


def fetch_market_research_sources(
    project: ProjectResponse,
) -> tuple[str, list[SourceReference]]:
    """Fetch grounded Tavily sources for market research."""
    query = build_market_research_query(project)
    return query, research_service.search(query)


def fetch_competitor_sources(
    project: ProjectResponse,
) -> tuple[str, list[SourceReference]]:
    """Fetch grounded Tavily sources for competitor analysis."""
    query = build_competitor_search_query(project)
    return query, research_service.search(query)


def fetch_comparison_competitor_sources(
    project: ProjectResponse,
) -> tuple[str, list[SourceReference]]:
    """Fetch grounded Tavily sources for startup comparison (capped at 5 results)."""
    query = build_comparison_competitor_query(project)
    max_results = min(get_settings().tavily_max_results, 5)
    return query, research_service.search(query, max_results=max_results)
