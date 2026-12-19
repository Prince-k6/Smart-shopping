"""Buyhatke-inspired Deal Score, Hot Deals feed, and Lookalike Alternatives service."""

from collections import defaultdict
from typing import Optional

from rapidfuzz import fuzz
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.integrations.registry import registry
from backend.app.models.entities import PriceObservation, Product, RetailerListing
from backend.app.schemas.api import (
    DealScoreOut,
    DealsFeedResponse,
    HotDealItem,
    LookalikeProductOut,
)
from backend.app.services.historical_service import compute_product_analytics
from backend.app.services.ml_forecasting_service import run_product_forecast
from backend.app.services.price_aggregation_service import compare_product_offers
from backend.app.services.search_service import _category_matches, build_product_summary
from ml.product_matching.normalizer import normalize_text


def compute_deal_score(db: Session, product: Product) -> DealScoreOut:
    """Compute a transparent 0-100 Deal Score purely from verified SQLite offers, history, and ML."""
    comparison = compare_product_offers(db, product)
    analytics = compute_product_analytics(db, product.id)
    cheapest = comparison.cheapest_offer

    if cheapest is None or cheapest.price is None:
        return DealScoreOut(
            product_id=product.id,
            score=50,
            verdict="TRACKING STARTED",
            reasons=["No priced offers recorded yet for this product."],
        )

    score = 52.0
    reasons: list[str] = []
    current_price = cheapest.price

    # 1. Cross-store spread bonus (Buyhatke price comparison savings)
    cross_store_savings = comparison.price_spread if (comparison.price_spread and comparison.price_spread > 0) else None
    if cross_store_savings and current_price > 0:
        spread_pct = (cross_store_savings / (current_price + cross_store_savings)) * 100.0
        bonus = min(22.0, spread_pct * 1.4)
        score += bonus
        reasons.append(
            f"Save ₹{cross_store_savings:,.0f} on {cheapest.retailer_display_name} compared to highest tracked store."
        )

    # 2. Discount vs verified MRP & fake-discount reality check
    discount_vs_mrp_pct = cheapest.discount_pct
    if discount_vs_mrp_pct is not None and discount_vs_mrp_pct > 0:
        score += min(16.0, discount_vs_mrp_pct * 0.45)
        reasons.append(f"{discount_vs_mrp_pct:.1f}% below verified MRP (₹{cheapest.mrp:,.0f}).")

    # 3. Historical price position
    vs_average_pct: Optional[float] = None
    vs_lowest_pct: Optional[float] = None
    is_fake_discount_suspected = False

    avg_ref = analytics.avg_30d or analytics.average_price
    if avg_ref and avg_ref > 0:
        vs_average_pct = round(((current_price - avg_ref) / avg_ref) * 100.0, 2)
        if vs_average_pct <= -4.0:
            score += min(16.0, abs(vs_average_pct) * 1.3)
            reasons.append(f"{abs(vs_average_pct):.1f}% cheaper than its recorded average (₹{avg_ref:,.0f}).")
        elif vs_average_pct >= 5.0:
            score -= min(18.0, vs_average_pct * 1.1)
            reasons.append(f"{vs_average_pct:.1f}% above its recorded average (₹{avg_ref:,.0f}).")
            if discount_vs_mrp_pct is not None and discount_vs_mrp_pct >= 20.0:
                is_fake_discount_suspected = True
                reasons.append("Caution: High MRP discount badge despite price sitting above historical average.")

    if analytics.lowest_price and analytics.lowest_price > 0:
        vs_lowest_pct = round(((current_price - analytics.lowest_price) / analytics.lowest_price) * 100.0, 2)
        if vs_lowest_pct <= 2.0 and analytics.observation_count >= 2:
            score += 12.0
            reasons.append(f"At or within 2% of lowest recorded price (₹{analytics.lowest_price:,.0f}).")
        elif vs_lowest_pct >= 12.0:
            score -= 10.0
            reasons.append(f"{vs_lowest_pct:.1f}% higher than its lowest recorded price (₹{analytics.lowest_price:,.0f}).")

    # 4. ML forecast signal when sufficient history exists
    _, forecast_out = run_product_forecast(db, product.id)
    if forecast_out.status == "AVAILABLE" and forecast_out.predicted_price is not None:
        mae = forecast_out.mae or 0.0
        delta = forecast_out.predicted_price - current_price
        if delta < -max(mae, current_price * 0.02):
            score -= 12.0
            reasons.append(
                f"{forecast_out.selected_model} forecasts a further dip toward ₹{forecast_out.predicted_price:,.0f}."
            )
        elif delta > max(mae, current_price * 0.02):
            score += 8.0
            reasons.append(
                f"{forecast_out.selected_model} expects prices to rise toward ₹{forecast_out.predicted_price:,.0f}."
            )

    if not reasons:
        reasons.append(
            f"Currently tracked at ₹{current_price:,.0f} on {cheapest.retailer_display_name} ({analytics.observation_count} observation(s))."
        )

    final_score = int(round(max(5.0, min(99.0, score))))
    if analytics.observation_count < 2 and not cross_store_savings and (discount_vs_mrp_pct or 0) < 5:
        verdict = "TRACKING STARTED"
    elif final_score >= 75:
        verdict = "GREAT DEAL"
    elif final_score >= 58:
        verdict = "GOOD PRICE"
    elif final_score >= 42:
        verdict = "FAIR"
    else:
        verdict = "WAIT / OVERPRICED"

    return DealScoreOut(
        product_id=product.id,
        score=final_score,
        verdict=verdict,
        discount_vs_mrp_pct=discount_vs_mrp_pct,
        vs_average_pct=vs_average_pct,
        vs_lowest_pct=vs_lowest_pct,
        cross_store_savings=cross_store_savings,
        is_fake_discount_suspected=is_fake_discount_suspected,
        reasons=reasons,
    )


def get_hot_deals_feed(
    db: Session,
    category: Optional[str] = None,
    retailer: Optional[str] = None,
    multi_store_only: bool = False,
    min_observations: int = 0,
    sort_by: str = "score",
    limit: int = 24,
) -> DealsFeedResponse:
    """Return top deals from SQLite products in a fast bulk pass (no N+1 commits or ML refits)."""
    products = db.scalars(select(Product).order_by(Product.id.desc())).all()
    if category:
        products = [p for p in products if _category_matches(category, p)]
    if not products:
        return DealsFeedResponse(total_deals=0, multi_store_count=0, deals=[])

    product_ids = [p.id for p in products]
    listings = db.scalars(
        select(RetailerListing).where(RetailerListing.product_id.in_(product_ids))
    ).all()
    listings_by_pid: dict[int, list[RetailerListing]] = defaultdict(list)
    listing_ids: list[int] = []
    for l in listings:
        if l.product_id is not None:
            listings_by_pid[l.product_id].append(l)
            listing_ids.append(l.id)

    obs_by_lid: dict[int, list[PriceObservation]] = defaultdict(list)
    if listing_ids:
        all_obs = db.scalars(
            select(PriceObservation)
            .where(PriceObservation.listing_id.in_(listing_ids))
            .order_by(PriceObservation.collected_at.asc(), PriceObservation.id.asc())
        ).all()
        for o in all_obs:
            obs_by_lid[o.listing_id].append(o)

    display_names = {c.retailer_key: c.display_name for c in registry.all()}
    items: list[HotDealItem] = []
    multi_store_count = 0

    for product in products:
        prod_listings = listings_by_pid.get(product.id, [])
        if not prod_listings:
            continue

        offer_rows: list[tuple[RetailerListing, PriceObservation, float]] = []
        all_prices: list[float] = []
        for l in prod_listings:
            obs_list = obs_by_lid.get(l.id, [])
            valid_obs = [o for o in obs_list if o.price is not None and o.price > 0]
            if not valid_obs:
                continue
            all_prices.extend(float(o.price) for o in valid_obs)
            latest = valid_obs[-1]
            final_p = round(float(latest.price) + float(latest.delivery_charge or 0.0), 2)
            offer_rows.append((l, latest, final_p))

        if not offer_rows:
            continue

        in_stock = [r for r in offer_rows if r[1].availability != "out_of_stock"]
        ranked = sorted(in_stock if in_stock else offer_rows, key=lambda r: r[2])
        best_listing, best_obs, best_final = ranked[0]
        highest_price = max(r[2] for r in ranked)
        retailers = sorted({r[0].retailer for r in offer_rows})

        if len(retailers) >= 2:
            multi_store_count += 1
        if multi_store_only and len(retailers) < 2:
            continue
        if min_observations > 0 and len(all_prices) < min_observations:
            continue
        if retailer and retailer.strip().lower() not in retailers:
            continue

        cross_store_savings = round(highest_price - best_final, 2) if len(ranked) >= 2 and highest_price > best_final else None
        mrp = float(best_obs.mrp) if best_obs.mrp and best_obs.mrp > 0 else None
        discount_pct = round(((mrp - best_obs.price) / mrp) * 100.0, 2) if mrp and mrp > best_obs.price else None

        # Fast Deal Score computation
        score = 52.0
        if cross_store_savings and best_obs.price > 0:
            spread_pct = (cross_store_savings / (best_obs.price + cross_store_savings)) * 100.0
            score += min(22.0, spread_pct * 1.4)
        if discount_pct and discount_pct > 0:
            score += min(16.0, discount_pct * 0.45)
        if all_prices:
            avg_p = sum(all_prices) / len(all_prices)
            low_p = min(all_prices)
            vs_avg = ((best_obs.price - avg_p) / avg_p) * 100.0 if avg_p > 0 else 0.0
            vs_low = ((best_obs.price - low_p) / low_p) * 100.0 if low_p > 0 else 0.0
            if vs_avg <= -4.0:
                score += min(16.0, abs(vs_avg) * 1.3)
            elif vs_avg >= 5.0:
                score -= min(18.0, vs_avg * 1.1)
            if vs_low <= 2.0 and len(all_prices) >= 2:
                score += 12.0

        final_score = int(round(max(5.0, min(99.0, score))))
        if len(all_prices) < 2 and not cross_store_savings and (discount_pct or 0) < 5:
            verdict = "TRACKING STARTED"
        elif final_score >= 75:
            verdict = "GREAT DEAL"
        elif final_score >= 58:
            verdict = "GOOD PRICE"
        elif final_score >= 42:
            verdict = "FAIR"
        else:
            verdict = "WAIT / OVERPRICED"

        image_url = best_listing.image_url or next((r[0].image_url for r in offer_rows if r[0].image_url), None)
        items.append(
            HotDealItem(
                product_id=product.id,
                canonical_name=product.canonical_name,
                brand=product.brand,
                category=product.category,
                variant=product.variant,
                image_url=image_url,
                best_retailer=best_listing.retailer,
                best_retailer_display=display_names.get(best_listing.retailer, best_listing.retailer.title()),
                best_price=float(best_obs.price),
                mrp=mrp,
                discount_pct=discount_pct,
                highest_store_price=highest_price,
                cross_store_savings=cross_store_savings,
                offer_count=len(offer_rows),
                observation_count=len(all_prices),
                retailers=retailers,
                deal_score=final_score,
                verdict=verdict,
                product_url=best_listing.product_url,
            )
        )

    if sort_by == "savings":
        items.sort(
            key=lambda x: (x.cross_store_savings or 0.0, x.deal_score, x.discount_pct or 0.0),
            reverse=True,
        )
    elif sort_by == "discount":
        items.sort(
            key=lambda x: (x.discount_pct or 0.0, x.deal_score, x.cross_store_savings or 0.0),
            reverse=True,
        )
    else:
        items.sort(
            key=lambda x: (len(x.retailers) >= 2, x.deal_score, x.cross_store_savings or 0.0, x.discount_pct or 0.0),
            reverse=True,
        )

    return DealsFeedResponse(
        total_deals=len(items),
        multi_store_count=multi_store_count,
        deals=items[:limit],
    )


def get_lookalike_products(
    db: Session,
    product: Product,
    limit: int = 6,
) -> list[LookalikeProductOut]:
    """Find real similar products or cheaper variant alternatives stored in SQLite (Buyhatke Lookalike)."""
    base_summary = build_product_summary(db, product)
    base_price = base_summary.lowest_current_price
    base_norm = normalize_text(product.canonical_name, remove_noise=True)

    candidates = db.scalars(select(Product).where(Product.id != product.id)).all()
    scored: list[tuple[float, Product, str]] = []

    for cand in candidates:
        same_cat = bool(product.category and cand.category and product.category.lower() == cand.category.lower())
        same_brand = bool(product.brand and cand.brand and product.brand.lower() == cand.brand.lower())
        if product.category and cand.category and not same_cat:
            continue

        cand_norm = normalize_text(cand.canonical_name, remove_noise=True)
        sim = fuzz.token_set_ratio(base_norm, cand_norm) / 100.0
        if same_brand:
            sim += 0.15
        if same_cat:
            sim += 0.10
        if sim < 0.55 and not same_brand:
            continue

        if same_brand and fuzz.token_set_ratio(base_norm, cand_norm) >= 70:
            reason = "Same model family • Variant or color alternative"
        elif same_brand:
            reason = f"Same brand ({cand.brand}) in {cand.category or 'catalog'}"
        else:
            reason = f"Similar {cand.category or 'product'} alternative"
        scored.append((sim, cand, reason))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    results: list[LookalikeProductOut] = []
    for _, cand, reason in scored[: limit * 2]:
        summary = build_product_summary(db, cand)
        if summary.lowest_current_price is None:
            continue
        diff = (
            round(summary.lowest_current_price - base_price, 2)
            if base_price is not None and summary.lowest_current_price is not None
            else None
        )
        results.append(
            LookalikeProductOut(
                product_id=cand.id,
                canonical_name=cand.canonical_name,
                brand=cand.brand,
                variant=cand.variant,
                category=cand.category,
                image_url=summary.image_url,
                lowest_current_price=summary.lowest_current_price,
                cheapest_retailer=summary.cheapest_retailer,
                offer_count=summary.offer_count,
                price_difference=diff,
                similarity_reason=reason,
            )
        )
        if len(results) >= limit:
            break

    return results
