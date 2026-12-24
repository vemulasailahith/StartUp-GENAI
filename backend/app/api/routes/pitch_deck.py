from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import get_current_user, rate_limit_ai
from app.api.routes.analysis import (
    _AI_ERRORS,
    _READ_ERRORS,
    _handle_analysis_error,
)
from app.schemas.auth import UserPublicResponse
from app.schemas.pitch_deck import PitchDeckResponse
from app.services.pitch_deck_service import (
    get_latest_pitch_deck,
    run_pitch_deck,
)

router = APIRouter(prefix="/pitch-deck", tags=["Pitch Deck"])


@router.post(
    "/{project_id}",
    response_model=PitchDeckResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate or reuse a 10-slide pitch deck for a startup project",
)
def generate_project_pitch_deck(
    project_id: str,
    response: Response,
    force_refresh: bool = Query(
        default=False,
        description=(
            "Set true to regenerate using the latest saved upstream reports "
            "even if a pitch deck already exists."
        ),
    ),
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> PitchDeckResponse:
    """Return an existing pitch deck (200) or generate and save a new one (201)."""
    try:
        report, created_new = run_pitch_deck(
            owner_id=current_user.id,
            project_id=project_id,
            force_refresh=force_refresh,
        )
    except _AI_ERRORS as exc:
        raise _handle_analysis_error(exc) from exc
    if not created_new:
        response.status_code = status.HTTP_200_OK
    return report


@router.get(
    "/{project_id}",
    response_model=PitchDeckResponse,
    summary="Get the latest saved pitch deck for a startup project",
)
def read_latest_project_pitch_deck(
    project_id: str,
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> PitchDeckResponse:
    """Return the most recent saved pitch deck without calling AI."""
    try:
        return get_latest_pitch_deck(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except _READ_ERRORS as exc:
        raise _handle_analysis_error(exc) from exc
