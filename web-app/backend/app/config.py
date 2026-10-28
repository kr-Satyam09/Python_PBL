from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    env: str = "development"
    jwt_secret: str                      # no default: startup fails if missing
    jwt_expire_minutes: int = 60
    database_url: str = "sqlite:///./dev.db"
    cookie_secure: bool = True
    cookie_samesite: str = "lax"
    cors_origins: str = "http://localhost:5173"
    redis_url: str | None = None
    model_dir: str = "saved_model"
    admin_email: str | None = None
    admin_password: str | None = None
    static_dir: str = "static"           # built frontend; served by this same app when present

    @field_validator("database_url")
    @classmethod
    def _driver(cls, v):   # hosts hand out postgres:// or postgresql://; SQLAlchemy needs the psycopg driver name
        for p in ("postgres://", "postgresql://"):
            if v.startswith(p): return "postgresql+psycopg://" + v[len(p):]
        return v

    @property
    def origins(self): return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

settings = Settings()
if len(settings.jwt_secret) < 32:
    raise RuntimeError("JWT_SECRET must be at least 32 characters.")
