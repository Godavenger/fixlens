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


