"""Registry of all six target Indian e-commerce and quick-commerce connectors."""

from backend.app.integrations.amazon.connector import AmazonIndiaConnector
from backend.app.integrations.base import BaseRetailerConnector, IntegrationStatusInfo
from backend.app.integrations.blinkit.connector import BlinkitConnector
from backend.app.integrations.croma.connector import CromaConnector
from backend.app.integrations.flipkart.connector import FlipkartConnector
from backend.app.integrations.instamart.connector import InstamartConnector
from backend.app.integrations.zepto.connector import ZeptoConnector


class ConnectorRegistry:
    def __init__(self) -> None:
        self._connectors: dict[str, BaseRetailerConnector] = {
            "amazon": AmazonIndiaConnector(),
            "flipkart": FlipkartConnector(),
            "croma": CromaConnector(),
            "blinkit": BlinkitConnector(),
            "zepto": ZeptoConnector(),
            "instamart": InstamartConnector(),
        }

    def get(self, retailer: str) -> BaseRetailerConnector:
        key = retailer.lower().strip()
        if key not in self._connectors:
            raise KeyError(f"Unknown retailer connector: {retailer}")
        return self._connectors[key]

    def all(self) -> list[BaseRetailerConnector]:
        return list(self._connectors.values())

    def supported_retailers(self) -> list[str]:
        return list(self._connectors.keys())

    def statuses(self) -> list[IntegrationStatusInfo]:
        return [connector.get_integration_status() for connector in self._connectors.values()]


registry = ConnectorRegistry()
