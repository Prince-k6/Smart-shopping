"""Amazon India connector: uses official Amazon Creators API or QuickCommerceAPI."""

from datetime import datetime, timedelta, timezone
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


class AmazonIndiaConnector(BaseRetailerConnector):
    """Connector for Amazon India via official Creators API or QuickCommerceAPI."""

    retailer_key = "amazon"
    display_name = "Amazon India"
    platform_type = "e-commerce"
    access_mechanism = "Amazon Creators API (OAuth 2.0) or QuickCommerceAPI"
    source_name = "amazon_creators_api"

    TOKEN_URL = "https://api.amazon.com/auth/o2/token"
    CATALOG_SEARCH_URL = "https://creatorsapi.amazon/catalog/v1/searchItems"
    CATALOG_GET_URL = "https://creatorsapi.amazon/catalog/v1/getItems"

    def __init__(self) -> None:
        self._access_token: Optional[str] = None
        self._token_expires_at: Optional[datetime] = None

    def _has_official_credentials(self) -> bool:
        settings = get_settings()
        return bool(
            settings.amazon_client_id.strip()
            and settings.amazon_client_secret.strip()
            and settings.amazon_partner_tag.strip()
        )

    def using_quickcommerce(self) -> bool:
        return not self._has_official_credentials() and has_quickcommerce_key()

    def get_integration_status(self) -> IntegrationStatusInfo:
        if self._has_official_credentials():
            return IntegrationStatusInfo(
                retailer=self.retailer_key,
                display_name=self.display_name,
                platform_type=self.platform_type,
                status=IntegrationState.ACTIVE,
                access_mechanism="Official Amazon Creators API (OAuth 2.0)",
                source_name=self.source_name,
                required_credentials=[
                    "AMAZON_CLIENT_ID",
                    "AMAZON_CLIENT_SECRET",
                    "AMAZON_PARTNER_TAG",
                ],
                reason="Amazon Creators API credentials configured for marketplace IN.",
            )

        if has_quickcommerce_key():
            return IntegrationStatusInfo(
                retailer=self.retailer_key,
                display_name=self.display_name,
                platform_type=self.platform_type,
                status=IntegrationState.ACTIVE,
                access_mechanism="QuickCommerceAPI (platform=Amazon)",
                source_name="quickcommerceapi:Amazon",
                required_credentials=["QUICKCOMMERCE_API_KEY"],
                reason="Live Amazon India search & pricing active via QuickCommerceAPI.",
            )

        return IntegrationStatusInfo(
            retailer=self.retailer_key,
            display_name=self.display_name,
            platform_type=self.platform_type,
            status=IntegrationState.PENDING_APPROVAL,
            access_mechanism=self.access_mechanism,
            source_name="quickcommerceapi:Amazon",
            required_credentials=[
                "QUICKCOMMERCE_API_KEY",
                "AMAZON_CLIENT_ID",
                "AMAZON_CLIENT_SECRET",
                "AMAZON_PARTNER_TAG",
            ],
            reason=(
                "Configure QUICKCOMMERCE_API_KEY in .env (100 free credits on quickcommerceapi.com, "
                "no card required) or official Amazon Creators API OAuth 2.0 credentials to activate live queries."
            ),
        )

    async def _get_bearer_token(self, client: httpx.AsyncClient) -> str:
        now = datetime.now(timezone.utc)
        if self._access_token and self._token_expires_at and now < self._token_expires_at:
            return self._access_token

        settings = get_settings()
        response = await client.post(
            self.TOKEN_URL,
            data={
                "grant_type": "client_credentials",
                "client_id": settings.amazon_client_id,
                "client_secret": settings.amazon_client_secret,
                "scope": "creatorsapi::default",
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        response.raise_for_status()
        payload = response.json()
        token = payload.get("access_token")
        if not token:
            raise RuntimeError("Amazon OAuth response missing access_token")
        expires_in = int(payload.get("expires_in", 3600))
        self._access_token = token
        self._token_expires_at = now + timedelta(seconds=max(60, expires_in - 60))
        return token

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
            token = await self._get_bearer_token(client)
            response = await client.post(
                self.CATALOG_SEARCH_URL,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
                json={
                    "keywords": query,
                    "marketplace": f"www.amazon.{settings.amazon_marketplace.lower()}",
                    "partnerTag": settings.amazon_partner_tag,
                    "partnerType": "Associates",
                    "itemCount": 10,
                    "resources": [
                        "itemInfo.title",
                        "itemInfo.byLineInfo",
                        "images.primary.large",
                        "offersV2.listings.price",
                        "offersV2.listings.availability",
                    ],
                },
            )
            response.raise_for_status()
            data = response.json()

        items = data.get("searchResult", {}).get("items", [])
        return [self.normalize_listing(item) for item in items if item.get("detailPageURL")]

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
            token = await self._get_bearer_token(client)
            response = await client.post(
                self.CATALOG_GET_URL,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
                json={
                    "itemIds": [product_id],
                    "marketplace": f"www.amazon.{settings.amazon_marketplace.lower()}",
                    "partnerTag": settings.amazon_partner_tag,
                    "partnerType": "Associates",
                    "resources": [
                        "itemInfo.title",
                        "itemInfo.byLineInfo",
                        "images.primary.large",
                        "offersV2.listings.price",
                        "offersV2.listings.availability",
                    ],
                },
            )
            response.raise_for_status()
            data = response.json()

        items = data.get("itemsResult", {}).get("items", [])
        if not items:
            return None
        return self.normalize_listing(items[0])

    def normalize_listing(self, raw_data: dict[str, Any]) -> NormalizedListing:
        if "offer_price" in raw_data or "deeplink" in raw_data:
            return normalize_qc_product(self.retailer_key, raw_data)

        item_info = raw_data.get("itemInfo", {})
        title = item_info.get("title", {}).get("displayValue") or raw_data.get("title", "Unknown Amazon Item")
        brand = item_info.get("byLineInfo", {}).get("brand", {}).get("displayValue")
        image_url = raw_data.get("images", {}).get("primary", {}).get("large", {}).get("url")

        offers = raw_data.get("offersV2", {}).get("listings") or raw_data.get("offers", {}).get("listings") or []
        price: Optional[float] = None
        mrp: Optional[float] = None
        availability = "unknown"
        if offers:
            first_offer = offers[0]
            price_obj = first_offer.get("price", {})
            money = price_obj.get("money") or price_obj
            if money.get("amount") is not None:
                price = float(money["amount"])
            saving_basis = price_obj.get("savingBasis", {}).get("money") or price_obj.get("savingBasis", {})
            if saving_basis.get("amount") is not None:
                mrp = float(saving_basis["amount"])
            avail_type = (
                first_offer.get("availability", {}).get("type")
                or first_offer.get("availability", {}).get("message")
                or ""
            ).lower()
            if "now" in avail_type or "in stock" in avail_type:
                availability = "in_stock"
            elif "out" in avail_type:
                availability = "out_of_stock"

        return NormalizedListing(
            retailer=self.retailer_key,
            external_product_id=raw_data.get("asin"),
            product_name=title,
            brand=brand,
            price=price,
            mrp=mrp,
            availability=availability,
            product_url=raw_data.get("detailPageURL", ""),
            image_url=image_url,
            source=self.source_name,
            fetched_at=datetime.now(timezone.utc),
            raw_attributes={"asin": raw_data.get("asin")},
        )
