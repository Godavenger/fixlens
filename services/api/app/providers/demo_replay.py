from __future__ import annotations

import uuid
from app.providers.base import MultimodalProvider, ProviderTurnResult
from app.schemas.events import (
    ManualCitation,
    RepairStep,
    SafetyAlert,
    SpatialAnnotation,
)


def build_scenario_steps(scenario: str) -> list[RepairStep]:
    if scenario == "desktop_hud":
        return [
            RepairStep(
                id="step-obs-1",
                index=0,
                instruction="Open OBS Settings → Output → Streaming and inspect the active Video Encoder dropdown.",
                verificationCriteria="Output panel visible with Video Encoder set to Hardware (NVENC / H.264).",
                status="active",
                manualCitation=ManualCitation(
                    manualId="desktop-net-obs",
                    manualTitle="Windows Network Stack & OBS Studio Troubleshooting Playbook",
                    page=8,
                    excerpt="Switch Video Encoder from x264 software to NVENC / Hardware H.264, set Bitrate to 6000 Kbps CBR.",
                ),
            ),
            RepairStep(
                id="step-obs-2",
                index=1,
                instruction="Open Audio Mixer gear menu → Advanced Audio Properties and switch Monitoring to 'Monitor Off'.",
                verificationCriteria="Audio Monitoring column reads 'Monitor Off' to prevent echo loop.",
                status="pending",
                manualCitation=ManualCitation(
                    manualId="desktop-net-obs",
                    manualTitle="Windows Network Stack & OBS Studio Troubleshooting Playbook",
                    page=12,
                    excerpt="Change Audio Monitoring from 'Monitor and Output' to 'Monitor Off' to stop echo loops.",
                ),
            ),
            RepairStep(
                id="step-obs-3",
                index=2,
                instruction="Confirm Windows Network Proxy toggle is OFF and export the IT resolution report.",
                verificationCriteria="Proxy server toggle OFF and green dropped-frame telemetry 0.0%.",
                status="pending",
                manualCitation=ManualCitation(
                    manualId="desktop-net-obs",
                    manualTitle="Windows Network Stack & OBS Studio Troubleshooting Playbook",
                    page=3,
                    excerpt="Verify 'Use a proxy server' is toggled OFF unless corporate VPN requires it.",
                ),
            ),
        ]

    # Default flagship scenario: router_hardware (Android APK + QR Handoff + Safety + Part Lookup)
    return [
        RepairStep(
            id="step-rtr-1",
            index=0,
            instruction="Inspect the rear Blue 2.5G WAN RJ45 port and firmly re-seat the modem Ethernet latch until it clicks.",
            verificationCriteria="Ethernet cable fully seated in Blue WAN port; status LED stops blinking amber.",
            status="active",
            manualCitation=ManualCitation(
                manualId="router-ax6000",
                manualTitle="NetCore AX6000 Dual-Band Wi-Fi 6 Router Diagnostics Manual",
                page=11,
                excerpt="Blinking Amber (1 Hz) = WAN uplink missing, loose Ethernet latch, or DHCP lease failure on Blue WAN port.",
            ),
        ),
        RepairStep(
            id="step-rtr-2",
            index=1,
            instruction="Inspect the 12V 1.5A DC barrel power adapter label & jack for brownout or loose plug contact.",
            verificationCriteria="12V 1.5A center-positive adapter verified; no rapid red brownout flash.",
            status="pending",
            manualCitation=ManualCitation(
                manualId="router-ax6000",
                manualTitle="NetCore AX6000 Dual-Band Wi-Fi 6 Router Diagnostics Manual",
                page=17,
                excerpt="Replacement Power Adapter Spec: Part SKU NC-PSU-12V15A — 12V DC 1.5A center-positive 5.5x2.1mm.",
            ),
        ),
        RepairStep(
            id="step-rtr-3",
            index=2,
            instruction="Hold the recessed Reset pinhole for 8 seconds if DHCP still fails, then confirm Solid White status LED.",
            verificationCriteria="Front LED transitions to Solid White confirming healthy internet link.",
            status="pending",
            manualCitation=ManualCitation(
                manualId="router-ax6000",
                manualTitle="NetCore AX6000 Dual-Band Wi-Fi 6 Router Diagnostics Manual",
                page=14,
                excerpt="Insert a paperclip into the recessed Reset pinhole for 8 seconds until the status LED flashes white three times.",
            ),
        ),
    ]


class DeterministicDemoProvider(MultimodalProvider):
    """Bulletproof interactive replay & offline demo engine for hackathon judging and zero-key runs."""

    mode = "demo_replay"

    async def analyze_turn(
        self,
        *,
        user_text: str,
        frame_base64: str | None,
        manual_citations: list[ManualCitation],
        current_steps: list[RepairStep],
        scenario: str,
    ) -> ProviderTurnResult:
        lower = user_text.lower()
        top_citation = manual_citations[0] if manual_citations else None

        # Safety guardrail showcase trigger
        if any(k in lower for k in ("wire", "spark", "hazard", "exposed", "battery", "swollen", "hot", "safety")):
            return ProviderTurnResult(
                spoken_reply=(
                    "STOP — Hazard detected! I spotted exposed conductor leads near the 12V power rail. "
                    "Unplug the AC mains adapter immediately and clear your hands before we resume."
                ),
                annotations=[
                    SpatialAnnotation(
                        id=f"haz-{uuid.uuid4().hex[:5]}",
                        box_2d=(420, 640, 680, 840),
                        label="HAZARD: Exposed Live DC Lead",
                        kind="hazard",
                        severity="critical",
                    )
                ],
                safety_alert=SafetyAlert(
                    active=True,
                    hazard="Exposed / damaged DC power conductor detected near rear chassis",
                    actionRequired="Disconnect mains power at the wall outlet, then click 'Confirm Safe State' to resume.",
                    box_2d=(420, 640, 680, 840),
                ),
                citation=top_citation,
                device_command={"action": "vibrate", "value": True},
                latency_ms=42.0,
            )

        # Flashlight / dark interior trigger
        if any(k in lower for k in ("dark", "torch", "flashlight", "dim", "can't see")):
            return ProviderTurnResult(
                spoken_reply=(
                    "Lighting looks dim around the rear ports — I've switched on your Android camera flashlight "
                    "and locked the targeting reticle onto the Blue 2.5G WAN port (Manual p. 4)."
                ),
                annotations=[
                    SpatialAnnotation(
                        id="ann-wan-torch",
                        box_2d=(370, 200, 595, 360),
                        label="Blue 2.5G WAN Port (Target)",
                        kind="bbox",
                        severity="info",
                        stepIndex=0,
                    ),
                    SpatialAnnotation(
                        id="ann-arrow-wan",
                        box_2d=(220, 120, 365, 250),
                        label="Seat Latch Here",
                        kind="arrow",
                        severity="caution",
                        stepIndex=0,
                    ),
                ],
                citation=top_citation,
                device_command={"action": "toggle_torch", "value": True},
                latency_ms=38.0,
            )

        # Part replacement / ticket / PDF trigger
        if any(k in lower for k in ("part", "adapter", "replace", "buy", "order", "broken")):
            return ProviderTurnResult(
                spoken_reply=(
                    "Your current adapter is under-spec and causing the brownout fault (Manual p. 17). "
                    "I've queued a replacement part lookup for SKU NC-PSU-12V15A (12V 1.5A center-positive) — approve it in the Action Drawer."
                ),
                annotations=[
                    SpatialAnnotation(
                        id="ann-dc-fault",
                        box_2d=(410, 650, 580, 775),
                        label="Faulty 12V DC Barrel Jack (NC-PSU-12V15A)",
                        kind="bbox",
                        severity="caution",
                        stepIndex=1,
                    )
                ],
                citation=top_citation,
                proposed_tool={
                    "name": "lookup_part",
                    "summary": "Find verified 12V 1.5A Replacement Adapter (SKU NC-PSU-12V15A)",
                    "args": {
                        "part_query": "12V 1.5A DC Barrel Power Adapter 5.5x2.1mm",
                        "device_model": "NetCore AX6000 Router",
                    },
                },
                latency_ms=46.0,
            )

        if any(k in lower for k in ("ticket", "warranty", "escalate", "support")):
            return ProviderTurnResult(
                spoken_reply=(
                    "I've compiled an IT & Warranty support ticket with your annotated diagnostic snapshot "
                    "and verified step history. Approve it in the Action Drawer to generate the evidence bundle."
                ),
                annotations=[
                    SpatialAnnotation(
                        id="ann-ticket-evidence",
                        box_2d=(370, 200, 595, 360),
                        label="Evidence: WAN Port + Amber Fault",
                        kind="bbox",
                        severity="info",
                    )
                ],
                citation=top_citation,
                proposed_tool={
                    "name": "draft_support_ticket",
                    "summary": "Draft Warranty Escalation Ticket with Annotated Evidence Photo",
                    "args": {
                        "issue_summary": "NetCore AX6000 persistent amber WAN / power rail brownout after port reseat",
                    },
                },
                latency_ms=44.0,
            )

        if any(k in lower for k in ("pdf", "report", "export", "summary")):
            return ProviderTurnResult(
                spoken_reply=(
                    "Ready to export your Daylight Repair Report PDF containing every verified step, "
                    "cited manual page, and annotated diagnostic frame."
                ),
                citation=top_citation,
                proposed_tool={
                    "name": "export_pdf_report",
                    "summary": "Export Daylight PDF Repair & Diagnostic Report",
                    "args": {},
                },
                latency_ms=39.0,
            )

        # Desktop HUD scenario default turn
        if scenario == "desktop_hud" or any(k in lower for k in ("obs", "encoder", "proxy", "windows", "hud", "screen")):
            return ProviderTurnResult(
                spoken_reply=(
                    "I see your desktop screen. According to the Troubleshooting Playbook (p. 8), "
                    "x264 software encoding is saturating CPU. Click the highlighted Output → Video Encoder dropdown "
                    "and switch to Hardware NVENC H.264."
                ),
                annotations=[
                    SpatialAnnotation(
                        id="ann-hud-encoder",
                        box_2d=(378, 448, 488, 922),
                        label="Switch to Hardware NVENC H.264",
                        kind="bbox",
                        severity="info",
                        stepIndex=0,
                    ),
                    SpatialAnnotation(
                        id="ann-hud-arrow",
                        box_2d=(310, 290, 420, 438),
                        label="Click Dropdown",
                        kind="arrow",
                        severity="caution",
                        stepIndex=0,
                    ),
                ],
                citation=top_citation,
                latency_ms=35.0,
            )

        # Default router hardware turn
        cite_str = (
            f" ({top_citation.manualTitle}, p. {top_citation.page})"
            if top_citation
            else " (NetCore AX6000 Manual, p. 11)"
        )
        return ProviderTurnResult(
            spoken_reply=(
                f"I see a blinking amber status LED — per the manual{cite_str}, that points to an unseated WAN uplink "
                "or power rail drop. I've highlighted the Blue 2.5G WAN port in cyan and the 12V DC barrel jack in amber. "
                "Firmly press the Ethernet cable into the Blue WAN port until it clicks, then tap 'Verify Step'."
            ),
            annotations=[
                SpatialAnnotation(
                    id="ann-wan-port",
                    box_2d=(370, 200, 595, 360),
                    label="Step 1: Blue 2.5G WAN Port",
                    kind="bbox",
                    severity="info",
                    stepIndex=0,
                ),
                SpatialAnnotation(
                    id="ann-dc-jack",
                    box_2d=(420, 660, 565, 770),
                    label="Check 12V 1.5A DC Plug",
                    kind="bbox",
                    severity="caution",
                    stepIndex=1,
                ),
            ],
            citation=top_citation,
            latency_ms=41.0,
        )

    async def verify_step(
        self,
        *,
        step: RepairStep,
        frame_base64: str | None,
        manual_citations: list[ManualCitation],
    ) -> ProviderTurnResult:
        next_step_num = step.index + 2
        propose_tool = None
        if step.index == 1:
            propose_tool = {
                "name": "lookup_part",
                "summary": "Look up compatible 12V 1.5A Replacement Adapter (NC-PSU-12V15A)",
                "args": {
                    "part_query": "12V 1.5A DC Barrel Power Adapter 5.5x2.1mm",
                    "device_model": "NetCore AX6000 Router",
                },
            }
        elif step.index >= 2:
            propose_tool = {
                "name": "export_pdf_report",
                "summary": "All steps verified — Export Daylight PDF Repair Report",
                "args": {},
            }

        box_map = {
            0: (370, 200, 595, 360),
            1: (420, 660, 565, 770),
            2: (190, 410, 320, 590),
        }
        box = box_map.get(step.index, (280, 320, 520, 680))

        return ProviderTurnResult(
            spoken_reply=(
                f"Visual confirmation passed! Step {step.index + 1} is verified cleanly — "
                + (
                    f"advancing to Step {next_step_num}."
                    if step.index < 2
                    else "all repair steps are now complete! You can export your PDF Repair Report from the Action Drawer."
                )
            ),
            annotations=[
                SpatialAnnotation(
                    id=f"verified-{step.index}",
                    box_2d=box,
                    label=f"VERIFIED: Step {step.index + 1} Complete",
                    kind="bbox",
                    severity="info",
                    stepIndex=step.index,
                )
            ],
            verify_step_index=step.index,
            citation=step.manualCitation or (manual_citations[0] if manual_citations else None),
            proposed_tool=propose_tool,
            device_command={"action": "vibrate", "value": True},
            latency_ms=34.0,
        )
