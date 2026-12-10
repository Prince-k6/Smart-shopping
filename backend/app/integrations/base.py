"""Base interface and normalized data structures for retailer integrations."""

from abc import ABC, abstractmethod
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field


class IntegrationState(str, Enum):
    ACTIVE = "ACTIVE"
    PENDING_APPROVAL = "PENDING_APPROVAL"
    UNAVAILABLE = "UNAVAILABLE"
    ERROR = "ERROR"


class IntegrationStatusInfo(BaseModel):
    retailer: str
    display_name: str
    platform_type: str  # e.g., "e-commerce" or "quick-commerce"
    status: IntegrationState
    access_mechanism: str
    source_name: str
    required_credentials: list[str] = Field(default_factory=list)
    reason: str
    last_successful_sync: Optional[datetime] = None
    error_message: Optional[str] = None


class NormalizedListing(BaseModel):
    retailer: str
    external_product_id: Optional[str] = None
    product_name: str
    brand: Optional[str] = None
    model: Optional[str] = None
    variant: Optional[str] = None
    category: Optional[str] = None
    price: Optional[float] = None
    mrp: Optional[float] = None
    delivery_charge: Optional[float] = None
    availability: str = "unknown"
    location: Optional[str] = None
    product_url: str
    image_url: Optional[str] = None
    source: str
    gtin: Optional[str] = None
    fetched_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    raw_attributes: dict[str, Any] = Field(default_factory=dict)


class ConnectorUnavailableError(RuntimeError):
    """Raised when a connector is not active or permitted to execute live queries."""

    def __init__(self, retailer: str, status: IntegrationState, message: str):
        self.retailer = retailer
        self.status = status
        super().__init__(message)


class BaseRetailerConnector(ABC):
    """Common interface every Indian e-commerce / quick-commerce connector must implement."""

    retailer_key: str
    display_name: str
    platform_type: str
    access_mechanism: str
    source_name: str

    @abstractmethod
    async def search_products(self, query: str) -> list[NormalizedListing]:
        """Search retailer catalog for query and return normalized listings."""

    @abstractmethod
    async def get_product_details(self, product_id: str) -> Optional[NormalizedListing]:
        """Fetch latest details for a specific external product ID."""

    @abstractmethod
    def normalize_listing(self, raw_data: dict[str, Any]) -> NormalizedListing:
        """Convert raw retailer payload into NormalizedListing."""

    @abstractmethod
    def get_integration_status(self) -> IntegrationStatusInfo:
        """Return live availability, credential status, and reason."""
