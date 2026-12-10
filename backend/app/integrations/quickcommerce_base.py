"""Shared connector base for platforms powered by QuickCommerceAPI."""

from typing import Any, Optional

from backend.app.integrations.base import (
    BaseRetailerConnector,
    ConnectorUnavailableError,
    IntegrationState,
    IntegrationStatusInfo,
    NormalizedListing,
)
from backend.app.integrations.quickcommerce_client import (
    QC_PLATFORM_MAP,
    QuickCommerceClient,
    has_quickcommerce_key,
    normalize_qc_product,
)


class QuickCommercePlatformConnector(BaseRetailerConnector):
    """Connector backed by QuickCommerceAPI when QUICKCOMMERCE_API_KEY is configured."""

    supports_keyword_search: bool = True
    access_mechanism = "QuickCommerceAPI (https://api.quickcommerceapi.com)"
    source_name = "quickcommerceapi"

    def get_integration_status(self) -> IntegrationStatusInfo:
        qc_platform = QC_PLATFORM_MAP[self.retailer_key]
        if not has_quickcommerce_key():
            return IntegrationStatusInfo(
                retailer=self.retailer_key,
                display_name=self.display_name,
                platform_type=self.platform_type,
                status=IntegrationState.PENDING_APPROVAL,
                access_mechanism=self.access_mechanism,
                source_name=self.source_name,
                required_credentials=["QUICKCOMMERCE_API_KEY"],
                reason=(
                    f"Configure QUICKCOMMERCE_API_KEY in .env to enable live {self.display_name} "
                    f"(platform={qc_platform}) via QuickCommerceAPI (100 free credits on signup, "
                    f"no credit card required)."
                ),
            )

        note = (
            f"Live {self.display_name} search & pricing active via QuickCommerceAPI (platform={qc_platform})."
            if self.supports_keyword_search
            else (
                f"Live {self.display_name} item/URL lookup active via QuickCommerceAPI (platform={qc_platform}). "
                f"Note: QuickCommerceAPI supports Croma via product URL/item ID lookup (/v1/item), not keyword search."
            )
        )
        return IntegrationStatusInfo(
            retailer=self.retailer_key,
            display_name=self.display_name,
            platform_type=self.platform_type,
            status=IntegrationState.ACTIVE,
            access_mechanism=self.access_mechanism,
            source_name=f"quickcommerceapi:{qc_platform}",
            required_credentials=["QUICKCOMMERCE_API_KEY"],
            reason=note,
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
        if not self.supports_keyword_search:
            return []
        return await QuickCommerceClient.search(
            self.retailer_key, query=query, lat=lat, lon=lon, pincode=pincode
        )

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
        return await QuickCommerceClient.get_item(
            self.retailer_key, item_id=product_id, lat=lat, lon=lon, pincode=pincode
        )

    def normalize_listing(self, raw_data: dict[str, Any]) -> NormalizedListing:
        return normalize_qc_product(self.retailer_key, raw_data)
