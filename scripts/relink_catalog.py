"""Zero-credit catalog re-linking & categorization script for existing SQLite listings."""

from collections import defaultdict
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from sqlalchemy import select  # noqa: E402

from backend.app.core.config import get_settings  # noqa: E402
from backend.app.database.session import SessionLocal, init_db  # noqa: E402
from backend.app.models.entities import (  # noqa: E402
    Alert,
    Product,
    Recommendation,
    RetailerListing,
    SpendRecord,
    Watchlist,
)
from ml.product_matching.attribute_extractor import extract_attributes, infer_category  # noqa: E402
from ml.product_matching.matcher import MatchCandidate, ProductMatcher  # noqa: E402


def relink_catalog() -> None:
    init_db()
    settings = get_settings()
    matcher = ProductMatcher(
        accept_threshold=settings.match_accept_threshold,
        ambiguous_threshold=settings.match_ambiguous_threshold,
    )

    with SessionLocal() as db:
        listings = db.scalars(select(RetailerListing).order_by(RetailerListing.id)).all()
        old_products_count = len(db.scalars(select(Product)).all())

        # Record any existing user links before rebuilding canonical grouping
        old_pid_by_listing = {l.id: l.product_id for l in listings if l.product_id is not None}

        # Clear product_id on listings temporarily and remove old products without breaking watchlists
        watchlists = db.scalars(select(Watchlist)).all()
        alerts = db.scalars(select(Alert)).all()
        recs = db.scalars(select(Recommendation)).all()
        spends = db.scalars(select(SpendRecord)).all()

        # Map old product_id -> list of listing_ids
        listings_by_old_pid: dict[int, list[int]] = defaultdict(list)
        for lid, pid in old_pid_by_listing.items():
            listings_by_old_pid[pid].append(lid)

        for l in listings:
            l.product_id = None
        db.flush()

        # Re-match deterministically: sort cleaner titles (Flipkart/Amazon short) first so canonical names are crisp
        retailer_priority = {"flipkart": 0, "croma": 1, "zepto": 2, "instamart": 3, "blinkit": 4, "amazon": 5}
        ordered_listings = sorted(
            listings,
            key=lambda x: (retailer_priority.get(x.retailer, 9), len(x.title), x.id),
        )

        canonical_products: list[Product] = []
        new_pid_by_listing: dict[int, int] = {}

        for listing in ordered_listings:
            candidates = [
                MatchCandidate(
                    product_id=p.id,
                    canonical_name=p.canonical_name,
                    brand=p.brand,
                    model=p.model,
                    variant=p.variant,
                    attributes=p.attributes,
                )
                for p in canonical_products
            ]
            attrs = extract_attributes(title=listing.title)
            res = matcher.find_best_match(title=listing.title, candidates=candidates)

            if res.is_match and res.matched_product_id is not None:
                listing.product_id = res.matched_product_id
                listing.match_confidence = res.confidence
                new_pid_by_listing[listing.id] = res.matched_product_id
            elif res.method == "low_confidence_unmatched":
                # Keep unmatched if genuinely ambiguous
                listing.product_id = None
                listing.match_confidence = res.confidence
            else:
                variant_parts = [
                    part
                    for part in [
                        f"{attrs.ram_gb}GB RAM" if attrs.ram_gb else None,
                        f"{attrs.storage_gb}GB" if attrs.storage_gb else None,
                        attrs.pack_size,
                        " ".join(t.title() for t in attrs.variant_tiers) if attrs.variant_tiers else None,
                        attrs.color.title() if attrs.color else None,
                    ]
                    if part
                ]
                new_prod = Product(
                    canonical_name=listing.title.strip(),
                    brand=attrs.brand.title() if attrs.brand else None,
                    model=attrs.model,
                    variant=" / ".join(variant_parts) if variant_parts else None,
                    category=infer_category(listing.title),
                    attributes=attrs.to_dict(),
                )
                db.add(new_prod)
                db.flush()
                canonical_products.append(new_prod)
                listing.product_id = new_prod.id
                listing.match_confidence = 1.0
                new_pid_by_listing[listing.id] = new_prod.id

        # Remap old product foreign keys to the new canonical product ids
        def remap_pid(old_pid: int | None) -> int | None:
            if old_pid is None:
                return None
            for lid in listings_by_old_pid.get(old_pid, []):
                if lid in new_pid_by_listing:
                    return new_pid_by_listing[lid]
            return None

        seen_wl: set[tuple[int, int]] = set()
        for wl in watchlists:
            mapped = remap_pid(wl.product_id)
            if mapped and (wl.user_id, mapped) not in seen_wl:
                wl.product_id = mapped
                seen_wl.add((wl.user_id, mapped))
            else:
                db.delete(wl)

        for al in alerts:
            mapped = remap_pid(al.product_id)
            if mapped:
                al.product_id = mapped
            else:
                db.delete(al)

        for rec in recs:
            db.delete(rec)

        for sp in spends:
            sp.product_id = remap_pid(sp.product_id)

        db.flush()

        # Delete orphaned old products that have no listings anymore
        new_ids = {p.id for p in canonical_products}
        for prod in db.scalars(select(Product)).all():
            if prod.id not in new_ids:
                db.delete(prod)

        db.commit()

        # Summary report
        multi = []
        for prod in canonical_products:
            prod_listings = [l for l in ordered_listings if l.product_id == prod.id]
            rets = sorted({l.retailer for l in prod_listings})
            if len(rets) >= 2:
                multi.append((prod.id, prod.canonical_name, rets))

        print(f"Relinked {len(listings)} listings: {old_products_count} -> {len(canonical_products)} canonical products")
        print(f"Multi-retailer compared products: {len(multi)}")
        for pid, name, rets in multi[:25]:
            print(f"  [{pid}] {name} -> {rets}")


if __name__ == "__main__":
    relink_catalog()
