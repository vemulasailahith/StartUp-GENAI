import logging
import math
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, Request, status
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.database.mongodb import DatabaseUnavailableError, get_collection

logger = logging.getLogger("startupgen.ratelimit")


def extract_client_ip(request: Request) -> str:
    """Resolve client IP, honoring X-Forwarded-For only when proxy headers are trusted."""
    settings = get_settings()
    if settings.trust_proxy_headers:
        forwarded_for = request.headers.get("x-forwarded-for", "").strip()
        if forwarded_for:
            # Leftmost IP is the original client when behind a single trusted edge proxy.
            first_hop = forwarded_for.split(",")[0].strip()
            if first_hop:
                return first_hop[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return "unknown"


def enforce_rate_limit(
    *,
    scope: str,
    identifier: str,
    max_requests: int,
    window_seconds: int,
) -> None:
    """Atomically increment a MongoDB TTL-backed counter and raise HTTP 429 if exceeded.

    Fails open with a sanitized warning if MongoDB is unavailable so transient
    rate-limit storage issues or offline unit-test mocks do not break core routes.
    """
    settings = get_settings()
    if not settings.rate_limit_enabled:
        return

    now = datetime.now(UTC)
    epoch_seconds = int(now.timestamp())
    bucket_start = (epoch_seconds // window_seconds) * window_seconds
    expires_at = datetime.fromtimestamp(bucket_start + window_seconds, tz=UTC)
    bucket_key = f"{scope}:{identifier}:{bucket_start}"

    try:
        rate_limits = get_collection("rate_limits")
        updated = rate_limits.find_one_and_update(
            {"_id": bucket_key},
            {
                "$inc": {"count": 1},
                "$setOnInsert": {
                    "scope": scope,
                    "expires_at": expires_at + timedelta(seconds=5),
                    "created_at": now,
                },
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
    except (DatabaseUnavailableError, PyMongoError) as exc:
        logger.warning(
            "Rate limit check skipped (error_type=%s).",
            type(exc).__name__,
        )
        return

    count = int((updated or {}).get("count", 1))
    if count > max_requests:
        retry_after = max(1, math.ceil((bucket_start + window_seconds) - now.timestamp()))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )
