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


def test_preseeded_manuals_and_pdf_upload_rag():
    res = client.get("/api/manuals")
    assert res.status_code == 200
    manuals = res.json()
    assert len(manuals) >= 3

    search = client.get("/api/manuals/search", params={"q": "blinking amber WAN port", "manual_id": "router-ax6000"})
    assert search.status_code == 200
    hits = search.json()
    assert len(hits) >= 1
    assert hits[0]["page"] == 11

    pdf_bytes = _make_sample_pdf_bytes("Quantum Espresso Valve Error E42: Unplug AC and descale boiler.")
    up = client.post(
        "/api/manuals/upload",
        files={"file": ("espresso-manual.pdf", pdf_bytes, "application/pdf")},
        data={"title": "Espresso Pro Manual", "category": "Appliances"},
    )
    assert up.status_code == 200
    created = up.json()
    assert created["title"] == "Espresso Pro Manual"

    hit_up = client.get("/api/manuals/search", params={"q": "Error E42 descale boiler", "manual_id": created["id"]})
    assert hit_up.status_code == 200
    assert hit_up.json()[0]["page"] == 1


