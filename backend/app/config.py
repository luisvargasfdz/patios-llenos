import json
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Database
    DATABASE_URL: str

    # JWT
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # OpenAI
    OPENAI_API_KEY: str = ""

    # App
    DEBUG: bool = False
    ALLOWED_ORIGINS: list[str] = ["http://localhost:3000"]
    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_SIZE_MB: int = 10

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)

    def model_post_init(self, __context):
        # Permite leer ALLOWED_ORIGINS como JSON string en .env
        if isinstance(self.ALLOWED_ORIGINS, str):
            try:
                object.__setattr__(self, "ALLOWED_ORIGINS", json.loads(self.ALLOWED_ORIGINS))
            except (json.JSONDecodeError, TypeError):
                object.__setattr__(self, "ALLOWED_ORIGINS", [self.ALLOWED_ORIGINS])


settings = Settings()
