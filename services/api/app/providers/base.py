from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

from app.schemas.events import (
    ManualCitation,
    ProviderMode,
    RepairStep,
    SafetyAlert,
    SpatialAnnotation,
)

FIXLENS_SYSTEM_PROMPT = """You are FixLens, an expert live visual hardware repair & software troubleshooting technician.
You receive real-time video frames (camera or desktop screen) plus user speech/text and manual excerpts.

STRICT RULES:
1. SAFETY FIRST: If you see exposed live mains wires, frayed insulation, swollen lithium batteries, burn marks, or hot components without unplugging, immediately return safety_alert.active = true with a clear hazard and actionRequired.
2. SPATIAL GROUNDING: Always return precise normalized 2D bounding boxes in [ymin, xmin, ymax, xmax] format (0..1000 scale) pointing directly at the relevant port, LED, pin, cable, or desktop UI button.
3. VISUAL STEP VERIFICATION: Guide one concrete step at a time. Confirm visually before marking a step verified.
4. MANUAL CITATIONS: Ground instructions in the supplied manual excerpts and cite exact page numbers.
5. RESPONSE FORMAT: Output strict JSON with keys:
   {
     "spoken_reply": string,
     "annotations": [{"id": string, "box_2d": [ymin, xmin, ymax, xmax], "label": string, "kind": "bbox"|"arrow"|"point"|"hazard", "severity": "info"|"caution"|"critical"}],
     "safety_alert": {"active": boolean, "hazard": string, "actionRequired": string, "box_2d": [ymin, xmin, ymax, xmax] | null} | null,
     "verify_step_index": number | null,
     "propose_tool": {"name": "lookup_part"|"draft_support_ticket"|"export_pdf_report", "summary": string, "args": object} | null,
     "device_command": {"action": "toggle_torch"|"vibrate", "value": boolean} | null
   }
"""


@dataclass
class ProviderTurnResult:
    spoken_reply: str
    annotations: list[SpatialAnnotation] = field(default_factory=list)
    safety_alert: SafetyAlert | None = None
    updated_steps: list[RepairStep] | None = None
    verify_step_index: int | None = None
    citation: ManualCitation | None = None
    proposed_tool: dict[str, Any] | None = None
    device_command: dict[str, Any] | None = None
    latency_ms: float = 0.0
    fallback_reason: str | None = None


class MultimodalProvider(ABC):
    mode: ProviderMode

    @abstractmethod
    async def analyze_turn(
        self,
        *,
        user_text: str,
        frame_base64: str | None,
        manual_citations: list[ManualCitation],
        current_steps: list[RepairStep],
        scenario: str,
    ) -> ProviderTurnResult:
        """Processes a multimodal turn (text/voice transcript + latest frame + RAG context)."""

    @abstractmethod
    async def verify_step(
        self,
        *,
        step: RepairStep,
        frame_base64: str | None,
        manual_citations: list[ManualCitation],
    ) -> ProviderTurnResult:
        """Visually checks whether the active repair step criteria are satisfied."""
