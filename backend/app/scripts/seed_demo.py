"""CLI entrypoint to idempotently seed the demo user and sample startup projects.

Usage (from backend/):
    python -m app.scripts.seed_demo
"""

from __future__ import annotations

import logging

from app.core.config import get_settings
from app.database.mongodb import mongodb
from app.services.seed_service import ensure_demo_account_and_data

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")


def main() -> int:
    settings = get_settings()
    connected = mongodb.connect(
        uri=settings.mongodb_uri,
        database_name=settings.mongodb_database,
    )
    if not connected:
        logging.error("Could not connect to MongoDB. Check MONGODB_URI in backend/.env.")
        return 1

    try:
        result = ensure_demo_account_and_data()
        logging.info("Demo seed result: %s", result)
        return 0
    finally:
        mongodb.close()


if __name__ == "__main__":
    raise SystemExit(main())
