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

