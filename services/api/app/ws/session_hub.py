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


class SessionHub:
    """Manages multi-device FixLens sessions, WebSocket room fanout, AI dispatch, and tool approval."""

    def __init__(self) -> None:
        self._rooms: dict[str, SessionRoom] = {}
        self._pairing_index: dict[str, str] = {}
        self.gemini_provider = GeminiLiveProvider()
        self.ollama_provider = LocalOllamaProvider()
        self.demo_provider = DeterministicDemoProvider()

    def create_session(self, req: CreateSessionRequest) -> SessionRecord:
        session_id = f"sess-{uuid.uuid4().hex[:8]}"
        pairing_code = _generate_pairing_code()
        while pairing_code in self._pairing_index:
            pairing_code = _generate_pairing_code()

        scenario = req.scenario or (
            "desktop_hud" if req.manualId == "desktop-net-obs" else "router_hardware"
        )
        manual_id = req.manualId or (
            "desktop-net-obs" if scenario == "desktop_hud" else "router-ax6000"
        )

        record = SessionRecord(
            sessionId=session_id,
            title=req.title,
            pairingCode=pairing_code,
            provider=req.provider,
            isGuest=req.isGuest,
            activeManualId=manual_id,
            scenario=scenario,
            steps=build_scenario_steps(scenario),
            createdAtMs=int(time.time() * 1000),
        )
        self._rooms[session_id] = SessionRoom(record=record)
        self._pairing_index[pairing_code] = session_id
        return record

    def get_session(self, session_id: str) -> SessionRecord | None:
        room = self._rooms.get(session_id)
        return room.record if room else None

    def get_room(self, session_id: str) -> SessionRoom | None:
        return self._rooms.get(session_id)

    def resolve_pairing_code(self, code: str) -> SessionRecord | None:
        normalized = code.strip().upper().replace("-", "").replace(" ", "")
        session_id = self._pairing_index.get(normalized)
        if not session_id:
            return None
        return self.get_session(session_id)

    def list_sessions(self) -> list[SessionRecord]:
        return [r.record for r in self._rooms.values()]

