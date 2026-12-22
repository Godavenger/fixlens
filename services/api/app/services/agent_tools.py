from __future__ import annotations

import base64
import io
import time
import urllib.parse
import uuid
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.config import settings
from app.schemas.events import SessionRecord, SpatialAnnotation


def lookup_part(part_query: str, device_model: str = "General Hardware") -> dict[str, Any]:
    """Returns structured specs, compatibility checklist, and live retailer search URLs."""
    q = part_query.strip()
    encoded = urllib.parse.quote_plus(q)
    lower = q.lower()

    if "12v" in lower or "adapter" in lower or "psu" in lower:
        sku = "NC-PSU-12V15A"
        price_range = "$11.99 – $16.50"
        specs = [
            "Output: 12V DC, 1.5A (18W minimum)",
            "Connector: 5.5mm x 2.1mm Barrel (Center Positive)",
            "Protection: UL-listed OVP / OCP / Short-Circuit",
        ]
    elif "ram" in lower or "ddr" in lower or "dimm" in lower:
        sku = "CRU-DDR4-3200-16G"
        price_range = "$29.99 – $38.00"
        specs = [
            "Capacity: 16GB Single / Dual Channel",
            "Speed: 3200 MT/s CL22 (1.2V)",
            "Verify notch alignment & motherboard QVL before seating",
        ]
    elif "ethernet" in lower or "cat6" in lower or "rj45" in lower:
        sku = "CABLE-CAT6-SHLD-2M"
        price_range = "$6.50 – $12.00"
        specs = [
            "Rating: Cat6a 10Gbps / 550MHz Pure Copper",
            "Snagless booted RJ45 locking tab",
            "Length: 2m patch cord",
        ]
    else:
        sku = f"FXL-{uuid.uuid4().hex[:6].upper()}"
        price_range = "$9.00 – $25.00"
        specs = [
            f"Matched for: {device_model}",
            "Confirm voltage/polarity and mechanical dimensions against OEM manual",
        ]

    return {
        "query": q,
        "sku": sku,
        "deviceModel": device_model,
        "estimatedPrice": price_range,
        "specs": specs,
        "retailers": [
            {"name": "iFixit", "url": f"https://www.ifixit.com/Search?query={encoded}"},
            {"name": "DigiKey", "url": f"https://www.digikey.com/en/products/result?keywords={encoded}"},
            {"name": "Amazon", "url": f"https://www.amazon.com/s?k={encoded}"},
        ],
    }


def _create_fallback_diagnostic_canvas() -> Image.Image:
    """Generates a clean technical diagnostic backdrop when no live video frame was supplied."""
    img = Image.new("RGB", (960, 540), color=(15, 20, 29))
    draw = ImageDraw.Draw(img)
    # Subtle grid
    for x in range(0, 960, 48):
        draw.line([(x, 0), (x, 540)], fill=(25, 34, 48), width=1)
    for y in range(0, 540, 48):
        draw.line([(0, y), (960, y)], fill=(25, 34, 48), width=1)
    # Stylized hardware board outline
    draw.rounded_rectangle([140, 120, 820, 420], radius=16, outline=(56, 75, 102), width=3, fill=(20, 28, 40))
    draw.rectangle([210, 220, 320, 310], outline=(34, 211, 238), width=2, fill=(14, 52, 68))
    draw.text((228, 256), "WAN 2.5G", fill=(186, 230, 253))
    draw.rectangle([360, 220, 620, 310], outline=(251, 191, 36), width=2, fill=(52, 42, 18))
    draw.text((435, 256), "LAN 1 - 4", fill=(254, 243, 199))
    draw.ellipse([660, 245, 700, 285], outline=(244, 63, 94), width=2, fill=(65, 20, 32))
    draw.text((642, 296), "12V DC IN", fill=(253, 164, 175))
    draw.text((160, 138), "FIXLENS DIAGNOSTIC EVIDENCE FRAME", fill=(148, 163, 184))
    return img


def burn_annotations_onto_frame(
    frame_base64: str | None,
    annotations: list[SpatialAnnotation],
    session_id: str,
) -> tuple[Path, str]:
    """Renders AR spatial bounding boxes & labels directly onto a PNG diagnostic snapshot."""
    if frame_base64:
        raw = frame_base64.split(",")[-1]
        img = Image.open(io.BytesIO(base64.b64decode(raw))).convert("RGB")
    else:
        img = _create_fallback_diagnostic_canvas()

    w, h = img.size
    draw = ImageDraw.Draw(img)

    palette = {
        "info": (34, 211, 238),     # Cyan
        "caution": (251, 191, 36),  # Amber
        "critical": (244, 63, 94),  # Crimson
    }

    for ann in annotations:
        ymin, xmin, ymax, xmax = ann.box_2d
        x0 = int((min(xmin, xmax) / 1000) * w)
        y0 = int((min(ymin, ymax) / 1000) * h)
        x1 = int((max(xmin, xmax) / 1000) * w)
        y1 = int((max(ymin, ymax) / 1000) * h)
        color = palette.get(ann.severity, (34, 211, 238))

        draw.rectangle([x0, y0, x1, y1], outline=color, width=4)
        # Corner ticks for precision HUD aesthetic
        corner = max(12, min(24, (x1 - x0) // 4, (y1 - y0) // 4))
        draw.line([(x0, y0), (x0 + corner, y0)], fill=(255, 255, 255), width=4)
        draw.line([(x0, y0), (x0, y0 + corner)], fill=(255, 255, 255), width=4)
        draw.line([(x1, y1), (x1 - corner, y1)], fill=(255, 255, 255), width=4)
        draw.line([(x1, y1), (x1, y1 - corner)], fill=(255, 255, 255), width=4)

        label_y = max(4, y0 - 24)
        label_text = f" {ann.label} "
        text_w = max(80, len(label_text) * 7)
        draw.rectangle([x0, label_y, min(w - 4, x0 + text_w), label_y + 20], fill=color)
        draw.text((x0 + 4, label_y + 4), label_text, fill=(10, 13, 18))

    filename = f"snap_{session_id}_{uuid.uuid4().hex[:6]}.png"
    out_path = settings.storage_dir / "snapshots" / filename
    img.save(out_path, format="PNG")
    return out_path, f"/api/artifacts/snapshots/{filename}"


def draft_support_ticket(
    session: SessionRecord,
    issue_summary: str,
    latest_frame_b64: str | None = None,
) -> dict[str, Any]:
    """Generates an annotated IT/Warranty support ticket with evidence snapshot & steps log."""
    _, snapshot_url = burn_annotations_onto_frame(
        latest_frame_b64, session.annotations, session.sessionId
    )
    ticket_id = f"FXL-TKT-{uuid.uuid4().hex[:5].upper()}"
    verified_steps = [s for s in session.steps if s.status == "verified"]
    markdown_lines = [
        f"## Support / Warranty Escalation `{ticket_id}`",
        f"- **Session:** {session.title} (`{session.sessionId}`)",
        f"- **Issue Summary:** {issue_summary}",
        f"- **AI Provider Mode:** `{session.provider}`",
        f"- **Steps Verified ({len(verified_steps)}/{len(session.steps)}):**",
    ]
    for step in session.steps:
        mark = "x" if step.status == "verified" else " "
        cite = (
            f" _(Manual p. {step.manualCitation.page})_"
            if step.manualCitation
            else ""
        )
        markdown_lines.append(f"  - [{mark}] Step {step.index + 1}: {step.instruction}{cite}")
    markdown_lines.append(f"- **Annotated Evidence Photo:** `{snapshot_url}`")

    return {
        "ticketId": ticket_id,
        "title": f"[FixLens Escalation] {issue_summary}",
        "priority": "High" if (session.safetyAlert and session.safetyAlert.active) else "Normal",
        "issueSummary": issue_summary,
        "snapshotUrl": snapshot_url,
        "verifiedStepCount": len(verified_steps),
        "totalStepCount": len(session.steps),
        "createdAtMs": int(time.time() * 1000),
        "markdown": "\n".join(markdown_lines),
    }


def export_pdf_report(
    session: SessionRecord,
    latest_frame_b64: str | None = None,
) -> tuple[Path, str]:
    """Builds a crisp Daylight-themed PDF Repair Report via ReportLab."""
    filename = f"fixlens_report_{session.sessionId}_{uuid.uuid4().hex[:5]}.pdf"
    out_path = settings.storage_dir / "reports" / filename

    snapshot_path, _ = burn_annotations_onto_frame(
        latest_frame_b64, session.annotations, session.sessionId
    )

    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=letter,
        leftMargin=0.7 * inch,
        rightMargin=0.7 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "FixLensTitle",
        parent=styles["Heading1"],
        fontSize=20,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "FixLensSub",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#475569"),
        spaceAfter=14,
    )
    section_style = ParagraphStyle(
        "FixLensSection",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#0E7490"),
        spaceBefore=12,
        spaceAfter=6,
    )

    story: list[Any] = [
        Paragraph("FixLens — Visual Diagnostic & Repair Report", title_style),
        Paragraph(
            f"Session: <b>{session.title}</b> &nbsp;|&nbsp; ID: {session.sessionId} "
            f"&nbsp;|&nbsp; Provider: {session.provider} &nbsp;|&nbsp; Pairing Code: {session.pairingCode}",
            sub_style,
        ),
    ]

    if snapshot_path.exists():
        story.append(Paragraph("Annotated Diagnostic Snapshot", section_style))
        story.append(RLImage(str(snapshot_path), width=6.6 * inch, height=3.7 * inch))
        story.append(Spacer(1, 10))

    story.append(Paragraph("Verified Step-by-Step Checklist", section_style))
    table_data = [["#", "Instruction", "Status", "Manual Citation"]]
    if session.steps:
        for step in session.steps:
            cite = (
                f"p. {step.manualCitation.page} ({step.manualCitation.manualTitle[:28]}...)"
                if step.manualCitation
                else "Visual check"
            )
            table_data.append(
                [
                    str(step.index + 1),
                    Paragraph(step.instruction, styles["Normal"]),
                    step.status.upper(),
                    Paragraph(cite, styles["Normal"]),
                ]
            )
    else:
        table_data.append(["-", "Initial diagnostic intake recorded.", "ACTIVE", "-"])

    step_table = Table(table_data, colWidths=[0.4 * inch, 3.6 * inch, 1.0 * inch, 2.0 * inch])
    step_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(step_table)

    if session.tickets:
        story.append(Paragraph("Generated Escalations & Part Lookups", section_style))
        for item in session.tickets[-4:]:
            summary = item.get("title") or item.get("sku") or "Recorded Action"
            story.append(Paragraph(f"• {summary}", styles["Normal"]))

    doc.build(story)
    return out_path, f"/api/artifacts/reports/{filename}"
