from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "智能数据分析平台 API"
    api_prefix: str = "/api"
    debug: bool = False
    cors_allow_origins: list[str] = [
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    ]
    app_sqlite_path: Path = BASE_DIR / "data" / "app.db"
    analytics_sqlite_path: Path = BASE_DIR / "data" / "analytics.db"
    dashscope_api_key: str = ""
    dashscope_base_url: str = "https://dashscope.aliyuncs.com/compatible-mode/v1"
    qwen_model_name: str = "qwen3-max"
    query_timeout_seconds: int = 5
    query_row_limit: int = 50
    memory_window_size: int = 6

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
