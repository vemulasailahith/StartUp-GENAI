from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app


def test_health_endpoint_returns_ok() -> None:
    app = create_app()
    client = TestClient(app)

    response = client.get("/health")

    assert response.status_code == 200
    payload = response.json()
    settings = get_settings()
    assert payload == {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.environment,
        "api_prefix": settings.api_v1_prefix,
    }


def test_swagger_docs_and_openapi_accessible() -> None:
    app = create_app()
    client = TestClient(app)

    docs_response = client.get("/docs")
    assert docs_response.status_code == 200
    assert "swagger" in docs_response.text.lower()

    openapi_response = client.get("/openapi.json")
    assert openapi_response.status_code == 200
    schema = openapi_response.json()
    assert "/health" in schema["paths"]


def test_cors_origins_parsing() -> None:
    settings = Settings(
        allowed_origins="http://localhost:3000, https://example.com , "
    )
    assert settings.cors_origins == [
        "http://localhost:3000",
        "https://example.com",
    ]
