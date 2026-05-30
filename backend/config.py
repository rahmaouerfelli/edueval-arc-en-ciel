import os
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parent

class Settings(BaseSettings):
    groq_api_key: str = ""
    groq_api_url: str = "https://api.groq.com/openai/v1/chat/completions"
    groq_model: str = "llama-3.3-70b-versatile"
    groq_timeout_seconds: float = 60.0
    individual_ai_timeout_seconds: float = 75.0
    groq_max_retries: int = 3
    groq_retry_backoff_seconds: float = 2.0
    sqlite_file_name: str = "edueval_data.sqlite3"

    # Mistral AI (fundraising agent)
    mistral_api_key: str = ""
    mistral_api_url: str = "https://api.mistral.ai/v1/chat/completions"
    mistral_model: str = "mistral-small-latest"
    mistral_timeout_seconds: float = 60.0
    mistral_max_retries: int = 3
    mistral_retry_backoff_seconds: float = 2.0

    # Twilio WhatsApp
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_whatsapp_from: str = "whatsapp:+14155238886"
    whatsapp_digest_to: str = ""

    @property
    def excel_path(self) -> Path:
        local = BASE_DIR / "suivi_sections_1.xlsx"
        if local.exists():
            return local
        parent = BASE_DIR.parent / "suivi_sections_1.xlsx"
        if parent.exists():
            return parent
        raise FileNotFoundError(
            f"Fichier Excel introuvable.\n"
            f"Cherché dans :\n  {local}\n  {parent}"
        )

    @property
    def sqlite_path(self) -> Path:
        return BASE_DIR / "data" / self.sqlite_file_name

    # Email sending (Gmail SMTP)
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    president_email: str = ""

    fundraising_scan_interval_hours: int = 6
    fundraising_org_name: str = "Arc en Ciel"

    app_name: str = "EduEval MVP"
    debug: bool = True

    @field_validator("debug", mode="before")
    @classmethod
    def _normalize_debug(cls, value):
        if isinstance(value, str):
            normalized = value.strip().lower()
            if normalized in {"release", "prod", "production"}:
                return False
            if normalized in {"debug", "dev", "development"}:
                return True
        return value

    @field_validator("groq_api_key", mode="before")
    @classmethod
    def _normalize_groq_api_key(cls, value):
        if isinstance(value, str) and value.strip():
            return value
        legacy_value = os.getenv("OLLAMA_API_KEY", "")
        return legacy_value.strip() if isinstance(legacy_value, str) else legacy_value

    class Config:
        env_file = str(BASE_DIR / ".env")

settings = Settings()
