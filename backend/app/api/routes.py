"""API routes for Smart Shopping & Price Intelligence platform."""

import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user
from backend.app.core.config import get_settings
from backend.app.database.session import get_db
from backend.app.integrations.base import IntegrationStatusInfo, NormalizedListing
from backend.app.integrations.quickcommerce_client import (
    QC_REVERSE_PLATFORM_MAP,
    QuickCommerceClient,
    has_quickcommerce_key,
)
from backend.app.integrations.registry import registry
from backend.app.models.entities import PriceObservation, Product, RetailerListing, SearchCache, User
from backend.app.schemas.api import (
    AlertOut,
    BulkObservationImportRequest,
    DealScoreOut,
    DealsFeedResponse,
    ForecastOut,
    LookalikeProductOut,
    ObservationCreateRequest,
    ObservationIngestResult,
    OffersComparisonOut,
    ProductAnalyticsOut,
    ProductDetailOut,
    ProductHistoryOut,
    RecommendationOut,
    SearchResponse,
    SpendLensSummaryOut,
    SpendRecordCreateRequest,
    SpendRecordOut,
    TokenResponse,
    UrlLookupRequest,
    UrlLookupResponse,
    UserLoginRequest,
    UserOut,
    UserRegisterRequest,
    WatchlistAddRequest,
    WatchlistItemOut,
    WatchlistUpdateRequest,
)
from backend.app.services.auth_service import authenticate_user, register_user
from backend.app.services.deal_score_service import (
    compute_deal_score,
    get_hot_deals_feed,
    get_lookalike_products,
)
from backend.app.services.historical_service import compute_product_analytics, get_product_history
from backend.app.services.ml_forecasting_service import run_product_forecast
from backend.app.services.notification_service import list_user_alerts, mark_alert_read
from backend.app.services.price_aggregation_service import compare_product_offers, get_product_offers
from backend.app.services.price_persistence_service import persist_listing_and_observation
from backend.app.services.recommendation_service import get_product_recommendation
from backend.app.services.retailer_service import sync_and_list_statuses
from backend.app.services.search_service import build_product_summary, search_products
from backend.app.services.spend_lens_service import (
    create_spend_record,
    delete_spend_record,
    get_spend_lens_summary,
)
from backend.app.services.watchlist_service import (
    delete_watchlist_item,
    list_watchlist,
    upsert_watchlist_item,
)

router = APIRouter(prefix="/api")


def _get_product_or_404(db: Session, product_id: int) -> Product:
    product = db.scalar(select(Product).where(Product.id == product_id))
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    return product


def _ingest_user_observation(
    db: Session,
    payload: ObservationCreateRequest,
    source_label: str = "user_submitted",
) -> ObservationIngestResult:
    retailer_key = payload.retailer.strip().lower()
    if retailer_key not in registry.supported_retailers():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported retailer '{payload.retailer}'. Supported: {', '.join(registry.supported_retailers())}",
        )

    listing = NormalizedListing(
        retailer=retailer_key,
        external_product_id=payload.external_product_id,
        product_name=payload.product_title.strip(),
        brand=payload.brand.strip() if payload.brand else None,
        model=payload.model.strip() if payload.model else None,
        variant=payload.variant.strip() if payload.variant else None,
        category=payload.category.strip() if payload.category else None,
        price=payload.price,
        mrp=payload.mrp,
        delivery_charge=payload.delivery_charge,
        availability=payload.availability.strip(),
        location=payload.location.strip() if payload.location else None,
        product_url=payload.product_url.strip(),
        image_url=payload.image_url.strip() if payload.image_url else None,
        source=source_label,
        fetched_at=payload.collected_at or datetime.now(timezone.utc),
    )

    product_id, listing_id, obs_id, deduplicated, confidence, alerts_triggered = (
        persist_listing_and_observation(
            db=db,
            listing=listing,
            collection_event_id=payload.collection_event_id,
        )
    )
    return ObservationIngestResult(
        product_id=product_id,
        listing_id=listing_id,
        observation_id=obs_id,
        deduplicated=deduplicated,
        match_confidence=confidence,
        alerts_triggered=alerts_triggered,
    )


# --- Health & Platform Status ---

@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/integrations", response_model=list[IntegrationStatusInfo])
def list_integrations(db: Session = Depends(get_db)) -> list[IntegrationStatusInfo]:
    return sync_and_list_statuses(db)


@router.get("/integrations/credits")
async def get_quickcommerce_credits(db: Session = Depends(get_db)) -> dict[str, object]:
    cached_queries = db.scalar(select(func.count(SearchCache.id))) or 0
    cached_credits = db.scalar(select(func.coalesce(func.sum(SearchCache.credits_cost), 0))) or 0
    cache_stats = {
        "cached_queries": int(cached_queries),
        "cached_credits_tracked": int(cached_credits),
        "cache_ttl_hours": get_settings().qc_cache_ttl_hours,
    }
    if not has_quickcommerce_key():
        return {
            "configured": False,
            "credits": None,
            "cache_stats": cache_stats,
            "message": "QUICKCOMMERCE_API_KEY not configured.",
        }
    try:
        data = await QuickCommerceClient.get_credits()
        return {"configured": True, "credits": data, "cache_stats": cache_stats}
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to query QuickCommerceAPI credits: {exc}",
        ) from exc


@router.post("/integrations/lookup-url", response_model=UrlLookupResponse)
async def lookup_product_by_url(
    payload: UrlLookupRequest,
    db: Session = Depends(get_db),
) -> UrlLookupResponse:
    if not has_quickcommerce_key():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="QUICKCOMMERCE_API_KEY is required to resolve and look up live product URLs.",
        )

    try:
        resolved = await QuickCommerceClient.resolve_item_url(payload.url.strip())
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not resolve product URL via QuickCommerceAPI: {exc}",
        ) from exc

    platform_raw = str(resolved.get("platform") or resolved.get("data", {}).get("platform") or "")
    item_id = str(resolved.get("item_id") or resolved.get("data", {}).get("item_id") or "")
    retailer_key = QC_REVERSE_PLATFORM_MAP.get(platform_raw.lower())
    if not retailer_key or not item_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported or unrecognized platform URL (resolved={resolved}).",
        )

    # Check if this item was already fetched recently in SQLite (saves 1 credit)
    if not payload.force_refresh:
        existing_listing = db.scalar(
            select(RetailerListing).where(
                RetailerListing.retailer == retailer_key,
                RetailerListing.external_product_id == item_id,
            )
        )
        if existing_listing is not None:
            latest_obs = db.scalar(
                select(PriceObservation)
                .where(PriceObservation.listing_id == existing_listing.id)
                .order_by(desc(PriceObservation.collected_at), desc(PriceObservation.id))
                .limit(1)
            )
            if latest_obs is not None:
                obs_dt = latest_obs.collected_at
                if obs_dt.tzinfo is None:
                    obs_dt = obs_dt.replace(tzinfo=timezone.utc)
                ttl_cutoff = datetime.now(timezone.utc) - timedelta(hours=get_settings().qc_cache_ttl_hours)
                if obs_dt >= ttl_cutoff:
                    return UrlLookupResponse(
                        retailer=existing_listing.retailer,
                        product_id=existing_listing.product_id,
                        listing_id=existing_listing.id,
                        observation_id=latest_obs.id,
                        product_name=existing_listing.title,
                        price=latest_obs.price,
                        mrp=latest_obs.mrp,
                        availability=latest_obs.availability,
                        product_url=existing_listing.product_url,
                        source=latest_obs.source,
                        cache_hit=True,
                        credits_spent=0,
                    )

    try:
        listing = await QuickCommerceClient.get_item(
            retailer_key,
            item_id=item_id,
            lat=payload.lat,
            lon=payload.lon,
            pincode=payload.pincode,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"QuickCommerceAPI item lookup failed: {exc}",
        ) from exc

    if listing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Item not found or unavailable at the selected location.",
        )

    product_id, listing_id, obs_id, _, _, _ = persist_listing_and_observation(db, listing)
    return UrlLookupResponse(
        retailer=listing.retailer,
        product_id=product_id,
        listing_id=listing_id,
        observation_id=obs_id,
        product_name=listing.product_name,
        price=listing.price,
        mrp=listing.mrp,
        availability=listing.availability,
        product_url=listing.product_url,
        source=listing.source,
        cache_hit=False,
        credits_spent=1,
    )


@router.get("/categories")
def list_dynamic_categories(db: Session = Depends(get_db)) -> list[dict[str, object]]:
    rows = db.execute(
        select(Product.category, func.count(Product.id))
        .where(Product.category.is_not(None), Product.category != "")
        .group_by(Product.category)
        .order_by(func.count(Product.id).desc())
    ).all()
    return [{"category": cat, "product_count": int(cnt)} for cat, cnt in rows]


# --- Search & Products ---

@router.get("/search", response_model=SearchResponse)
async def search_endpoint(
    q: str = Query(default="", description="Product name, brand, model, or keywords"),
    retailer: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    platforms: Optional[str] = Query(default=None, description="Comma-separated platforms for live fetch"),
    live: bool = Query(default=True, description="Query active live connectors when true"),
    force_refresh: bool = Query(default=False, description="Bypass SQLite cache and fetch fresh live data"),
    lat: Optional[float] = Query(default=None),
    lon: Optional[float] = Query(default=None),
    pincode: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> SearchResponse:
    platform_list = [p.strip().lower() for p in platforms.split(",") if p.strip()] if platforms else None
    return await search_products(
        db=db,
        query=q,
        retailer=retailer,
        category=category,
        platforms=platform_list,
        run_live_connectors=live,
        force_refresh=force_refresh,
        lat=lat,
        lon=lon,
        pincode=pincode,
    )


@router.get("/deals", response_model=DealsFeedResponse)
def get_deals_feed(
    category: Optional[str] = Query(default=None),
    retailer: Optional[str] = Query(default=None),
    multi_store_only: bool = Query(default=False),
    min_observations: int = Query(default=0, ge=0),
    sort_by: str = Query(default="score"),
    limit: int = Query(default=24, ge=1, le=100),
    db: Session = Depends(get_db),
) -> DealsFeedResponse:
    return get_hot_deals_feed(
        db=db,
        category=category,
        retailer=retailer,
        multi_store_only=multi_store_only,
        min_observations=min_observations,
        sort_by=sort_by,
        limit=limit,
    )


@router.get("/products/{product_id}", response_model=ProductDetailOut)
def get_product_detail(product_id: int, db: Session = Depends(get_db)) -> ProductDetailOut:
    product = _get_product_or_404(db, product_id)
    summary = build_product_summary(db, product)
    offers = get_product_offers(db, product)
    return ProductDetailOut(**summary.model_dump(), offers=offers)


@router.get("/products/{product_id}/offers", response_model=OffersComparisonOut)
def get_product_offers_comparison(
    product_id: int, db: Session = Depends(get_db)
) -> OffersComparisonOut:
    product = _get_product_or_404(db, product_id)
    return compare_product_offers(db, product)


@router.get("/products/{product_id}/history", response_model=ProductHistoryOut)
def get_product_price_history(
    product_id: int,
    days: Optional[int] = Query(default=None, ge=1, le=3650),
    db: Session = Depends(get_db),
) -> ProductHistoryOut:
    _get_product_or_404(db, product_id)
    return get_product_history(db, product_id, days=days)


@router.get("/products/{product_id}/analytics", response_model=ProductAnalyticsOut)
def get_product_price_analytics(
    product_id: int, db: Session = Depends(get_db)
) -> ProductAnalyticsOut:
    _get_product_or_404(db, product_id)
    return compute_product_analytics(db, product_id)


@router.get("/products/{product_id}/prediction", response_model=ForecastOut)
def get_product_prediction(
    product_id: int,
    horizon_days: int = Query(default=7, ge=1, le=30),
    retrain: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> ForecastOut:
    _get_product_or_404(db, product_id)
    _, out = run_product_forecast(
        db, product_id, horizon_days=horizon_days, force_retrain=retrain
    )
    return out


@router.get("/products/{product_id}/recommendation", response_model=RecommendationOut)
def get_product_recommendation_endpoint(
    product_id: int, db: Session = Depends(get_db)
) -> RecommendationOut:
    product = _get_product_or_404(db, product_id)
    return get_product_recommendation(db, product)


@router.get("/products/{product_id}/deal-score", response_model=DealScoreOut)
def get_product_deal_score_endpoint(
    product_id: int, db: Session = Depends(get_db)
) -> DealScoreOut:
    product = _get_product_or_404(db, product_id)
    return compute_deal_score(db, product)


@router.get("/products/{product_id}/alternatives", response_model=list[LookalikeProductOut])
def get_product_alternatives_endpoint(
    product_id: int,
    limit: int = Query(default=6, ge=1, le=20),
    db: Session = Depends(get_db),
) -> list[LookalikeProductOut]:
    product = _get_product_or_404(db, product_id)
    return get_lookalike_products(db, product, limit=limit)


# --- User-Provided Observations & Feed Import ---

@router.post(
    "/observations",
    response_model=ObservationIngestResult,
    status_code=status.HTTP_201_CREATED,
)
def submit_observation(
    payload: ObservationCreateRequest,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ObservationIngestResult:
    return _ingest_user_observation(db, payload, source_label="user_submitted")


@router.post("/observations/import", status_code=status.HTTP_201_CREATED)
def import_observations_json(
    payload: BulkObservationImportRequest,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    results = [
        _ingest_user_observation(db, item, source_label="user_json_import")
        for item in payload.observations
    ]
    return {
        "imported_count": sum(1 for r in results if not r.deduplicated),
        "deduplicated_count": sum(1 for r in results if r.deduplicated),
        "alerts_triggered": sum(r.alerts_triggered for r in results),
        "results": results,
    }


@router.post("/observations/import-csv", status_code=status.HTTP_201_CREATED)
async def import_observations_csv(
    file: UploadFile = File(...),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file must be UTF-8 encoded.",
        ) from exc

    reader = csv.DictReader(io.StringIO(text))
    required_cols = {"retailer", "product_title", "price", "product_url"}
    if not reader.fieldnames or not required_cols.issubset(set(reader.fieldnames)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CSV must contain headers: {', '.join(sorted(required_cols))}",
        )

    results: list[ObservationIngestResult] = []
    for idx, row in enumerate(reader, start=1):
        try:
            collected_at = (
                datetime.fromisoformat(row["collected_at"].replace("Z", "+00:00"))
                if row.get("collected_at")
                else None
            )
            obs_req = ObservationCreateRequest(
                retailer=row["retailer"],
                product_title=row["product_title"],
                brand=row.get("brand") or None,
                model=row.get("model") or None,
                variant=row.get("variant") or None,
                category=row.get("category") or None,
                price=float(row["price"]),
                mrp=float(row["mrp"]) if row.get("mrp") else None,
                delivery_charge=float(row["delivery_charge"]) if row.get("delivery_charge") else None,
                availability=row.get("availability") or "in_stock",
                location=row.get("location") or None,
                product_url=row["product_url"],
                image_url=row.get("image_url") or None,
                external_product_id=row.get("external_product_id") or None,
                collected_at=collected_at,
                collection_event_id=row.get("collection_event_id") or None,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid CSV row {idx}: {exc}",
            ) from exc
        results.append(_ingest_user_observation(db, obs_req, source_label="user_csv_import"))

    return {
        "imported_count": sum(1 for r in results if not r.deduplicated),
        "deduplicated_count": sum(1 for r in results if r.deduplicated),
        "alerts_triggered": sum(r.alerts_triggered for r in results),
    }


# --- Authentication & Profile ---

@router.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_endpoint(
    payload: UserRegisterRequest, db: Session = Depends(get_db)
) -> TokenResponse:
    user, token = register_user(db, name=payload.name, email=payload.email, password=payload.password)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenResponse)
def login_endpoint(payload: UserLoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user, token = authenticate_user(db, email=payload.email, password=payload.password)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/user/profile", response_model=UserOut)
def get_profile(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)


# --- Watchlist ---

@router.get("/watchlist", response_model=list[WatchlistItemOut])
def get_watchlist(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[WatchlistItemOut]:
    return list_watchlist(db, current_user.id)


@router.post("/watchlist", response_model=WatchlistItemOut, status_code=status.HTTP_201_CREATED)
def add_to_watchlist(
    payload: WatchlistAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WatchlistItemOut:
    return upsert_watchlist_item(
        db, user_id=current_user.id, product_id=payload.product_id, target_price=payload.target_price
    )


@router.patch("/watchlist/{watchlist_id}", response_model=WatchlistItemOut)
def update_watchlist_target(
    watchlist_id: int,
    payload: WatchlistUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WatchlistItemOut:
    items = list_watchlist(db, current_user.id)
    target = next((item for item in items if item.id == watchlist_id), None)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Watchlist item not found.")
    return upsert_watchlist_item(
        db, user_id=current_user.id, product_id=target.product_id, target_price=payload.target_price
    )


@router.delete("/watchlist/{watchlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_from_watchlist(
    watchlist_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    deleted = delete_watchlist_item(db, user_id=current_user.id, watchlist_id=watchlist_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Watchlist item not found.")


# --- Alerts ---

@router.get("/alerts", response_model=list[AlertOut])
def get_alerts(
    unread_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AlertOut]:
    return list_user_alerts(db, current_user.id, unread_only=unread_only)


@router.patch("/alerts/{alert_id}/read", response_model=AlertOut)
def mark_alert_as_read(
    alert_id: int,
    is_read: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertOut:
    alert = mark_alert_read(db, user_id=current_user.id, alert_id=alert_id, is_read=is_read)
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    product = db.scalar(select(Product).where(Product.id == alert.product_id))
    return AlertOut(
        id=alert.id,
        product_id=alert.product_id,
        product_name=product.canonical_name if product else None,
        retailer=alert.retailer,
        triggered_price=alert.triggered_price,
        target_price=alert.target_price,
        message=alert.message,
        is_read=alert.is_read,
        created_at=alert.created_at,
    )


# --- Spend Lens ---

@router.get("/spend-lens", response_model=SpendLensSummaryOut)
def get_spend_lens(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SpendLensSummaryOut:
    return get_spend_lens_summary(db, current_user.id)


@router.post("/spend-lens", response_model=SpendRecordOut, status_code=status.HTTP_201_CREATED)
def add_spend_lens_record(
    payload: SpendRecordCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SpendRecordOut:
    return create_spend_record(db, current_user.id, payload)


@router.delete("/spend-lens/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_spend_lens_record(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    deleted = delete_spend_record(db, current_user.id, record_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Spend record not found.")
