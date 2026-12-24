import math
from datetime import datetime
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from pymongo import DESCENDING

from app.database.mongodb import get_collection
from app.schemas.report import (
    ReportDetailResponse,
    ReportListResponse,
    ReportSummaryResponse,
    ReportType,
)
from app.services.analysis_service import REPORT_PROJECTION, ReportNotFoundError
from app.services.project_service import get_project

REPORT_SUMMARY_PROJECTION: dict[str, int] = {
    "_id": 1,
    "project_id": 1,
    "user_id": 1,
    "report_type": 1,
    "model_id": 1,
    "search_provider": 1,
    "created_at": 1,
    "updated_at": 1,
}


class InvalidReportIdError(ValueError):
    """Raised when a report ID is not a valid MongoDB ObjectId."""


def _parse_object_id(report_id: str) -> ObjectId:
    cleaned = report_id.strip()
    if not cleaned or not ObjectId.is_valid(cleaned):
        raise InvalidReportIdError("Invalid report ID.")
    try:
        return ObjectId(cleaned)
    except (InvalidId, TypeError) as exc:
        raise InvalidReportIdError("Invalid report ID.") from exc


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _serialize_summary(doc: dict[str, Any]) -> ReportSummaryResponse:
    return ReportSummaryResponse(
        id=str(doc["_id"]),
        project_id=str(doc.get("project_id", "")),
        user_id=str(doc.get("user_id", "")),
        report_type=str(doc.get("report_type", "")),
        model_id=str(doc.get("model_id", "") or ""),
        search_provider=(
            str(doc["search_provider"]) if doc.get("search_provider") else None
        ),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _serialize_detail(doc: dict[str, Any]) -> ReportDetailResponse:
    raw_analysis = doc.get("analysis")
    analysis_dict = dict(raw_analysis) if isinstance(raw_analysis, dict) else {}
    return ReportDetailResponse(
        id=str(doc["_id"]),
        project_id=str(doc.get("project_id", "")),
        user_id=str(doc.get("user_id", "")),
        report_type=str(doc.get("report_type", "")),
        model_id=str(doc.get("model_id", "") or ""),
        search_provider=(
            str(doc["search_provider"]) if doc.get("search_provider") else None
        ),
        search_query=str(doc["search_query"]) if doc.get("search_query") else None,
        analysis=analysis_dict,
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def list_project_reports(
    owner_id: str,
    project_id: str,
    *,
    report_type: ReportType | None = None,
    page: int = 1,
    limit: int = 10,
) -> ReportListResponse:
    """List paginated saved report summaries for an owned startup project."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    query: dict[str, Any] = {
        "project_id": project.id,
        "user_id": str(owner_id),
    }
    if report_type is not None:
        query["report_type"] = report_type.value

    reports = get_collection("reports")
    total = int(reports.count_documents(query))
    total_pages = math.ceil(total / limit) if total > 0 else 0
    skip = (page - 1) * limit

    docs = list(
        reports.find(query, REPORT_SUMMARY_PROJECTION)
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .skip(skip)
        .limit(limit)
    )
    return ReportListResponse(
        items=[_serialize_summary(doc) for doc in docs],
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


def get_report_by_id(owner_id: str, report_id: str) -> ReportDetailResponse:
    """Fetch a single saved report enforcing both _id and owner user_id."""
    oid = _parse_object_id(report_id)
    reports = get_collection("reports")
    doc = reports.find_one(
        {"_id": oid, "user_id": str(owner_id)},
        REPORT_PROJECTION,
    )
    if doc is None:
        raise ReportNotFoundError("Report not found.")
    return _serialize_detail(doc)


def delete_report_by_id(owner_id: str, report_id: str) -> None:
    """Delete one saved report enforcing both _id and owner user_id."""
    oid = _parse_object_id(report_id)
    reports = get_collection("reports")
    result = reports.delete_one(
        {"_id": oid, "user_id": str(owner_id)}
    )
    if result.deleted_count == 0:
        raise ReportNotFoundError("Report not found.")
