from __future__ import annotations

import io
from fastapi.testclient import TestClient
from reportlab.pdfgen import canvas

from app.main import app


client = TestClient(app)


def _make_sample_pdf_bytes(text: str) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(72, 720, text)
    c.showPage()
    c.save()
    return buf.getvalue()


def test_health_and_provider_status():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    prov = client.get("/api/providers/health")
    assert prov.status_code == 200
    body = prov.json()
    assert body["demoReplayReady"] is True
    assert body["recommendedDefault"] in ("gemini_live", "local_ollama", "demo_replay")


