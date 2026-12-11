"""Product matching service bridging SQLAlchemy canonical products and the ML ProductMatcher."""

from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.integrations.base import NormalizedListing
from backend.app.models.entities import Product
from ml.product_matching.attribute_extractor import extract_attributes, infer_category
from ml.product_matching.matcher import MatchCandidate, MatchResult, ProductMatcher


def _get_matcher() -> ProductMatcher:
    settings = get_settings()
    return ProductMatcher(
        accept_threshold=settings.match_accept_threshold,
        ambiguous_threshold=settings.match_ambiguous_threshold,
    )


def match_or_create_product(
    db: Session,
    listing: NormalizedListing,
    create_if_unmatched: bool = True,
) -> tuple[Optional[Product], MatchResult]:
    """
    Match a normalized listing against existing canonical products.
    - If confidence >= accept_threshold: links to existing Product.
    - If confidence is in the ambiguous band [ambiguous_threshold, accept_threshold):
      leaves product unmatched (None) to avoid forcing an uncertain merge.
    - If confidence < ambiguous_threshold and create_if_unmatched=True: creates a new canonical Product.
    """
    products = db.scalars(select(Product)).all()
    candidates = [
        MatchCandidate(
            product_id=p.id,
            canonical_name=p.canonical_name,
            brand=p.brand,
            model=p.model,
            variant=p.variant,
            attributes=p.attributes,
        )
        for p in products
    ]

    matcher = _get_matcher()
    result = matcher.find_best_match(
        title=listing.product_name,
        candidates=candidates,
        brand=listing.brand,
        model=listing.model,
        variant=listing.variant,
        gtin=listing.gtin,
    )

    if result.is_match and result.matched_product_id is not None:
        matched = db.scalar(select(Product).where(Product.id == result.matched_product_id))
        if matched is not None:
            return matched, result

    # Ambiguous match: do not force a merge and do not create a duplicate canonical product automatically
    if result.method == "low_confidence_unmatched":
        return None, result

    if not create_if_unmatched:
        return None, result

    attrs = extract_attributes(
        title=listing.product_name,
        explicit_brand=listing.brand,
        explicit_model=listing.model,
        explicit_variant=listing.variant,
        explicit_gtin=listing.gtin,
    )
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
    variant_str = listing.variant or (" / ".join(variant_parts) if variant_parts else None)

    new_product = Product(
        canonical_name=listing.product_name.strip(),
        brand=attrs.brand.title() if attrs.brand else listing.brand,
        model=attrs.model or listing.model,
        variant=variant_str,
        category=infer_category(listing.product_name, listing.category),
        attributes=attrs.to_dict(),
    )
    db.add(new_product)
    db.flush()
    return new_product, MatchResult(
        matched_product_id=new_product.id,
        confidence=1.0,
        method="new_canonical_product",
        is_match=True,
    )
