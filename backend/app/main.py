import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.api.routes.admin import router as admin_router
from app.api.routes.analysis import router as analysis_router
from app.api.routes.auth import router as auth_router
from app.api.routes.business_plan import router as business_plan_router
from app.api.routes.canvas import router as canvas_router
from app.api.routes.comparison import router as comparison_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.exports import router as exports_router
from app.api.routes.finance import router as finance_router
from app.api.routes.mentor import router as mentor_router
from app.api.routes.milestones import router as milestones_router
from app.api.routes.pitch_deck import router as pitch_deck_router
from app.api.routes.projects import router as projects_router
from app.api.routes.reports import router as reports_router
from app.core.config import get_settings
from app.database.mongodb import mongodb

logger = logging.getLogger("startupgen.app")


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    api_prefix: str


class ReadinessResponse(BaseModel):
    status: str
    database: str


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Manage application startup and shutdown lifecycle."""
    settings = get_settings()
    connected = mongodb.connect(
        uri=settings.mongodb_uri,
        database_name=settings.mongodb_database,
        server_selection_timeout_ms=settings.mongodb_server_selection_timeout_ms,
        connect_timeout_ms=settings.mongodb_connect_timeout_ms,
        socket_timeout_ms=settings.mongodb_socket_timeout_ms,
    )
    if connected:
        logger.info("Application started with MongoDB connected.")
    else:
        logger.warning(
            "Application started in degraded mode (MongoDB unavailable)."
        )
    try:
        yield
    finally:
        mongodb.close()
        logger.info("Application shutdown complete.")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()

    log_level = logging.DEBUG if settings.debug else logging.INFO
    logging.basicConfig(
        level=log_level,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=settings.app_description,
        debug=settings.debug,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get(
        "/health",
        response_model=HealthResponse,
        tags=["Health"],
        summary="Service liveness check",
    )
    def health_check() -> HealthResponse:
        return HealthResponse(
            status="ok",
            service=settings.app_name,
            version=settings.app_version,
            environment=settings.environment,
            api_prefix=settings.api_v1_prefix,
        )

    @application.get(
        "/ready",
        response_model=ReadinessResponse,
        responses={
            status.HTTP_503_SERVICE_UNAVAILABLE: {
                "model": ReadinessResponse,
                "description": "MongoDB is not configured or unavailable",
            }
        },
        tags=["Health"],
        summary="Service readiness check",
    )
    def readiness_check() -> ReadinessResponse | JSONResponse:
        if mongodb.ping():
            return ReadinessResponse(status="ready", database="connected")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=ReadinessResponse(
                status="not_ready",
                database="unavailable",
            ).model_dump(),
        )

    application.include_router(auth_router, prefix=settings.api_v1_prefix)
    application.include_router(dashboard_router, prefix=settings.api_v1_prefix)
    application.include_router(admin_router, prefix=settings.api_v1_prefix)
    application.include_router(projects_router, prefix=settings.api_v1_prefix)
    application.include_router(analysis_router, prefix=settings.api_v1_prefix)
    application.include_router(business_plan_router, prefix=settings.api_v1_prefix)
    application.include_router(canvas_router, prefix=settings.api_v1_prefix)
    application.include_router(finance_router, prefix=settings.api_v1_prefix)
    application.include_router(mentor_router, prefix=settings.api_v1_prefix)
    application.include_router(pitch_deck_router, prefix=settings.api_v1_prefix)
    application.include_router(reports_router, prefix=settings.api_v1_prefix)
    application.include_router(milestones_router, prefix=settings.api_v1_prefix)
    application.include_router(comparison_router, prefix=settings.api_v1_prefix)
    application.include_router(exports_router, prefix=settings.api_v1_prefix)

    return application


app = create_app()
