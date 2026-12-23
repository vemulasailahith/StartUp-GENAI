from datetime import UTC, datetime
from typing import Any

from pymongo import DESCENDING

from app.database.mongodb import get_collection
from app.schemas.analysis import (
    REPORT_TYPE_IDEA_ANALYSIS,
    IdeaAnalysisContent,
    IdeaAnalysisResponse,
)
from app.services.ai_service import generate_idea_analysis
from app.services.project_service import get_project

REPORT_PROJECTION: dict[str, int] = {
    "_id": 1,
    "project_id": 1,
    "user_id": 1,
    "report_type": 1,
    "model_id": 1,
    "analysis": 1,
    "created_at": 1,
    "updated_at": 1,
}


class ReportNotFoundError(LookupError):
    """Raised when no matching report exists for the owned project."""


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _serialize_report(doc: dict[str, Any]) -> IdeaAnalysisResponse:
    return IdeaAnalysisResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_IDEA_ANALYSIS,
        model_id=str(doc.get("model_id", "")),
        analysis=IdeaAnalysisContent.model_validate(doc["analysis"]),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def run_idea_analysis(owner_id: str, project_id: str) -> IdeaAnalysisResponse:
    """Verify ownership, run AI idea analysis, and persist the report in MongoDB."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    analysis_content, model_id = generate_idea_analysis(project)

    now = datetime.now(UTC)
    report_doc: dict[str, Any] = {
        "project_id": project.id,
        "user_id": str(owner_id),
        "report_type": REPORT_TYPE_IDEA_ANALYSIS,
        "model_id": model_id,
        "analysis": analysis_content.model_dump(),
        "created_at": now,
        "updated_at": now,
    }

    reports_collection = get_collection("reports")
    result = reports_collection.insert_one(report_doc)
    report_doc["_id"] = result.inserted_id
    return _serialize_report(report_doc)


def get_latest_idea_analysis(
    owner_id: str,
    project_id: str,
) -> IdeaAnalysisResponse:
    """Return the latest persisted idea analysis report for an owned project."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    reports_collection = get_collection("reports")
    docs = list(
        reports_collection.find(
            {
                "project_id": project.id,
                "user_id": str(owner_id),
                "report_type": REPORT_TYPE_IDEA_ANALYSIS,
            },
            REPORT_PROJECTION,
        )
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .limit(1)
    )
    if not docs:
        raise ReportNotFoundError("Idea analysis report not found.")
    return _serialize_report(docs[0])
