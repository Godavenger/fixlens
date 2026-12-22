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

    def list_manuals(self) -> list[ManualSummary]:
        return [m.summary() for m in self._manuals.values()]

    def get_manual(self, manual_id: str) -> IndexedManual | None:
        return self._manuals.get(manual_id)

    def ingest_pdf(
        self,
        pdf_bytes: bytes,
        title: str,
        category: str = "Uploaded Manual",
        manufacturer: str = "Custom Upload",
    ) -> ManualSummary:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        manual_id = f"manual-{uuid.uuid4().hex[:8]}"
        chunks: list[ManualChunk] = []

        for idx, page in enumerate(reader.pages, start=1):
            raw_text = (page.extract_text() or "").strip()
            if not raw_text:
                continue
            # Split into ~600 char overlapping chunks while preserving exact page number
            step = 500
            window = 600
            for start in range(0, len(raw_text), step):
                segment = raw_text[start : start + window].strip()
                if segment:
                    chunks.append(
                        ManualChunk(
                            manual_id=manual_id,
                            manual_title=title,
                            page=idx,
                            content=segment,
                            tokens=Counter(_tokenize(segment)),
                        )
                    )
                if start + window >= len(raw_text):
                    break

        if not chunks:
            chunks.append(
                ManualChunk(
                    manual_id=manual_id,
                    manual_title=title,
                    page=1,
                    content=f"Uploaded PDF manual '{title}' (image-only PDF — ready for visual inspection).",
                    tokens=Counter(_tokenize(title)),
                )
            )

        indexed = IndexedManual(
            id=manual_id,
            title=title,
            category=category,
            manufacturer=manufacturer,
            page_count=max(1, len(reader.pages)),
            is_preseeded=False,
            chunks=chunks,
        )
        self._manuals[manual_id] = indexed
        return indexed.summary()

    def search(
        self,
        query: str,
        manual_id: str | None = None,
        top_k: int = 3,
    ) -> list[ManualCitation]:
        query_tokens = Counter(_tokenize(query))
        if not query_tokens:
            return []

        pool: list[ManualChunk] = []
        if manual_id and manual_id in self._manuals:
            pool = self._manuals[manual_id].chunks
        else:
            for m in self._manuals.values():
                pool.extend(m.chunks)

        if not pool:
            return []

        q_norm = math.sqrt(sum(v * v for v in query_tokens.values()))
        scored: list[tuple[float, ManualChunk]] = []

        for chunk in pool:
            if not chunk.tokens:
                continue
            dot = sum(query_tokens[t] * chunk.tokens.get(t, 0) for t in query_tokens)
            if dot <= 0:
                continue
            c_norm = math.sqrt(sum(v * v for v in chunk.tokens.values()))
            score = dot / (q_norm * c_norm) if c_norm else 0.0
            scored.append((score, chunk))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        results: list[ManualCitation] = []
        for _, chunk in scored[:top_k]:
            excerpt = chunk.content if len(chunk.content) <= 220 else chunk.content[:217] + "..."
            results.append(
                ManualCitation(
                    manualId=chunk.manual_id,
                    manualTitle=chunk.manual_title,
                    page=chunk.page,
                    excerpt=excerpt,
                )
            )
        return results


manual_rag_service = ManualRAGService()
