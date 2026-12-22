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


