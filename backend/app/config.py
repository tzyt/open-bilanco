from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://openbilanco:openbilanco@localhost:5432/openbilanco"
    cors_origins: str = "http://localhost:8080,http://localhost:3000"
    log_level: str = "INFO"
    kap_request_delay_sec: float = 0.5
    kap_timeout_sec: float = 25.0

    @property
    def cors_origin_list(self) -> List[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
