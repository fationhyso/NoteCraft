from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Notecraft"
    data_dir: Path = Path("./data")
    database_url: str | None = None
    jwt_secret: str | None = None
    jwt_expire_days: int = 7
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    allow_signup: bool = True
    static_dir: Path = Path("./static")
    max_upload_mb: int = 10

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def db_url(self) -> str:
        if self.database_url:
            return self.database_url
        # Installations from before the rename keep their existing database file.
        legacy = self.data_dir / "studyos.db"
        current = self.data_dir / "notecraft.db"
        return f"sqlite:///{legacy if legacy.exists() and not current.exists() else current}"

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"

    def ensure_directories(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.uploads_dir.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
