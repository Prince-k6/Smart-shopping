"""Shared async client and normalizer for QuickCommerceAPI (https://quickcommerceapi.com)."""

from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from backend.app.core.config import get_settings
from backend.app.integrations.base import NormalizedListing
from ml.product_matching.attribute_extractor import infer_category

# Maps internal retailer keys to QuickCommerceAPI case-sensitive platform names
QC_PLATFORM_MAP: dict[str, str] = {
    "amazon": "Amazon",
    "flipkart": "Flipkart",
    "croma": "Croma",
    "blinkit": "BlinkIt",
    "zepto": "Zepto",
    "instamart": "Swiggy",
}

QC_REVERSE_PLATFORM_MAP: dict[str, str] = {v.lower(): k for k, v in QC_PLATFORM_MAP.items()}

ACROSS_INDIA_LAT = 20.5937
ACROSS_INDIA_LON = 78.9629

FALLBACK_STORE_URLS: dict[str, str] = {
    "amazon": "https://www.amazon.in",
    "flipkart": "https://www.flipkart.com",
    "croma": "https://www.croma.com",
    "blinkit": "https://blinkit.com",
    "zepto": "https://www.zeptonow.com",
    "instamart": "https://www.swiggy.com/instamart",
}


def has_quickcommerce_key() -> bool:
    return bool(get_settings().quickcommerce_api_key.strip())


def _headers(pincode: Optional[str] = None) -> dict[str, str]:
    settings = get_settings()
    headers = {"X-API-Key": settings.quickcommerce_api_key.strip()}
    return headers


def _parse_datetime(val: Any) -> datetime:
    if isinstance(val, str) and val.strip():
        try:
            return datetime.fromisoformat(val.replace("Z", "+00:00"))
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def _extract_image_url(raw_data: dict[str, Any]) -> Optional[str]:
    for key in ("image_url", "imageUrl", "thumbnail", "image"):
        value = raw_data.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
        if isinstance(value, dict):
            for nested_key in ("url", "src", "large", "medium", "small"):
                nested = value.get(nested_key)
                if isinstance(nested, str) and nested.strip():
                    return nested.strip()
                if isinstance(nested, dict):
                    nested_url = nested.get("url")
                    if isinstance(nested_url, str) and nested_url.strip():
                        return nested_url.strip()

    images = raw_data.get("images")
    if isinstance(images, list):
        for image in images:
            if isinstance(image, str) and image.strip():
                return image.strip()
            if isinstance(image, dict):
                for key in ("url", "src", "image_url", "imageUrl"):
                    value = image.get(key)
                    if isinstance(value, str) and value.strip():
                        return value.strip()
    elif isinstance(images, dict):
        for key in ("primary", "large", "medium", "small", "thumbnail", "url"):
            value = images.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
            if isinstance(value, dict):
                url = value.get("url")
                if isinstance(url, str) and url.strip():
                    return url.strip()
        for value in images.values():
            if isinstance(value, str) and value.strip():
                return value.strip()

    media = raw_data.get("media")
    if isinstance(media, dict):
        return _extract_image_url(media)
    return None


def normalize_qc_product(
    retailer_key: str,
    raw_data: dict[str, Any],
    location_label: Optional[str] = None,
) -> NormalizedListing:
    """Normalize a QuickCommerceAPI search or item payload into NormalizedListing."""
    ext_id = raw_data.get("item_id") or raw_data.get("id")
    ext_id_str = str(ext_id) if ext_id is not None else None

    base_name = str(raw_data.get("name") or raw_data.get("title") or "Unknown Product").strip()
    quantity = str(raw_data.get("quantity") or raw_data.get("pack_size") or "").strip()
    # Include pack size / quantity in product_name if not already present so matching separates variants accurately
    if quantity and quantity.lower() not in base_name.lower():
        product_name = f"{base_name} {quantity}"
    else:
        product_name = base_name

    raw_price = raw_data.get("offer_price")
    if raw_price is None:
        raw_price = raw_data.get("price")
    price = float(raw_price) if raw_price is not None and float(raw_price) > 0 else None

    raw_mrp = raw_data.get("mrp")
    mrp = float(raw_mrp) if raw_mrp is not None and float(raw_mrp) > 0 else None

    available_flag = raw_data.get("available")
    if available_flag is None:
        available_flag = raw_data.get("in_stock")
    if available_flag is True:
        availability = "in_stock"
    elif available_flag is False:
        availability = "out_of_stock"
    else:
        availability = "unknown"

    image_url = _extract_image_url(raw_data)

    product_url = str(raw_data.get("deeplink") or raw_data.get("url") or "").strip()
    if not product_url:
        product_url = FALLBACK_STORE_URLS.get(retailer_key, "https://quickcommerceapi.com")

    platform_meta = raw_data.get("platform") if isinstance(raw_data.get("platform"), dict) else {}
    sla = raw_data.get("platform_sla") or platform_meta.get("sla")

    return NormalizedListing(
        retailer=retailer_key,
        external_product_id=ext_id_str,
        product_name=product_name,
        brand=raw_data.get("brand"),
        variant=quantity or None,
        category=infer_category(product_name, raw_data.get("category")),
        price=price,
        mrp=mrp,
        availability=availability,
        location=location_label,
        product_url=product_url,
        image_url=image_url,
        source=f"quickcommerceapi:{QC_PLATFORM_MAP.get(retailer_key, retailer_key)}",
        fetched_at=_parse_datetime(raw_data.get("fetched_at")),
        raw_attributes={
            "sla": sla,
            "inventory": raw_data.get("inventory"),
            "rating": raw_data.get("rating"),
            "store_id": raw_data.get("store_id"),
            "currency": raw_data.get("currency", "INR"),
        },
    )


class QuickCommerceClient:
    """Async wrapper for QuickCommerceAPI REST endpoints."""

    @staticmethod
    async def search(
        retailer_key: str,
        query: str,
        lat: Optional[float] = None,
        lon: Optional[float] = None,
        pincode: Optional[str] = None,
    ) -> list[NormalizedListing]:
        settings = get_settings()
        platform = QC_PLATFORM_MAP[retailer_key]
        loc_label = "Across India"

        async with httpx.AsyncClient(timeout=settings.custom_feed_timeout_seconds) as client:
            resp = await client.get(
                f"{settings.quickcommerce_base_url}/v1/search",
                headers=_headers(),
                params={
                    "q": query,
                    "platform": platform,
                    "lat": ACROSS_INDIA_LAT,
                    "lon": ACROSS_INDIA_LON,
                },
            )
            resp.raise_for_status()
            payload = resp.json()

        products = payload.get("data", {}).get("products") or payload.get("products") or []
        return [normalize_qc_product(retailer_key, p, location_label=loc_label) for p in products]

    @staticmethod
    async def group_search(
        retailer_keys: list[str],
        query: str,
        lat: Optional[float] = None,
        lon: Optional[float] = None,
        pincode: Optional[str] = None,
    ) -> tuple[list[NormalizedListing], list[dict[str, str]]]:
        settings = get_settings()
        platforms = [QC_PLATFORM_MAP[k] for k in retailer_keys if k in QC_PLATFORM_MAP and k != "croma"]
        if not platforms:
            return [], []

        loc_label = "Across India"

        async with httpx.AsyncClient(timeout=settings.custom_feed_timeout_seconds) as client:
            resp = await client.get(
                f"{settings.quickcommerce_base_url}/v1/groupsearch",
                headers=_headers(),
                params={
                    "q": query,
                    "platforms": ",".join(platforms),
                    "lat": ACROSS_INDIA_LAT,
                    "lon": ACROSS_INDIA_LON,
                },
            )
            resp.raise_for_status()
            payload = resp.json()

        listings: list[NormalizedListing] = []
        errors: list[dict[str, str]] = []
        results_by_platform = payload.get("results") or payload.get("data", {}).get("results") or {}
        data = payload.get("data") or {}
        platform_errors = dict(payload.get("errors") or data.get("errors") or {})
        for failed in data.get("failed_platforms") or []:
            if isinstance(failed, str):
                platform_errors.setdefault(failed, "The store did not return a response.")
            elif isinstance(failed, dict) and failed.get("platform"):
                platform_errors.setdefault(failed["platform"], failed.get("error") or "Store unavailable.")


        for plat_name, items in results_by_platform.items():
            ret_key = QC_REVERSE_PLATFORM_MAP.get(plat_name.lower(), plat_name.lower())
            if isinstance(items, list):
                for item in items:
                    listings.append(normalize_qc_product(ret_key, item, location_label=loc_label))
            elif isinstance(items, dict) and items.get("error"):
                errors.append({"retailer": ret_key, "status": "ERROR", "error": str(items["error"])})

        if isinstance(platform_errors, dict):
            for plat_name, err in platform_errors.items():
                ret_key = QC_REVERSE_PLATFORM_MAP.get(plat_name.lower(), plat_name.lower())
                errors.append({"retailer": ret_key, "status": "ERROR", "error": str(err)})

        return listings, errors

    @staticmethod
    async def get_item(
        retailer_key: str,
        item_id: str,
        lat: Optional[float] = None,
        lon: Optional[float] = None,
        pincode: Optional[str] = None,
    ) -> Optional[NormalizedListing]:
        settings = get_settings()
        platform = QC_PLATFORM_MAP[retailer_key]
        loc_label = "Across India"

        async with httpx.AsyncClient(timeout=settings.custom_feed_timeout_seconds) as client:
            resp = await client.get(
                f"{settings.quickcommerce_base_url}/v1/item",
                headers=_headers(),
                params={
                    "item_id": item_id,
                    "platform": platform,
                    "lat": ACROSS_INDIA_LAT,
                    "lon": ACROSS_INDIA_LON,
                },
            )
            resp.raise_for_status()
            payload = resp.json()

        items = payload.get("data", {}).get("items") or payload.get("items") or []
        if not items:
            return None
        return normalize_qc_product(retailer_key, items[0], location_label=loc_label)

    @staticmethod
    async def resolve_item_url(url: str) -> dict[str, Any]:
        settings = get_settings()
        async with httpx.AsyncClient(timeout=settings.custom_feed_timeout_seconds) as client:
            resp = await client.get(
                f"{settings.quickcommerce_base_url}/v1/item/resolve",
                headers=_headers(),
                params={"url": url},
            )
            resp.raise_for_status()
            return resp.json()

    @staticmethod
    async def get_credits() -> dict[str, Any]:
        settings = get_settings()
        async with httpx.AsyncClient(timeout=settings.custom_feed_timeout_seconds) as client:
            resp = await client.get(
                f"{settings.quickcommerce_base_url}/v1/credits",
                headers=_headers(),
            )
            resp.raise_for_status()
            return resp.json()
