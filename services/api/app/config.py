from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # AI Providers
    gemini_api_key: str = ""
    gemini_live_model: str = "gemini-2.5-flash-native-audio-preview-09-2025"
    gemini_vision_model: str = "gemini-2.5-flash"
    gemini_embed_model: str = "text-embedding-004"

    ollama_base_url: str = "http://localhost:11434"
    ollama_vision_model: str = "qwen2.5-vl:7b"
    ollama_embed_model: str = "nomic-embed-text"
    whisper_model_size: str = "base.en"

    # Supabase (optional — local in-memory/disk fallback enabled automatically)
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_storage_bucket: str = "fixlens-artifacts"

    # Server
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = (
        "http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173,"
        "capacitor://localhost,http://localhost"
    )

    # Local artifact storage
    storage_dir: Path = Path(__file__).resolve().parent.parent / "local_storage"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def has_gemini_key(self) -> bool:
        key = self.gemini_api_key.strip()
        return bool(key) and key != "your_google_ai_studio_api_key_here"


settings = Settings()
settings.storage_dir.mkdir(parents=True, exist_ok=True)
(settings.storage_dir / "snapshots").mkdir(parents=True, exist_ok=True)
(settings.storage_dir / "reports").mkdir(parents=True, exist_ok=True)
(settings.storage_dir / "manuals").mkdir(parents=True, exist_ok=True)
