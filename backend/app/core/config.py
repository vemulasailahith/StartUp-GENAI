from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = Field(default="StartupGen AI API")
    app_version: str = Field(default="0.1.0")
    app_description: str = Field(
        default="Backend API for StartupGen AI — AI-Based Startup Idea Validation and Business Plan Generator."
    )
    environment: Literal["development", "staging", "production", "test"] = Field(
        default="development"
    )
    debug: bool = Field(default=True)
    api_v1_prefix: str = Field(default="/api/v1")

    # Server
    host: str = Field(default="127.0.0.1")
    port: int = Field(default=8000, ge=1, le=65535)

    # CORS (comma-separated string in .env)
    allowed_origins: str = Field(
        default="http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173"
    )
    allowed_origin_regex: str = Field(default="")

    # Demo account seeding & one-click testing login
    seed_demo_user: bool = Field(default=True)
    enable_demo_login: bool = Field(default=True)
    demo_user_email: str = Field(default="demo@startupgen.ai")
    demo_user_password: str = Field(default="DemoPass123!")
    demo_user_name: str = Field(default="Alex Rivera")

    # Database (MongoDB Atlas — Phase 2)
    mongodb_uri: str = Field(default="")
    mongodb_database: str = Field(default="startupgen_ai")
    mongodb_server_selection_timeout_ms: int = Field(default=5000, ge=100)
    mongodb_connect_timeout_ms: int = Field(default=5000, ge=100)
    mongodb_socket_timeout_ms: int = Field(default=10000, ge=100)

    # Authentication (configured in Phase 3)
    jwt_secret_key: str = Field(default="")
    jwt_algorithm: str = Field(default="HS256")
    access_token_expire_minutes: int = Field(default=60, ge=1)

    # AI Inference (GroqCloud primary, optional local Ollama, legacy HF fallback)
    ai_provider: Literal["groq", "ollama", "huggingface"] = Field(default="groq")
    ai_timeout_seconds: float | None = Field(default=None, gt=0, le=300)
    ai_max_retries: int | None = Field(default=None, ge=0, le=5)
    ai_max_tokens: int | None = Field(default=None, ge=100, le=8192)

    groq_api_key: str = Field(default="")
    groq_model_id: str = Field(default="openai/gpt-oss-20b")
    groq_base_url: str = Field(default="https://api.groq.com/openai/v1")

    ollama_base_url: str = Field(default="http://localhost:11434/v1")
    ollama_model_id: str = Field(default="qwen3:8b")

    huggingface_api_key: str = Field(default="")
    huggingface_model_id: str = Field(default="Qwen/Qwen3.5-9B")
    huggingface_base_url: str = Field(
        default="https://router.huggingface.co/v1"
    )
    huggingface_timeout_seconds: float = Field(default=60.0, gt=0, le=300)
    huggingface_max_retries: int = Field(default=2, ge=0, le=5)
    huggingface_max_tokens: int = Field(default=1500, ge=100, le=8192)

    # External Web Research (Tavily REST API — Phase 8)
    tavily_api_key: str = Field(default="")
    tavily_base_url: str = Field(default="https://api.tavily.com")
    tavily_max_results: int = Field(default=5, ge=1, le=10)
    tavily_timeout_seconds: float = Field(default=20.0, gt=0, le=120)
    tavily_search_depth: Literal["basic", "advanced"] = Field(default="basic")

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip().rstrip("/")
            for origin in self.allowed_origins.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
