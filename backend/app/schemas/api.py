"""Pydantic request and response schemas for all FastAPI endpoints."""

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from backend.app.integrations.base import IntegrationStatusInfo


# --- Auth & User ---

class UserRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Observations / Ingestion (User-Provided & Feed) ---

class ObservationCreateRequest(BaseModel):
    retailer: str = Field(..., description="One of amazon, flipkart, croma, blinkit, zepto, instamart")
    product_title: str = Field(..., min_length=2, max_length=500)
    brand: Optional[str] = None
    model: Optional[str] = None
    variant: Optional[str] = None
    category: Optional[str] = None
    price: float = Field(..., gt=0)
    mrp: Optional[float] = Field(default=None, gt=0)
    delivery_charge: Optional[float] = Field(default=None, ge=0)
    availability: str = Field(default="in_stock")
    location: Optional[str] = None
    product_url: str = Field(..., min_length=4)
    image_url: Optional[str] = None
    external_product_id: Optional[str] = None
    collected_at: Optional[datetime] = None
    collection_event_id: Optional[str] = None


class BulkObservationImportRequest(BaseModel):
    observations: list[ObservationCreateRequest] = Field(..., min_length=1, max_length=1000)


class ObservationIngestResult(BaseModel):
    product_id: Optional[int]
    listing_id: int
    observation_id: Optional[int]
    deduplicated: bool
    match_confidence: Optional[float]
    alerts_triggered: int


# --- Products, Offers, Search ---

class OfferItem(BaseModel):
    listing_id: int
    retailer: str
    retailer_display_name: str
    title: str
    product_url: str
    image_url: Optional[str] = None
    price: Optional[float] = None
    mrp: Optional[float] = None
    discount_pct: Optional[float] = None
    delivery_charge: Optional[float] = None
    final_price: Optional[float] = None
    availability: str
    location: Optional[str] = None
    source: str
    last_checked_at: datetime


class ProductSummaryOut(BaseModel):
    id: int
    canonical_name: str
    brand: Optional[str] = None
    model: Optional[str] = None
    variant: Optional[str] = None
    category: Optional[str] = None
    attributes: dict[str, Any] = Field(default_factory=dict)
    lowest_current_price: Optional[float] = None
    cheapest_retailer: Optional[str] = None
    offer_count: int = 0
    observation_count: int = 0
    image_url: Optional[str] = None
    created_at: datetime


class ProductDetailOut(ProductSummaryOut):
    offers: list[OfferItem] = Field(default_factory=list)


class OffersComparisonOut(BaseModel):
    product_id: int
    canonical_name: str
    cheapest_offer: Optional[OfferItem] = None
    other_offers: list[OfferItem] = Field(default_factory=list)
    price_spread: Optional[float] = None
    available_retailers: list[str] = Field(default_factory=list)
    unavailable_retailers: list[IntegrationStatusInfo] = Field(default_factory=list)
    coverage_note: str


class SearchResponse(BaseModel):
    query: str
    results: list[ProductSummaryOut]
    retailer_statuses: list[IntegrationStatusInfo]
    live_connector_errors: list[dict[str, str]] = Field(default_factory=list)
    message: str
    cache_hit: bool = False
    credits_spent: int = 0
    cached_at: Optional[datetime] = None
    queried_platforms: list[str] = Field(default_factory=list)


# --- Historical Analytics, ML Prediction, Recommendation ---

class HistoryPoint(BaseModel):
    observation_id: int
    listing_id: int
    retailer: str
    price: float
    mrp: Optional[float] = None
    availability: str
    source: str
    collected_at: datetime


class ProductHistoryOut(BaseModel):
    product_id: int
    days: Optional[int] = None
    total_points: int
    retailers: list[str]
    points: list[HistoryPoint]


class ProductAnalyticsOut(BaseModel):
    product_id: int
    observation_count: int
    lowest_price: Optional[float] = None
    lowest_price_retailer: Optional[str] = None
    lowest_price_at: Optional[datetime] = None
    highest_price: Optional[float] = None
    average_price: Optional[float] = None
    avg_7d: Optional[float] = None
    avg_30d: Optional[float] = None
    avg_90d: Optional[float] = None
    volatility_std: Optional[float] = None
    volatility_pct: Optional[float] = None
    recent_change_amount: Optional[float] = None
    recent_change_pct: Optional[float] = None
    data_sufficiency: str
    message: str


class ForecastOut(BaseModel):
    product_id: int
    status: str
    predicted_price: Optional[float] = None
    horizon_days: int
    selected_model: Optional[str] = None
    mae: Optional[float] = None
    rmse: Optional[float] = None
    baseline_mae: Optional[float] = None
    baseline_rmse: Optional[float] = None
    observations_used: int
    anomaly_count: int
    uncertainty_pct: Optional[float] = None
    retrained: bool
    model_evaluations: list[dict[str, Any]] = Field(default_factory=list)
    message: str


class RecommendationOut(BaseModel):
    product_id: int
    decision: str
    current_price: Optional[float] = None
    predicted_price: Optional[float] = None
    lowest_observed_price: Optional[float] = None
    average_price: Optional[float] = None
    observations_used: int
    model_name: Optional[str] = None
    model_mae: Optional[float] = None
    model_rmse: Optional[float] = None
    uncertainty_pct: Optional[float] = None
    explanation: str


# --- Watchlist & Alerts ---

class WatchlistAddRequest(BaseModel):
    product_id: int
    target_price: float = Field(..., gt=0)


class WatchlistUpdateRequest(BaseModel):
    target_price: float = Field(..., gt=0)


class WatchlistItemOut(BaseModel):
    id: int
    product_id: int
    canonical_name: str
    brand: Optional[str] = None
    target_price: float
    current_lowest_price: Optional[float] = None
    cheapest_retailer: Optional[str] = None
    target_met: bool = False
    created_at: datetime


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: Optional[str] = None
    retailer: str
    triggered_price: float
    target_price: float
    message: str
    is_read: bool
    created_at: datetime


class UrlLookupRequest(BaseModel):
    url: str = Field(..., min_length=8)
    lat: Optional[float] = None
    lon: Optional[float] = None
    pincode: Optional[str] = None
    force_refresh: bool = False


class UrlLookupResponse(BaseModel):
    retailer: str
    product_id: Optional[int]
    listing_id: int
    observation_id: Optional[int]
    product_name: str
    price: Optional[float]
    mrp: Optional[float]
    availability: str
    product_url: str
    source: str
    cache_hit: bool = False
    credits_spent: int = 0


# --- Buyhatke-Inspired Intelligence: Deal Score, Hot Deals, Lookalike, Spend Lens ---

class DealScoreOut(BaseModel):
    product_id: int
    score: int
    verdict: str
    discount_vs_mrp_pct: Optional[float] = None
    vs_average_pct: Optional[float] = None
    vs_lowest_pct: Optional[float] = None
    cross_store_savings: Optional[float] = None
    is_fake_discount_suspected: bool = False
    reasons: list[str] = Field(default_factory=list)


class HotDealItem(BaseModel):
    product_id: int
    canonical_name: str
    brand: Optional[str] = None
    category: Optional[str] = None
    variant: Optional[str] = None
    image_url: Optional[str] = None
    best_retailer: str
    best_retailer_display: str
    best_price: float
    mrp: Optional[float] = None
    discount_pct: Optional[float] = None
    highest_store_price: Optional[float] = None
    cross_store_savings: Optional[float] = None
    offer_count: int
    observation_count: int = 0
    retailers: list[str] = Field(default_factory=list)
    deal_score: int
    verdict: str
    product_url: str


class DealsFeedResponse(BaseModel):
    total_deals: int
    multi_store_count: int
    deals: list[HotDealItem]


class LookalikeProductOut(BaseModel):
    product_id: int
    canonical_name: str
    brand: Optional[str] = None
    variant: Optional[str] = None
    category: Optional[str] = None
    image_url: Optional[str] = None
    lowest_current_price: Optional[float] = None
    cheapest_retailer: Optional[str] = None
    offer_count: int = 0
    price_difference: Optional[float] = None
    similarity_reason: str


class SpendRecordCreateRequest(BaseModel):
    retailer: str = Field(..., min_length=2, max_length=64)
    item_title: str = Field(..., min_length=2, max_length=500)
    category: Optional[str] = None
    amount_paid: float = Field(..., gt=0)
    mrp: Optional[float] = Field(default=None, gt=0)
    product_id: Optional[int] = None
    purchased_at: Optional[datetime] = None
    notes: Optional[str] = None


class SpendRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: Optional[int] = None
    retailer: str
    item_title: str
    category: Optional[str] = None
    amount_paid: float
    mrp: Optional[float] = None
    savings: float
    purchased_at: datetime
    notes: Optional[str] = None
    created_at: datetime


class SpendLensSummaryOut(BaseModel):
    total_spent: float
    total_mrp: float
    total_saved: float
    order_count: int
    average_order_value: float
    by_retailer: list[dict[str, Any]] = Field(default_factory=list)
    by_category: list[dict[str, Any]] = Field(default_factory=list)
    by_month: list[dict[str, Any]] = Field(default_factory=list)
    records: list[SpendRecordOut] = Field(default_factory=list)

