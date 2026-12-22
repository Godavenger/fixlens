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


