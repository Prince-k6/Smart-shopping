"""
ISOLATED TEST FIXTURES ONLY.
These records are strictly for automated pytest verification and must NEVER be seeded
into the production database or presented as live retailer data.
"""

from datetime import datetime, timedelta, timezone


def build_test_s24_history_series(days: int = 24) -> list[dict]:
    """Deterministic test-only price series for evaluating historical analytics and ML training."""
    base_time = datetime.now(timezone.utc) - timedelta(days=days)
    # Deterministic series with downward recent trend ending near historical low
    test_prices = [
        79999.0, 79999.0, 79499.0, 78999.0, 78999.0, 78499.0,
        77999.0, 77999.0, 77499.0, 76999.0, 76999.0, 76499.0,
        75999.0, 75999.0, 75499.0, 74999.0, 74999.0, 74499.0,
        73999.0, 73499.0, 72999.0, 72499.0, 71999.0, 71499.0,
    ]
    rows: list[dict] = []
    for idx in range(days):
        price = test_prices[idx % len(test_prices)]
        rows.append(
            {
                "retailer": "amazon",
                "product_title": "Samsung Galaxy S24 5G 256GB Onyx Black",
                "brand": "Samsung",
                "category": "Smartphones",
                "price": price,
                "mrp": 79999.0,
                "availability": "in_stock",
                "product_url": "https://www.amazon.in/dp/TESTFIXTURE_S24_256",
                "external_product_id": "TESTFIXTURE-AMZ-S24-256",
                "collected_at": (base_time + timedelta(days=idx)).isoformat(),
                "collection_event_id": f"test_fixture_s24_day_{idx}",
            }
        )
    return rows


def build_test_high_price_series(days: int = 16) -> list[dict]:
    """Deterministic test-only series where current price spikes well above 30-day average."""
    base_time = datetime.now(timezone.utc) - timedelta(days=days)
    prices = [
        20000.0, 20100.0, 19900.0, 20050.0, 19800.0, 20000.0, 20200.0, 19950.0,
        20100.0, 20000.0, 19850.0, 20050.0, 20100.0, 19900.0, 20000.0, 24999.0,
    ]
    return [
        {
            "retailer": "flipkart",
            "product_title": "Sony WH-1000XM5 Wireless Headphones Black",
            "brand": "Sony",
            "category": "Audio",
            "price": prices[idx],
            "mrp": 29990.0,
            "availability": "in_stock",
            "product_url": "https://www.flipkart.com/sony-wh1000xm5/p/TESTFIXTURE_XM5",
            "external_product_id": "TESTFIXTURE-FK-XM5",
            "collected_at": (base_time + timedelta(days=idx)).isoformat(),
            "collection_event_id": f"test_fixture_xm5_day_{idx}",
        }
        for idx in range(days)
    ]
