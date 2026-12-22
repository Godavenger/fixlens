from __future__ import annotations

import time
from typing import Any

import httpx

from app.config import settings
from app.providers.base import FIXLENS_SYSTEM_PROMPT, MultimodalProvider, ProviderTurnResult
from app.providers.gemini_live import _parse_structured_payload
from app.schemas.events import ManualCitation, RepairStep


class LocalOllamaProvider(MultimodalProvider):
    """100% local / offline privacy mode powered by Ollama VLM + local STT/TTS hooks."""

    mode = "local_ollama"

    async def check_health(self) -> tuple[bool, list[str]]:
        try:
            async with httpx.AsyncClient(timeout=1.5) as client:
                resp = await client.get(f"{settings.ollama_base_url.rstrip('/')}/api/tags")
                resp.raise_for_status()
                payload = resp.json()
                models = [m.get("name", "") for m in payload.get("models", []) if m.get("name")]
                return True, models
        except Exception:
            return False, []

