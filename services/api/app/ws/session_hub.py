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

    async def register_client(
        self,
        session_id: str,
        websocket: WebSocket,
        surface: Surface,
        role: str = "viewer",
    ) -> ActiveClient:
        room = self._rooms.get(session_id)
        if room is None:
            record = self.create_session(
                CreateSessionRequest(title="Instant FixLens Session", surface=surface)
            )
            self._rooms[session_id] = self._rooms.pop(record.sessionId)
            self._rooms[session_id].record.sessionId = session_id
            room = self._rooms[session_id]

        client_id = f"{surface}-{uuid.uuid4().hex[:5]}"
        client = ActiveClient(
            client_id=client_id,
            websocket=websocket,
            surface=surface,
            role=role,
        )
        room.clients[client_id] = client
        await self.broadcast_state(session_id)
        return client

    async def unregister_client(self, session_id: str, client_id: str) -> None:
        room = self._rooms.get(session_id)
        if not room:
            return
        room.clients.pop(client_id, None)
        if room.clients:
            await self.broadcast_state(session_id)

    async def broadcast(
        self,
        session_id: str,
        event: dict[str, Any],
        exclude_client_id: str | None = None,
    ) -> None:
        room = self._rooms.get(session_id)
        if not room:
            return
        dead: list[str] = []
        for cid, client in list(room.clients.items()):
            if exclude_client_id and cid == exclude_client_id:
                continue
            try:
                await client.websocket.send_json(event)
            except Exception:
                dead.append(cid)
        for cid in dead:
            room.clients.pop(cid, None)

    async def broadcast_state(self, session_id: str) -> None:
        room = self._rooms.get(session_id)
        if not room:
            return
        devices = [
            ConnectedDevice(
                clientId=c.client_id,
                surface=c.surface,
                role="camera_source" if c.role == "camera_source" else "viewer",
            ).model_dump()
            for c in room.clients.values()
        ]
        await self.broadcast(
            session_id,
            {
                "type": "session.state",
                "sessionId": room.record.sessionId,
                "title": room.record.title,
                "pairingCode": room.record.pairingCode,
                "provider": room.record.provider,
                "connectedDevices": devices,
                "steps": [s.model_dump() for s in room.record.steps],
                "activeManualId": room.record.activeManualId,
            },
        )

    def _select_provider(self, mode: ProviderMode) -> tuple[MultimodalProvider, str | None]:
        if mode == "gemini_live":
            if self.gemini_provider.is_ready():
                return self.gemini_provider, None
            return (
                self.demo_provider,
                "GEMINI_API_KEY not configured — automatically running Deterministic Demo Replay failover.",
            )
        if mode == "local_ollama":
            return self.ollama_provider, None
        return self.demo_provider, None

    async def _dispatch_turn_result(
        self,
        room: SessionRoom,
        result: ProviderTurnResult,
        effective_provider: ProviderMode,
        fallback_reason: str | None = None,
    ) -> None:
        sid = room.record.sessionId
        ollama_ok, _ = await self.ollama_provider.check_health()

        await self.broadcast(
            sid,
            {
                "type": "provider.status",
                "provider": effective_provider,
                "latencyMs": result.latency_ms,
                "offlineReady": ollama_ok,
                "fallbackReason": fallback_reason or result.fallback_reason,
            },
        )

        # Transcript
        await self.broadcast(
            sid,
            {
                "type": "ai.transcript",
                "id": f"msg-{uuid.uuid4().hex[:7]}",
                "role": "assistant",
                "text": result.spoken_reply,
                "final": True,
                "citation": result.citation.model_dump() if result.citation else None,
                "timestampMs": int(time.time() * 1000),
            },
        )

        # Annotations
        if result.annotations:
            room.record.annotations = result.annotations
            await self.broadcast(
                sid,
                {
                    "type": "ar.annotations",
                    "annotations": [a.model_dump() for a in result.annotations],
                    "frameRefMs": int(time.time() * 1000),
                },
            )

        # Safety guardrail
        if result.safety_alert and result.safety_alert.active:
            room.record.safetyAlert = result.safety_alert
            await self.broadcast(
                sid,
                {"type": "safety.alert", **result.safety_alert.model_dump()},
            )

        # Step verification advancement
        if result.verify_step_index is not None:
            idx = result.verify_step_index
            for step in room.record.steps:
                if step.index == idx:
                    step.status = "verified"
                    _, snap_url = burn_annotations_onto_frame(
                        room.latest_frame_b64, room.record.annotations, sid
                    )
                    step.verifiedSnapshotUrl = snap_url
                    await self.broadcast(sid, {"type": "step.updated", "step": step.model_dump()})
                elif step.index == idx + 1 and step.status == "pending":
                    step.status = "active"
                    await self.broadcast(sid, {"type": "step.updated", "step": step.model_dump()})

        # Device hardware command (e.g. Android torch / haptics)
        if result.device_command:
            await self.broadcast(
                sid,
                {
                    "type": "device.command_relay",
                    "action": result.device_command.get("action", "vibrate"),
                    "value": result.device_command.get("value", True),
                    "origin": "web",
                },
            )

        # Proposed agentic post-diagnosis tool
        if result.proposed_tool:
            call_id = f"tool-{uuid.uuid4().hex[:7]}"
            room.pending_tools[call_id] = result.proposed_tool
            await self.broadcast(
                sid,
                {
                    "type": "tool.proposed",
                    "toolCallId": call_id,
                    "name": result.proposed_tool["name"],
                    "summary": result.proposed_tool.get("summary", result.proposed_tool["name"]),
                    "args": result.proposed_tool.get("args", {}),
                },
            )

    async def handle_client_event(
        self,
        session_id: str,
        client: ActiveClient,
        event: dict[str, Any],
    ) -> None:
        room = self._rooms.get(session_id)
        if not room:
            return
        etype = event.get("type")

        if etype == "session.config":
            new_provider = event.get("provider", room.record.provider)
            room.record.provider = new_provider
            if event.get("manualId"):
                room.record.activeManualId = event["manualId"]
            if event.get("scenario"):
                room.record.scenario = event["scenario"]
                room.record.steps = build_scenario_steps(room.record.scenario)
                room.record.annotations = []
            await self.broadcast_state(session_id)
            return

        if etype == "media.frame":
            data_b64 = event.get("dataBase64", "")
            if data_b64:
                room.latest_frame_b64 = data_b64
                now = time.perf_counter() * 1000
                if now - room.last_frame_relay_ms >= 200:
                    room.last_frame_relay_ms = now
                    await self.broadcast(
                        session_id,
                        {
                            "type": "media.preview_frame",
                            "fromSurface": client.surface,
                            "timestampMs": event.get("timestampMs", int(time.time() * 1000)),
                            "dataBase64": data_b64,
                            "width": event.get("width", 640),
                            "height": event.get("height", 360),
                        },
                        exclude_client_id=client.client_id,
                    )
            return

        if etype == "device.command":
            await self.broadcast(
                session_id,
                {
                    "type": "device.command_relay",
                    "action": event.get("action", "toggle_torch"),
                    "value": event.get("value"),
                    "origin": client.surface,
                },
                exclude_client_id=client.client_id,
            )
            return

        if etype == "safety.acknowledge":
            room.record.safetyAlert = SafetyAlert(
                active=False, hazard="", actionRequired=""
            )
            await self.broadcast(
                session_id,
                {
                    "type": "safety.alert",
                    "active": False,
                    "hazard": "",
                    "actionRequired": "",
                },
            )
            await self.broadcast(
                session_id,
                {
                    "type": "ai.transcript",
                    "id": f"sys-{uuid.uuid4().hex[:6]}",
                    "role": "system",
                    "text": "Safety clearance confirmed by operator. Visual guidance resumed.",
                    "final": True,
                    "timestampMs": int(time.time() * 1000),
                },
            )
            return

        if etype == "demo.trigger":
            scenario = event.get("scenario", "router_hardware")
            if scenario == "safety_halt":
                prompt = "Inspect exposed live DC wire hazard near the power rail"
            elif scenario == "desktop_hud":
                room.record.scenario = "desktop_hud"
                room.record.title = "OBS Studio & Windows Network HUD Fix"
                room.record.activeManualId = "desktop-net-obs"
                room.record.steps = build_scenario_steps("desktop_hud")
                await self.broadcast_state(session_id)
                prompt = "Analyze my OBS Studio output encoder settings on desktop screen"
            else:
                room.record.scenario = "router_hardware"
                room.record.title = "NetCore AX6000 Hardware Repair"
                room.record.activeManualId = "router-ax6000"
                room.record.steps = build_scenario_steps("router_hardware")
                await self.broadcast_state(session_id)
                prompt = "My router has a blinking amber light and won't connect to internet"

            citations = manual_rag_service.search(prompt, manual_id=room.record.activeManualId)
            result = await self.demo_provider.analyze_turn(
                user_text=prompt,
                frame_base64=room.latest_frame_b64,
                manual_citations=citations,
                current_steps=room.record.steps,
                scenario=room.record.scenario,
            )
            await self._dispatch_turn_result(room, result, "demo_replay")
            return

        if etype == "user.text_turn":
            text = str(event.get("text", "")).strip()
            if not text:
                return
            await self.broadcast(
                session_id,
                {
                    "type": "ai.transcript",
                    "id": f"usr-{uuid.uuid4().hex[:7]}",
                    "role": "user",
                    "text": text,
                    "final": True,
                    "timestampMs": int(time.time() * 1000),
                },
            )
            citations = manual_rag_service.search(text, manual_id=room.record.activeManualId)
            provider, fallback = self._select_provider(room.record.provider)
            effective_mode: ProviderMode = provider.mode
            try:
                result = await provider.analyze_turn(
                    user_text=text,
                    frame_base64=room.latest_frame_b64,
                    manual_citations=citations,
                    current_steps=room.record.steps,
                    scenario=room.record.scenario,
                )
            except Exception as exc:
                fallback = f"{provider.mode} unavailable ({exc.__class__.__name__}) — seamlessly failed over to Deterministic Demo Replay."
                effective_mode = "demo_replay"
                result = await self.demo_provider.analyze_turn(
                    user_text=text,
                    frame_base64=room.latest_frame_b64,
                    manual_citations=citations,
                    current_steps=room.record.steps,
                    scenario=room.record.scenario,
                )
            await self._dispatch_turn_result(room, result, effective_mode, fallback)
            return

        if etype == "step.confirm_request":
            step_index = int(event.get("stepIndex", 0))
            target_step = next((s for s in room.record.steps if s.index == step_index), None)
            if not target_step:
                return
            target_step.status = "verifying"
            await self.broadcast(session_id, {"type": "step.updated", "step": target_step.model_dump()})

            citations = manual_rag_service.search(
                target_step.instruction, manual_id=room.record.activeManualId
            )
            provider, fallback = self._select_provider(room.record.provider)
            effective_mode = provider.mode
            try:
                result = await provider.verify_step(
                    step=target_step,
                    frame_base64=room.latest_frame_b64,
                    manual_citations=citations,
                )
            except Exception as exc:
                fallback = f"{provider.mode} unavailable ({exc.__class__.__name__}) — verified via Demo Failover."
                effective_mode = "demo_replay"
                result = await self.demo_provider.verify_step(
                    step=target_step,
                    frame_base64=room.latest_frame_b64,
                    manual_citations=citations,
                )
            await self._dispatch_turn_result(room, result, effective_mode, fallback)
            return

        if etype == "tool.approve":
            call_id = str(event.get("toolCallId", ""))
            approved = bool(event.get("approved", False))
            tool_spec = room.pending_tools.pop(call_id, None)
            if not tool_spec:
                return
            if not approved:
                await self.broadcast(
                    session_id,
                    {
                        "type": "tool.result",
                        "toolCallId": call_id,
                        "name": tool_spec["name"],
                        "result": {"dismissed": True},
                    },
                )
                return

            name = tool_spec["name"]
            args = tool_spec.get("args", {})
            if name == "lookup_part":
                res = lookup_part(
                    str(args.get("part_query", "12V 1.5A DC Barrel Power Adapter")),
                    str(args.get("device_model", room.record.title)),
                )
                room.record.tickets.append(res)
            elif name == "draft_support_ticket":
                res = draft_support_ticket(
                    room.record,
                    str(args.get("issue_summary", room.record.title)),
                    room.latest_frame_b64,
                )
                room.record.tickets.append(res)
            elif name == "export_pdf_report":
                _, pdf_url = export_pdf_report(room.record, room.latest_frame_b64)
                res = {"pdfUrl": pdf_url, "sessionId": session_id}
            else:
                res = {"error": f"Unknown tool: {name}"}

            await self.broadcast(
                session_id,
                {
                    "type": "tool.result",
                    "toolCallId": call_id,
                    "name": name,
                    "result": res,
                },
            )


session_hub = SessionHub()
