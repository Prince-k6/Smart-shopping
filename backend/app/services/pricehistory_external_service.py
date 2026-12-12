"""Optional public price-history enrichment for retailer product URLs."""

from __future__ import annotations

import base64
import re
from datetime import datetime, timezone
from functools import lru_cache
from typing import Optional

import httpx


BASE_URL = "https://pricehistory.app"


def decrypt_embedded_series(html: str) -> Optional[dict]:
    data_match = re.search(r'var PagePriceHistoryDataSet="([^"]+)"', html)
    key_match = re.search(r"let CachedKey='([^']+)';", html)
    if not data_match or not key_match:
        return None

    try:
        encoded = base64.b64decode(data_match.group(1))
        key = key_match.group(1).encode("utf-8")
        decrypted = bytes(
            byte ^ key[index % len(key)]
            for index, byte in enumerate(encoded)
        ).decode("utf-8")
        import json

        payload = json.loads(decrypted)
        return payload if isinstance(payload, dict) else None
    except Exception:
        return None


@lru_cache(maxsize=128)
def fetch_pricehistory_series(product_url: str) -> Optional[dict]:
    """Resolve and decrypt public historical prices for an Amazon or Flipkart URL."""
    if not product_url:
        return None

    try:
        with httpx.Client(timeout=12.0, follow_redirects=True) as client:
            resolved = client.post(
                f"{BASE_URL}/api/search",
                json={"url": product_url},
                headers={"Content-Type": "application/json", "Referer": f"{BASE_URL}/"},
            )
            resolved.raise_for_status()
            resolved_payload = resolved.json()
            code = resolved_payload.get("code") if isinstance(resolved_payload, dict) else None
            if not resolved_payload.get("status") or not code:
                return None

            page = client.get(f"{BASE_URL}/p/{code}")
            page.raise_for_status()
            payload = decrypt_embedded_series(page.text)
            if not payload:
                return None
    except Exception:
        return None

    history = payload.get("History") or {}
    price_points = history.get("Price") or []
    offer_points = history.get("OfferPrice") or []
    summary = payload.get("Price") or {}

    points: list[dict] = []
    for point in price_points:
        try:
            x = str(point["x"]).strip()
            y = float(point["y"])
            if y <= 0:
                continue
            collected_at = datetime.fromisoformat(x).replace(tzinfo=timezone.utc)
            points.append({
                "price": y,
                "collected_at": collected_at,
                "source": "pricehistory.app",
            })
        except (KeyError, TypeError, ValueError):
            continue

    offers: list[dict] = []
    for point in offer_points:
        try:
            x = str(point["x"]).strip()
            y = float(point["y"])
            if y <= 0:
                continue
            collected_at = datetime.fromisoformat(x).replace(tzinfo=timezone.utc)
            offers.append({
                "price": y,
                "collected_at": collected_at,
                "source": "pricehistory.app",
            })
        except (KeyError, TypeError, ValueError):
            continue

    return {
        "code": code,
        "points": points,
        "offers": offers,
        "summary": {
            "lowest": summary.get("MinPrice"),
            "highest": summary.get("MaxPrice"),
            "average": summary.get("TotalPrice") / summary.get("Count")
            if summary.get("TotalPrice") is not None and summary.get("Count")
            else None,
            "current": summary.get("Price"),
        },
    }
