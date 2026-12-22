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

    async def _call_ollama(
        self,
        prompt: str,
        frame_base64: str | None,
        citations: list[ManualCitation],
    ) -> ProviderTurnResult:
        t0 = time.perf_counter()
        user_message: dict[str, Any] = {"role": "user", "content": prompt}
        if frame_base64:
            user_message["images"] = [frame_base64.split(",")[-1]]

        payload = {
            "model": settings.ollama_vision_model,
            "stream": False,
            "format": "json",
            "messages": [
                {"role": "system", "content": FIXLENS_SYSTEM_PROMPT},
                user_message,
            ],
        }

        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                f"{settings.ollama_base_url.rstrip('/')}/api/chat",
                json=payload,
            )
            resp.raise_for_status()
            body = resp.json()

        raw_text = body.get("message", {}).get("content", "{}")
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)
        return _parse_structured_payload(raw_text, citations, latency_ms)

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
            f"[LOCAL PRIVACY MODE — ZERO CLOUD EGRESS]\n"
            f"Scenario: {scenario}\n"
            f"Steps:\n{step_block}\n"
            f"Manual Context:\n{rag_block}\n"
            f"User: {user_text}\n"
            "Return strict FixLens JSON."
        )
        return await self._call_ollama(prompt, frame_base64, manual_citations)

    async def verify_step(
        self,
        *,
        step: RepairStep,
        frame_base64: str | None,
        manual_citations: list[ManualCitation],
    ) -> ProviderTurnResult:
        prompt = (
            f"Visually verify Step {step.index + 1}: {step.instruction}\n"
            f"Criteria: {step.verificationCriteria}\n"
            f"Return JSON with verify_step_index={step.index} if verified."
        )
        return await self._call_ollama(prompt, frame_base64, manual_citations)
