from __future__ import annotations

import secrets
import string
import time
import uuid
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

from app.providers.base import MultimodalProvider, ProviderTurnResult
from app.providers.demo_replay import DeterministicDemoProvider, build_scenario_steps
from app.providers.gemini_live import GeminiLiveProvider
from app.providers.local_ollama import LocalOllamaProvider
from app.schemas.events import (
    ConnectedDevice,
    CreateSessionRequest,
    ProviderMode,
    SafetyAlert,
    SessionRecord,
    Surface,
)
from app.services.agent_tools import (
    burn_annotations_onto_frame,
    draft_support_ticket,
    export_pdf_report,
    lookup_part,
)
from app.services.manual_rag import manual_rag_service


def _generate_pairing_code() -> str:
    alphabet = string.ascii_uppercase.replace("O", "").replace("I", "") + "23456789"
    return "".join(secrets.choice(alphabet) for _ in range(6))


@dataclass
class ActiveClient:
    client_id: str
    websocket: WebSocket
    surface: Surface
    role: str = "viewer"


@dataclass
class SessionRoom:
    record: SessionRecord
    clients: dict[str, ActiveClient] = field(default_factory=dict)
    latest_frame_b64: str | None = None
    pending_tools: dict[str, dict[str, Any]] = field(default_factory=dict)
    last_frame_relay_ms: float = 0.0


