from __future__ import annotations

import importlib.util
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.config import settings
from app.schemas.events import (
    CreateSessionRequest,
    JoinSessionRequest,
    ManualCitation,
    ManualSummary,
    ProviderHealth,
    SessionRecord,
    Surface,
)
from app.services.agent_tools import draft_support_ticket, export_pdf_report, lookup_part
from app.services.manual_rag import manual_rag_service
from app.ws.session_hub import session_hub

app = FastAPI(
    title="FixLens Realtime Multimodal API",
    version="1.0.0",
    description="WebSocket session hub, Gemini Live + Local Ollama multimodal providers, page-cited PDF Manual RAG, and agentic diagnostic tools.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "fixlens-api"}


@app.get("/api/providers/health", response_model=ProviderHealth)
async def providers_health() -> ProviderHealth:
    ollama_ok, models = await session_hub.ollama_provider.check_health()
    whisper_ok = importlib.util.find_spec("faster_whisper") is not None
    gemini_ok = session_hub.gemini_provider.is_ready()

    recommended = (
        "gemini_live" if gemini_ok else ("local_ollama" if ollama_ok else "demo_replay")
    )
    return ProviderHealth(
        geminiConfigured=gemini_ok,
        ollamaReachable=ollama_ok,
        ollamaModels=models,
        whisperAvailable=whisper_ok,
        demoReplayReady=True,
        recommendedDefault=recommended,
    )


