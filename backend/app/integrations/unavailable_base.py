"""Shared base for platforms without a free permitted public/affiliate API."""

from typing import Any, Optional

from backend.app.integrations.base import (
    BaseRetailerConnector,
    ConnectorUnavailableError,
    IntegrationState,
    IntegrationStatusInfo,
    NormalizedListing,
)


class UnavailablePlatformConnector(BaseRetailerConnector):
    """Honest connector for platforms lacking a free, permitted API or public feed."""

    unavailable_reason: str = ""
    access_mechanism = "No public or free affiliate catalog API available"
    source_name = "unavailable"

    def get_integration_status(self) -> IntegrationStatusInfo:
        return IntegrationStatusInfo(
            retailer=self.retailer_key,
            display_name=self.display_name,
            platform_type=self.platform_type,
            status=IntegrationState.UNAVAILABLE,
            access_mechanism=self.access_mechanism,
            source_name=self.source_name,
            required_credentials=[],
            reason=self.unavailable_reason,
        )

    async def search_products(self, query: str) -> list[NormalizedListing]:
        raise ConnectorUnavailableError(
            self.retailer_key,
            IntegrationState.UNAVAILABLE,
            self.unavailable_reason,
        )

    async def get_product_details(self, product_id: str) -> Optional[NormalizedListing]:
        raise ConnectorUnavailableError(
            self.retailer_key,
            IntegrationState.UNAVAILABLE,
            self.unavailable_reason,
        )

    def normalize_listing(self, raw_data: dict[str, Any]) -> NormalizedListing:
        raise ConnectorUnavailableError(
            self.retailer_key,
            IntegrationState.UNAVAILABLE,
            self.unavailable_reason,
        )
