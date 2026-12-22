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


def test_session_qr_pairing_and_websocket_fanout_and_pdf_export():
    created = client.post(
        "/api/sessions",
        json={"title": "Router Repair Test", "surface": "desktop", "provider": "demo_replay"},
    )
    assert created.status_code == 200
    sess = created.json()
    sid = sess["sessionId"]
    code = sess["pairingCode"]
    assert len(code) == 6

    joined = client.post(
        "/api/sessions/join",
        json={"pairingCode": code, "surface": "android", "role": "camera_source"},
    )
    assert joined.status_code == 200
    assert joined.json()["sessionId"] == sid

    with client.websocket_connect(f"/ws/sessions/{sid}?surface=desktop&role=viewer") as ws_desk:
        state_msg = ws_desk.receive_json()
        assert state_msg["type"] == "session.state"
        assert len(state_msg["steps"]) == 3

        # Trigger safety alert turn (emits transcript, ar.annotations, safety.alert, device.command_relay)
        ws_desk.send_json({"type": "user.text_turn", "text": "I see an exposed live wire sparking!"})
        received_types = set()
        for _ in range(8):
            msg = ws_desk.receive_json()
            received_types.add(msg["type"])
            if {"safety.alert", "ar.annotations", "device.command_relay"}.issubset(received_types):
                break
        assert "safety.alert" in received_types
        assert "ar.annotations" in received_types
        assert "device.command_relay" in received_types

        # Acknowledge safety clearance
        ws_desk.send_json({"type": "safety.acknowledge"})
        cleared = None
        for _ in range(4):
            msg = ws_desk.receive_json()
            if msg["type"] == "safety.alert":
                cleared = msg
                break
        assert cleared is not None
        assert cleared["active"] is False

        # Verify step 0
        ws_desk.send_json({"type": "step.confirm_request", "stepIndex": 0})
        saw_verified = False
        for _ in range(8):
            msg = ws_desk.receive_json()
            if msg["type"] == "step.updated" and msg["step"]["index"] == 0 and msg["step"]["status"] == "verified":
                saw_verified = True
                break
        assert saw_verified is True

    # Test Ticket & PDF Report artifact generation
    ticket = client.post(f"/api/sessions/{sid}/tools/draft-ticket", params={"issue_summary": "WAN amber blink"})
    assert ticket.status_code == 200
    snap_url = ticket.json()["snapshotUrl"]
    snap_res = client.get(snap_url)
    assert snap_res.status_code == 200
    assert snap_res.headers["content-type"] == "image/png"

    rep = client.post(f"/api/sessions/{sid}/report")
    assert rep.status_code == 200
    pdf_res = client.get(rep.json()["pdfUrl"])
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:4] == b"%PDF"
