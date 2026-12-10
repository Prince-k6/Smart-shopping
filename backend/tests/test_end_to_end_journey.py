"""End-to-end API & user journey tests using isolated test fixtures."""

from backend.tests.fixtures.isolated_test_observations import build_test_s24_history_series


def test_complete_end_to_end_user_journey(client):
    # 1. Health & startup
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    # 2. Register user
    reg = client.post(
        "/api/auth/register",
        json={"name": "Aarav Sharma", "email": "aarav@example.com", "password": "strongpassword1"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 3. Login user
    login = client.post(
        "/api/auth/login",
        json={"email": "aarav@example.com", "password": "strongpassword1"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["email"] == "aarav@example.com"

    # 4. Empty search does not return fabricated listings
    empty_search = client.get("/api/search", params={"q": "Galaxy S24"})
    assert empty_search.status_code == 200
    assert empty_search.json()["results"] == []

    # 5. Ingest isolated test-fixture historical observations (Amazon) + second retailer (Flipkart)
    s24_history = build_test_s24_history_series(days=24)
    bulk_resp = client.post("/api/observations/import", json={"observations": s24_history}, headers=headers)
    assert bulk_resp.status_code == 201
    assert bulk_resp.json()["imported_count"] == 24

    # Submit a matching Flipkart listing for the exact same product variant (higher price)
    fk_resp = client.post(
        "/api/observations",
        json={
            "retailer": "flipkart",
            "product_title": "Samsung S24 5G 256 GB Onyx Black",
            "brand": "Samsung",
            "category": "Smartphones",
            "price": 73999.0,
            "mrp": 79999.0,
            "availability": "in_stock",
            "product_url": "https://www.flipkart.com/samsung-s24/p/TESTFIXTURE_FK",
            "external_product_id": "TESTFIXTURE-FK-S24-256",
            "collection_event_id": "test_fixture_fk_initial",
        },
        headers=headers,
    )
    assert fk_resp.status_code == 201

    # Submit an incompatible 128GB variant -> must NOT merge with 256GB canonical product!
    s24_128 = client.post(
        "/api/observations",
        json={
            "retailer": "croma",
            "product_title": "Samsung Galaxy S24 5G 128GB Onyx Black",
            "brand": "Samsung",
            "category": "Smartphones",
            "price": 67999.0,
            "availability": "in_stock",
            "product_url": "https://www.croma.com/samsung-s24-128/p/TESTFIXTURE_CROMA",
            "external_product_id": "TESTFIXTURE-CROMA-S24-128",
            "collection_event_id": "test_fixture_croma_128",
        },
        headers=headers,
    )
    assert s24_128.status_code == 201

    # 6. Search and verify matching separated 256GB vs 128GB
    search_res = client.get("/api/search", params={"q": "Galaxy S24 256GB"})
    assert search_res.status_code == 200
    products = search_res.json()["results"]
    assert len(products) == 1
    product_id = products[0]["id"]
    assert products[0]["offer_count"] == 2  # Amazon + Flipkart matched together!
    assert products[0]["lowest_current_price"] == 71499.0
    assert products[0]["cheapest_retailer"] == "amazon"
    assert s24_128.json()["product_id"] != product_id

    # 7. Product details & offer comparison
    detail = client.get(f"/api/products/{product_id}")
    assert detail.status_code == 200
    assert len(detail.json()["offers"]) == 2

    offers_comp = client.get(f"/api/products/{product_id}/offers")
    assert offers_comp.status_code == 200
    assert offers_comp.json()["cheapest_offer"]["retailer"] == "amazon"
    assert offers_comp.json()["price_spread"] == 2500.0

    # 8. Historical price retrieval & analytics
    history = client.get(f"/api/products/{product_id}/history")
    assert history.status_code == 200
    assert history.json()["total_points"] == 25

    analytics = client.get(f"/api/products/{product_id}/analytics")
    assert analytics.status_code == 200
    assert analytics.json()["lowest_price"] == 71499.0
    assert analytics.json()["data_sufficiency"] == "SUFFICIENT"

    # 9. ML prediction & Recommendation
    pred = client.get(f"/api/products/{product_id}/prediction")
    assert pred.status_code == 200
    assert pred.json()["status"] == "AVAILABLE"
    assert pred.json()["predicted_price"] is not None

    rec = client.get(f"/api/products/{product_id}/recommendation")
    assert rec.status_code == 200
    assert rec.json()["decision"] in {"BUY NOW", "WAIT", "INSUFFICIENT DATA"}
    assert len(rec.json()["explanation"]) > 20

    # 10. Add to watchlist with target price below current (70000)
    wl_add = client.post(
        "/api/watchlist",
        json={"product_id": product_id, "target_price": 70000.0},
        headers=headers,
    )
    assert wl_add.status_code == 201
    wl_id = wl_add.json()["id"]
    assert wl_add.json()["target_met"] is False

    # Update target price
    wl_patch = client.patch(
        f"/api/watchlist/{wl_id}",
        json={"target_price": 70500.0},
        headers=headers,
    )
    assert wl_patch.status_code == 200
    assert wl_patch.json()["target_price"] == 70500.0

    # 11. Trigger alert via a verified price drop observation <= 70500
    drop_obs = client.post(
        "/api/observations",
        json={
            "retailer": "amazon",
            "product_title": "Samsung Galaxy S24 5G 256GB Onyx Black",
            "brand": "Samsung",
            "category": "Smartphones",
            "price": 69999.0,
            "mrp": 79999.0,
            "availability": "in_stock",
            "product_url": "https://www.amazon.in/dp/TESTFIXTURE_S24_256",
            "external_product_id": "TESTFIXTURE-AMZ-S24-256",
            "collection_event_id": "test_fixture_drop_trigger",
        },
        headers=headers,
    )
    assert drop_obs.status_code == 201
    assert drop_obs.json()["alerts_triggered"] == 1

    # 12. View & mark alert read
    alerts = client.get("/api/alerts", headers=headers)
    assert alerts.status_code == 200
    assert len(alerts.json()) == 1
    alert_id = alerts.json()[0]["id"]
    assert alerts.json()[0]["is_read"] is False
    assert alerts.json()[0]["triggered_price"] == 69999.0

    mark_read = client.patch(f"/api/alerts/{alert_id}/read", headers=headers)
    assert mark_read.status_code == 200
    assert mark_read.json()["is_read"] is True

    # 13. Deduplication check: submitting same collection_event_id does not duplicate observation
    dup_obs = client.post(
        "/api/observations",
        json={
            "retailer": "amazon",
            "product_title": "Samsung Galaxy S24 5G 256GB Onyx Black",
            "price": 69999.0,
            "availability": "in_stock",
            "product_url": "https://www.amazon.in/dp/TESTFIXTURE_S24_256",
            "external_product_id": "TESTFIXTURE-AMZ-S24-256",
            "collection_event_id": "test_fixture_drop_trigger",
        },
        headers=headers,
    )
    assert dup_obs.status_code == 201
    assert dup_obs.json()["deduplicated"] is True

    # Delete watchlist item
    del_wl = client.delete(f"/api/watchlist/{wl_id}", headers=headers)
    assert del_wl.status_code == 204
