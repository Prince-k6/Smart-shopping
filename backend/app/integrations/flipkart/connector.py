"""Flipkart connector: uses official Flipkart Affiliate API or QuickCommerceAPI."""

from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from backend.app.core.config import get_settings
from backend.app.integrations.base import (
    BaseRetailerConnector,
    ConnectorUnavailableError,
    IntegrationState,
    IntegrationStatusInfo,
    NormalizedListing,
)
from backend.app.integrations.quickcommerce_client import (
    QuickCommerceClient,
    has_quickcommerce_key,
    normalize_qc_product,
)


class FlipkartConnector(BaseRetailerConnector):
    """Connector for Flipkart using official Affiliate API or QuickCommerceAPI."""

    retailer_key = "flipkart"
    display_name = "Flipkart"
    platform_type = "e-commerce"
    access_mechanism = "Flipkart Affiliate REST API or QuickCommerceAPI"
    source_name = "flipkart_affiliate_api"

    SEARCH_URL = "https://affiliate-api.flipkart.net/affiliate/1.0/search.json"
    PRODUCT_URL = "https://affiliate-api.flipkart.net/affiliate/1.0/product.json"

    def _has_official_credentials(self) -> bool:
        settings = get_settings()
        return bool(
            settings.flipkart_affiliate_id.strip() and settings.flipkart_affiliate_token.strip()
        )

    def using_quickcommerce(self) -> bool:
        return not self._has_official_credentials() and has_quickcommerce_key()

    def _auth_headers(self) -> dict[str, str]:
        settings = get_settings()
        return {
            "Fk-Affiliate-Id": settings.flipkart_affiliate_id.strip(),
            "Fk-Affiliate-Token": settings.flipkart_affiliate_token.strip(),
        }

    def get_integration_status(self) -> IntegrationStatusInfo:
        if self._has_official_credentials():
            return IntegrationStatusInfo(
                retailer=self.retailer_key,
                display_name=self.display_name,
                platform_type=self.platform_type,
                status=IntegrationState.ACTIVE,
                access_mechanism="Official Flipkart Affiliate REST API",
                source_name=self.source_name,
                required_credentials=[
                    "FLIPKART_AFFILIATE_ID",
                    "FLIPKART_AFFILIATE_TOKEN",
                ],
                reason="Flipkart Affiliate API credentials configured.",
            )

        if has_quickcommerce_key():
            return IntegrationStatusInfo(
                retailer=self.retailer_key,
                display_name=self.display_name,
                platform_type=self.platform_type,
                status=IntegrationState.ACTIVE,
                access_mechanism="QuickCommerceAPI (platform=Flipkart)",
                source_name="quickcommerceapi:Flipkart",
                required_credentials=["QUICKCOMMERCE_API_KEY"],
                reason="Live Flipkart search & pricing active via QuickCommerceAPI.",
            )

        return IntegrationStatusInfo(
            retailer=self.retailer_key,
            display_name=self.display_name,
            platform_type=self.platform_type,
            status=IntegrationState.PENDING_APPROVAL,
            access_mechanism=self.access_mechanism,
            source_name="quickcommerceapi:Flipkart",
            required_credentials=[
                "QUICKCOMMERCE_API_KEY",
                "FLIPKART_AFFILIATE_ID",
                "FLIPKART_AFFILIATE_TOKEN",
            ],
            reason=(
                "Configure QUICKCOMMERCE_API_KEY in .env (100 free credits on quickcommerceapi.com, "
                "no card required) or Flipkart Affiliate credentials to enable live search."
            ),
        )

    async def search_products(
        self,
        query: str,
        lat: Optional[float] = None,
        lon: Optional[float] = None,
        pincode: Optional[str] = None,
    ) -> list[NormalizedListing]:
        status_info = self.get_integration_status()
        if status_info.status != IntegrationState.ACTIVE:
            raise ConnectorUnavailableError(self.retailer_key, status_info.status, status_info.reason)

        if self.using_quickcommerce():
            return await QuickCommerceClient.search(
                self.retailer_key, query=query, lat=lat, lon=lon, pincode=pincode
            )

        settings = get_settings()
        async with httpx.AsyncClient(timeout=settings.custom_feed_timeout_seconds) as client:
            response = await client.get(
                self.SEARCH_URL,
                params={"query": query, "resultCount": 10},
                headers=self._auth_headers(),
            )
            response.raise_for_status()
            payload = response.json()

        products = payload.get("products") or payload.get("productInfoList") or []
        return [self.normalize_listing(item) for item in products]

    async def get_product_details(
        self,
        product_id: str,
        lat: Optional[float] = None,
        lon: Optional[float] = None,
        pincode: Optional[str] = None,
    ) -> Optional[NormalizedListing]:
        status_info = self.get_integration_status()
        if status_info.status != IntegrationState.ACTIVE:
            raise ConnectorUnavailableError(self.retailer_key, status_info.status, status_info.reason)

        if self.using_quickcommerce():
            return await QuickCommerceClient.get_item(
                self.retailer_key, item_id=product_id, lat=lat, lon=lon, pincode=pincode
            )

        settings = get_settings()
        async with httpx.AsyncClient(timeout=settings.custom_feed_timeout_seconds) as client:
            response = await client.get(
                self.PRODUCT_URL,
                params={"id": product_id},
                headers=self._auth_headers(),
            )
            response.raise_for_status()
            payload = response.json()

        if not payload:
            return None
        return self.normalize_listing(payload)

    def normalize_listing(self, raw_data: dict[str, Any]) -> NormalizedListing:
        if "offer_price" in raw_data or "deeplink" in raw_data:
            return normalize_qc_product(self.retailer_key, raw_data)

        base_info = raw_data.get("productBaseInfoV1", raw_data)
        attributes = base_info.get("attributes", {})
        image_urls = base_info.get("imageUrls", {})
        image_url = (
            image_urls.get("400x400")
            or image_urls.get("800x800")
            or image_urls.get("200x200")
            or next(iter(image_urls.values()), None)
        )

        selling_price = base_info.get("flipkartSpecialPrice") or base_info.get("flipkartSellingPrice") or {}
        mrp_obj = base_info.get("maximumRetailPrice") or {}

        price = float(selling_price["amount"]) if selling_price.get("amount") is not None else None
        mrp = float(mrp_obj["amount"]) if mrp_obj.get("amount") is not None else None

        in_stock = base_info.get("inStock")
        availability = "in_stock" if in_stock is True else ("out_of_stock" if in_stock is False else "unknown")

        return NormalizedListing(
            retailer=self.retailer_key,
            external_product_id=base_info.get("productId"),
            product_name=base_info.get("title", "Unknown Flipkart Item"),
            brand=base_info.get("productBrand"),
            category=base_info.get("categoryPath"),
            price=price,
            mrp=mrp,
            availability=availability,
            product_url=base_info.get("productUrl", ""),
            image_url=image_url,
            source=self.source_name,
            fetched_at=datetime.now(timezone.utc),
            raw_attributes=attributes if isinstance(attributes, dict) else {},
        )
