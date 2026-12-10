"""Unit tests for the 4-stage Product Matching Engine and variant mismatch rejection."""

from ml.product_matching.attribute_extractor import extract_attributes
from ml.product_matching.matcher import MatchCandidate, ProductMatcher


def test_matching_identical_samsung_s24_variants_across_retailers():
    matcher = ProductMatcher(accept_threshold=0.75, ambiguous_threshold=0.55)
    candidates = [
        MatchCandidate(
            product_id=1,
            canonical_name="Samsung Galaxy S24 256GB Black",
            brand="Samsung",
            model="Galaxy S24",
            variant="256GB Black",
        )
    ]

    res1 = matcher.find_best_match("Samsung S24 5G 256 GB Black", candidates=candidates)
    res2 = matcher.find_best_match("Samsung Galaxy S24 256 GB Onyx Black", candidates=candidates)

    assert res1.is_match is True
    assert res1.matched_product_id == 1
    assert res2.is_match is True
    assert res2.matched_product_id == 1


def test_rejects_storage_mismatch_128gb_vs_256gb():
    matcher = ProductMatcher()
    candidates = [
        MatchCandidate(
            product_id=1,
            canonical_name="Apple iPhone 15 128GB Black",
            brand="Apple",
            model="iPhone 15",
            variant="128GB Black",
        )
    ]
    res = matcher.find_best_match("Apple iPhone 15 256GB Black", candidates=candidates)
    assert res.is_match is False
    assert res.matched_product_id is None
    assert "Storage mismatch" in (res.rejection_reason or "")


def test_rejects_tier_mismatch_standard_vs_pro():
    matcher = ProductMatcher()
    candidates = [
        MatchCandidate(
            product_id=2,
            canonical_name="Apple iPhone 15 256GB Blue",
            brand="Apple",
            model="iPhone 15",
        )
    ]
    res = matcher.find_best_match("Apple iPhone 15 Pro 256GB Blue", candidates=candidates)
    assert res.is_match is False
    assert res.matched_product_id is None
    assert "Variant tier mismatch" in (res.rejection_reason or "")


def test_rejects_generation_mismatch_s23_vs_s24():
    matcher = ProductMatcher()
    candidates = [
        MatchCandidate(
            product_id=3,
            canonical_name="Samsung Galaxy S23 256GB Black",
            brand="Samsung",
            model="Galaxy S23",
        )
    ]
    res = matcher.find_best_match("Samsung Galaxy S24 256GB Black", candidates=candidates)
    assert res.is_match is False
    assert res.matched_product_id is None


def test_attribute_extraction_groceries_pack_size():
    a1 = extract_attributes("Amul Taaza Toned Milk 1 L")
    a2 = extract_attributes("Amul Taaza Milk 500 ml")
    assert a1.brand == "amul"
    assert a1.pack_size == "1000ml"
    assert a2.pack_size == "500ml"

    matcher = ProductMatcher()
    res = matcher.find_best_match(
        "Amul Taaza Milk 500 ml",
        candidates=[MatchCandidate(product_id=4, canonical_name="Amul Taaza Toned Milk 1 L", brand="Amul")],
    )
    assert res.is_match is False
