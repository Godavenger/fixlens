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


@app.get("/api/manuals", response_model=list[ManualSummary])
async def list_manuals() -> list[ManualSummary]:
    return manual_rag_service.list_manuals()


@app.get("/api/manuals/search", response_model=list[ManualCitation])
async def search_manuals(
    q: str = Query(..., min_length=1),
    manual_id: str | None = Query(default=None),
    top_k: int = Query(default=3, ge=1, le=8),
) -> list[ManualCitation]:
    return manual_rag_service.search(q, manual_id=manual_id, top_k=top_k)


@app.post("/api/manuals/upload", response_model=ManualSummary)
async def upload_manual(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    category: str = Form(default="Uploaded Manual"),
    manufacturer: str = Form(default="Custom Upload"),
) -> ManualSummary:
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only .pdf manual files are supported.")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")
    doc_title = (title or file.filename.rsplit(".", 1)[0]).strip()
    try:
        return manual_rag_service.ingest_pdf(
            data, title=doc_title, category=category, manufacturer=manufacturer
        )
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to parse PDF manual: {exc}") from exc


