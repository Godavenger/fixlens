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


@app.post("/api/sessions", response_model=SessionRecord)
async def create_session(req: CreateSessionRequest) -> SessionRecord:
    return session_hub.create_session(req)


@app.get("/api/sessions", response_model=list[SessionRecord])
async def list_sessions() -> list[SessionRecord]:
    return session_hub.list_sessions()


@app.post("/api/sessions/join", response_model=SessionRecord)
async def join_session(req: JoinSessionRequest) -> SessionRecord:
    record = session_hub.resolve_pairing_code(req.pairingCode)
    if not record:
        raise HTTPException(status_code=404, detail="Pairing code not found or expired.")
    return record


@app.get("/api/sessions/{session_id}", response_model=SessionRecord)
async def get_session(session_id: str) -> SessionRecord:
    record = session_hub.get_session(session_id)
    if not record:
        raise HTTPException(status_code=404, detail="Session not found.")
    return record


@app.post("/api/sessions/{session_id}/tools/lookup-part")
async def api_lookup_part(session_id: str, part_query: str = Query(..., min_length=2)) -> dict:
    record = session_hub.get_session(session_id)
    if not record:
        raise HTTPException(status_code=404, detail="Session not found.")
    result = lookup_part(part_query, record.title)
    record.tickets.append(result)
    return result


@app.post("/api/sessions/{session_id}/tools/draft-ticket")
async def api_draft_ticket(
    session_id: str, issue_summary: str = Query(default="Hardware diagnostic escalation")
) -> dict:
    room = session_hub.get_room(session_id)
    if not room:
        raise HTTPException(status_code=404, detail="Session not found.")
    ticket = draft_support_ticket(room.record, issue_summary, room.latest_frame_b64)
    room.record.tickets.append(ticket)
    return ticket


@app.post("/api/sessions/{session_id}/report")
async def api_export_report(session_id: str) -> dict[str, str]:
    room = session_hub.get_room(session_id)
    if not room:
        raise HTTPException(status_code=404, detail="Session not found.")
    _, pdf_url = export_pdf_report(room.record, room.latest_frame_b64)
    return {"pdfUrl": pdf_url, "sessionId": session_id}


@app.get("/api/artifacts/{kind}/{filename}")
async def get_artifact(
    kind: Literal["snapshots", "reports"],
    filename: str,
) -> FileResponse:
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    target = settings.storage_dir / kind / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail="Artifact not found.")
    media_type = "application/pdf" if kind == "reports" else "image/png"
    return FileResponse(path=target, media_type=media_type, filename=filename)


@app.websocket("/ws/sessions/{session_id}")
async def session_websocket(
    websocket: WebSocket,
    session_id: str,
    surface: Surface = Query(default="web"),
    role: Literal["viewer", "camera_source"] = Query(default="viewer"),
) -> None:
    await websocket.accept()
    client = await session_hub.register_client(session_id, websocket, surface=surface, role=role)
    try:
        while True:
            payload = await websocket.receive_json()
            if isinstance(payload, dict):
                await session_hub.handle_client_event(session_id, client, payload)
    except WebSocketDisconnect:
        await session_hub.unregister_client(session_id, client.client_id)
    except Exception:
        await session_hub.unregister_client(session_id, client.client_id)
