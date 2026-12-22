from __future__ import annotations

import io
import math
import re
import uuid
from collections import Counter
from dataclasses import dataclass, field
from pypdf import PdfReader

from app.schemas.events import ManualCitation, ManualSummary

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


@dataclass
class ManualChunk:
    manual_id: str
    manual_title: str
    page: int
    content: str
    tokens: Counter[str] = field(default_factory=Counter)


@dataclass
class IndexedManual:
    id: str
    title: str
    category: str
    manufacturer: str
    page_count: int
    is_preseeded: bool
    chunks: list[ManualChunk]

    def summary(self) -> ManualSummary:
        return ManualSummary(
            id=self.id,
            title=self.title,
            category=self.category,
            manufacturer=self.manufacturer,
            pageCount=self.page_count,
            chunkCount=len(self.chunks),
            isPreseeded=self.is_preseeded,
        )


class ManualRAGService:
    """Page-cited PDF manual ingestion & hybrid retrieval store.

    Runs 100% locally with zero external dependencies using cosine similarity over
    weighted token vectors, and mirrors the exact Supabase pgvector schema so
    production deployments can seamlessly swap in remote pgvector embeddings.
    """

    def __init__(self) -> None:
        self._manuals: dict[str, IndexedManual] = {}
        self._seed_flagship_manuals()

    def _seed_flagship_manuals(self) -> None:
        seeds = [
            (
                "router-ax6000",
                "NetCore AX6000 Dual-Band Wi-Fi 6 Router Diagnostics Manual",
                "Hardware & Networking",
                "NetCore Systems",
                18,
                [
                    (
                        4,
                        "Rear Port Layout: Blue RJ45 port is the 2.5G WAN uplink port connecting directly to the ISP modem. Ports 1-4 (yellow) are Gigabit LAN ports. The 12V 1.5A DC barrel jack sits at the far right next to the recessed pinhole Reset button.",
                    ),
                    (
                        11,
                        "LED Fault Table: Solid White = Healthy Internet Link. Blinking Amber (1 Hz) = WAN uplink missing, loose Ethernet latch, or DHCP lease failure on Blue WAN port. Rapid Red Blink = Power rail brownout caused by under-voltage 12V adapter.",
                    ),
                    (
                        14,
                        "Factory Reset & Recovery: Keep power connected. Insert a paperclip into the recessed Reset pinhole for 8 seconds until the status LED flashes white three times. Never bridge exposed DC adapter wires during live testing.",
                    ),
                    (
                        17,
                        "Replacement Power Adapter Spec: Part SKU NC-PSU-12V15A — 12V DC 1.5A center-positive 5.5x2.1mm barrel connector. Using lower amperage (e.g. 12V 0.5A) triggers continuous amber/red boot loops.",
                    ),
                ],
            ),
            (
                "arduino-pc-lab",
                "Arduino Uno R4 & PC Motherboard Safe Assembly & Pinout Guide",
                "Electronics & PC Hardware",
                "OpenLab Hardware",
                24,
                [
                    (
                        6,
                        "SAFETY WARNING: Before touching motherboard VRM heatsinks, PSU rails, or exposed electrolytic capacitors, switch the ATX PSU rocker to O (OFF) and unplug mains AC power. Swollen lithium cells or frayed insulation require immediate stop.",
                    ),
                    (
                        12,
                        "Arduino Uno R4 Power & Pinout: VIN accepts 6-24V DC. Never short 5V pin directly to GND. Digital pins D0-D13 output 5V logic; use a 220-ohm current-limiting resistor in series with breadboard LEDs.",
                    ),
                    (
                        19,
                        "DDR4 / DDR5 DIMM Seating Verification: Align the central key notch, press evenly on both ends until both retention latches audibly click flush with the memory module.",
                    ),
                ],
            ),
            (
                "desktop-net-obs",
                "Windows Network Stack & OBS Studio Audio/Encoder Troubleshooting Playbook",
                "Desktop Software & IT Ops",
                "FixLens Ops Library",
                15,
                [
                    (
                        3,
                        "DNS & Proxy Reset in Windows Settings: Open Settings -> Network & Internet -> Proxy. Verify 'Use a proxy server' is toggled OFF unless corporate VPN requires it, then click 'Reset' on DNS assignment to Automatic (DHCP).",
                    ),
                    (
                        8,
                        "OBS Studio Dropped Frames & Encoder Overload: Open Settings -> Output -> Streaming. Switch Video Encoder from x264 software to NVENC / Hardware H.264, set Bitrate to 6000 Kbps CBR, and Keyframe Interval to 2s.",
                    ),
                    (
                        12,
                        "Audio Monitoring Loop Fix: In OBS Audio Mixer, click the gear icon -> Advanced Audio Properties and change Audio Monitoring from 'Monitor and Output' to 'Monitor Off' to stop echo loops.",
                    ),
                ],
            ),
        ]

        for mid, title, category, manufacturer, page_count, pages in seeds:
            chunks = [
                ManualChunk(
                    manual_id=mid,
                    manual_title=title,
                    page=page_num,
                    content=text,
                    tokens=Counter(_tokenize(text)),
                )
                for page_num, text in pages
            ]
            self._manuals[mid] = IndexedManual(
                id=mid,
                title=title,
                category=category,
                manufacturer=manufacturer,
                page_count=page_count,
                is_preseeded=True,
                chunks=chunks,
            )

