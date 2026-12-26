"""Operator-only CLI to promote an existing StartupGen AI account to admin.

Usage (from backend/):
    python -m scripts.promote_admin --email user@example.com
    python -m scripts.promote_admin --email user@example.com --confirm
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.core.config import get_settings
from app.database.mongodb import get_collection, mongodb
from app.schemas.auth import Role

CONFIRMATION_PHRASE = "PROMOTE"


class AdminPromotionError(RuntimeError):
    """Raised when an account cannot be promoted to admin safely."""


class AccountNotFoundError(AdminPromotionError):
    """Raised when no registered account matches the provided email."""


class PromotionCancelledError(AdminPromotionError):
    """Raised when the operator declines or fails explicit confirmation."""


@dataclass(frozen=True)
class PromotionResult:
    email: str
    user_id: str
    previous_role: str
    new_role: str
    already_admin: bool


def normalize_email(email: str) -> str:
    cleaned = email.strip().lower()
    if not cleaned or "@" not in cleaned or cleaned.startswith("@") or cleaned.endswith("@"):
        raise AdminPromotionError("A valid registered email address is required.")
    return cleaned


def promote_user_to_admin(
    *,
    email: str,
    users_collection: Any,
    confirm: bool = False,
    input_fn: Callable[[str], str] = input,
) -> PromotionResult:
    """Promote an existing user document to `admin` while preserving all other fields."""
    normalized = normalize_email(email)
    user_doc = users_collection.find_one({"email": normalized})
    if user_doc is None:
        raise AccountNotFoundError("No registered account found for the specified email.")

    current_role = str(user_doc.get("role", Role.USER.value))
    user_id = str(user_doc["_id"])

    if current_role == Role.ADMIN.value:
        return PromotionResult(
            email=normalized,
            user_id=user_id,
            previous_role=current_role,
            new_role=Role.ADMIN.value,
            already_admin=True,
        )

    if not confirm:
        prompt = (
            f"Type '{CONFIRMATION_PHRASE}' to promote '{normalized}' "
            f"from '{current_role}' to '{Role.ADMIN.value}': "
        )
        answer = input_fn(prompt).strip()
        if answer != CONFIRMATION_PHRASE:
            raise PromotionCancelledError("Promotion cancelled. No changes were made.")

    now = datetime.now(UTC)
    result = users_collection.update_one(
        {"_id": user_doc["_id"]},
        {"$set": {"role": Role.ADMIN.value, "updated_at": now}},
    )
    if result.matched_count != 1:
        raise AccountNotFoundError("No registered account found for the specified email.")

    return PromotionResult(
        email=normalized,
        user_id=user_id,
        previous_role=current_role,
        new_role=Role.ADMIN.value,
        already_admin=False,
    )


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Promote an existing registered StartupGen AI account to admin."
    )
    parser.add_argument(
        "--email",
        required=True,
        help="Email address of the already registered account.",
    )
    parser.add_argument(
        "--confirm",
        action="store_true",
        help="Skip interactive confirmation prompt and explicitly confirm promotion.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    settings = get_settings()
    connected = mongodb.connect(
        uri=settings.mongodb_uri,
        database_name=settings.mongodb_database,
        server_selection_timeout_ms=settings.mongodb_server_selection_timeout_ms,
        connect_timeout_ms=settings.mongodb_connect_timeout_ms,
        socket_timeout_ms=settings.mongodb_socket_timeout_ms,
    )
    if not connected:
        print("Error: Database service is unavailable.", file=sys.stderr)
        return 1

    try:
        users_collection = get_collection("users")
        outcome = promote_user_to_admin(
            email=args.email,
            users_collection=users_collection,
            confirm=args.confirm,
        )
    except AdminPromotionError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        mongodb.close()

    if outcome.already_admin:
        print(
            f"No changes made: '{outcome.email}' (id={outcome.user_id}) "
            f"already has role '{outcome.new_role}'."
        )
    else:
        print(
            f"Success: promoted '{outcome.email}' (id={outcome.user_id}) "
            f"from '{outcome.previous_role}' to '{outcome.new_role}'."
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
