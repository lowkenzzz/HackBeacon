from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "HackRadar API"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./hackradar.db"
    tinyfish_api_key: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    tinyfish_search_enabled: bool = True
    tinyfish_fetch_enabled: bool = True
    tinyfish_agent_enabled: bool = False
    max_search_queries: int = 6
    max_fetch_urls: int = 30
    max_agent_steps_per_search: int = 0
    search_cache_seconds: int = 900
    max_upload_mb: int = 8
    http_timeout_seconds: int = 35

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
