from __future__ import annotations

import base64
import json
import time
import uuid
from typing import Any

from app.config import settings
from app.providers.base import FIXLENS_SYSTEM_PROMPT, MultimodalProvider, ProviderTurnResult
from app.schemas.events import (
    ManualCitation,
    RepairStep,
    SafetyAlert,
    SpatialAnnotation,
)


def _parse_structured_payload(
    raw_text: str,
    citations: list[ManualCitation],
    latency_ms: float,
) -> ProviderTurnResult:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        cleaned = "\n".join(lines[1:-1] if lines[-1].startswith("```") else lines[1:]).strip()

    try:
        data: dict[str, Any] = json.loads(cleaned)
    except json.JSONDecodeError:
        return ProviderTurnResult(
            spoken_reply=raw_text.strip() or "Frame analyzed.",
            citation=citations[0] if citations else None,
            latency_ms=latency_ms,
        )

    annotations: list[SpatialAnnotation] = []
    for raw_ann in data.get("annotations") or []:
        box = raw_ann.get("box_2d")
        if isinstance(box, list) and len(box) == 4:
            clamped = tuple(max(0, min(1000, int(v))) for v in box)
            annotations.append(
                SpatialAnnotation(
                    id=str(raw_ann.get("id") or f"ann-{uuid.uuid4().hex[:6]}"),
                    box_2d=clamped,  # type: ignore[arg-type]
                    label=str(raw_ann.get("label") or "Target"),
                    kind=raw_ann.get("kind", "bbox"),
                    severity=raw_ann.get("severity", "info"),
                )
            )

    safety_alert: SafetyAlert | None = None
    raw_safety = data.get("safety_alert")
    if isinstance(raw_safety, dict) and raw_safety.get("active"):
        raw_box = raw_safety.get("box_2d")
        box_tuple = (
            tuple(max(0, min(1000, int(v))) for v in raw_box)
            if isinstance(raw_box, list) and len(raw_box) == 4
            else None
        )
        safety_alert = SafetyAlert(
            active=True,
            hazard=str(raw_safety.get("hazard") or "Potential electrical or thermal hazard detected"),
            actionRequired=str(
                raw_safety.get("actionRequired") or "Pause and disconnect power before continuing."
            ),
            box_2d=box_tuple,  # type: ignore[arg-type]
        )

    return ProviderTurnResult(
        spoken_reply=str(data.get("spoken_reply") or "Ready for next step."),
        annotations=annotations,
        safety_alert=safety_alert,
        verify_step_index=data.get("verify_step_index"),
        citation=citations[0] if citations else None,
        proposed_tool=data.get("propose_tool"),
        device_command=data.get("device_command"),
        latency_ms=latency_ms,
    )


class GeminiLiveProvider(MultimodalProvider):
    """Cloud primary provider backed by Google GenAI SDK (Gemini Vision & Multimodal Live)."""

    mode = "gemini_live"

    def __init__(self) -> None:
        self._client = None
        if settings.has_gemini_key:
            try:
                from google import genai  # type: ignore[import-untyped]

                self._client = genai.Client(api_key=settings.gemini_api_key)
            except Exception:
                self._client = None

    def is_ready(self) -> bool:
        return self._client is not None

    async def _call_gemini(
        self,
        prompt: str,
        frame_base64: str | None,
        citations: list[ManualCitation],
    ) -> ProviderTurnResult:
        if self._client is None:
            raise RuntimeError("GEMINI_API_KEY not configured")

        from google.genai import types  # type: ignore[import-untyped]

        t0 = time.perf_counter()
        parts: list[Any] = [types.Part.from_text(text=prompt)]
        if frame_base64:
            raw = frame_base64.split(",")[-1]
            parts.append(
                types.Part.from_bytes(
                    data=base64.b64decode(raw),
                    mime_type="image/jpeg",
                )
            )

        response = await self._client.aio.models.generate_content(
            model=settings.gemini_vision_model,
            contents=[types.Content(role="user", parts=parts)],
            config=types.GenerateContentConfig(
                system_instruction=FIXLENS_SYSTEM_PROMPT,
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)
        return _parse_structured_payload(response.text or "{}", citations, latency_ms)

    async def analyze_turn(
        self,
        *,
        user_text: str,
        frame_base64: str | None,
        manual_citations: list[ManualCitation],
        current_steps: list[RepairStep],
        scenario: str,
    ) -> ProviderTurnResult:
        rag_block = "\n".join(
            f"- [{c.manualTitle} p.{c.page}]: {c.excerpt}" for c in manual_citations
        ) or "No manual excerpts matched."
        step_block = "\n".join(
            f"Step {s.index + 1} ({s.status}): {s.instruction}" for s in current_steps
        )
        prompt = (
            f"Scenario: {scenario}\n"
            f"Active Checklist:\n{step_block}\n\n"
            f"Manual RAG Context:\n{rag_block}\n\n"
            f"User says: {user_text}\n"
            "Analyze the attached frame (if present) and respond with strict FixLens JSON."
        )
        return await self._call_gemini(prompt, frame_base64, manual_citations)

    async def verify_step(
        self,
        *,
        step: RepairStep,
        frame_base64: str | None,
        manual_citations: list[ManualCitation],
    ) -> ProviderTurnResult:
        prompt = (
            f"Verify Step {step.index + 1}: {step.instruction}\n"
            f"Visual Verification Criteria: {step.verificationCriteria}\n"
            f"If criteria are met in the frame, set verify_step_index = {step.index} "
            "and highlight the verified area with a green/info annotation. Otherwise guide the correction."
        )
        return await self._call_gemini(prompt, frame_base64, manual_citations)
