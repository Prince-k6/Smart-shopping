"""Tests for Buyhatke-style features: Deal Score, Hot Deals, Lookalike, Spend Lens, and Credit Cache."""

import httpx

from backend.app.core.config import get_settings


def test_buyhatke_deals_lookalike_and_spend_lens(client):
    reg = client.post(
        "/api/auth/register",
        json={"name": "Meera Nair", "email": "meera@example.com", "password": "strongpassword1"},
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Add same product on two stores (Amazon + Flipkart) and a cheaper variant
    r1 = client.post(
        "/api/observations",
        json={
            "retailer": "amazon",
            "product_title": "OnePlus Nord 6 (Pitch Black, 256 GB) 8 GB RAM",
            "brand": "OnePlus",
            "category": "Smartphones",
            "price": 32999.0,
            "mrp": 35999.0,
            "availability": "in_stock",
            "product_url": "https://www.amazon.in/dp/NORD6_TEST",
            "external_product_id": "AMZ-NORD6-256",
            "collection_event_id": "ev_amz_nord6",
        },
        headers=headers,
    )
    assert r1.status_code == 201
    pid = r1.json()["product_id"]

    r2 = client.post(
        "/api/observations",
        json={
            "retailer": "flipkart",
            "product_title": "Nord 6 | 8GB+256GB | Pitch Black",
            "brand": "OnePlus",
            "category": "Smartphones",
            "price": 29999.0,
            "mrp": 35999.0,
            "availability": "in_stock",
            "product_url": "https://www.flipkart.com/nord-6/p/NORD6_TEST",
            "external_product_id": "FK-NORD6-256",
            "collection_event_id": "ev_fk_nord6",
        },
        headers=headers,
    )
    assert r2.status_code == 201
    assert r2.json()["product_id"] == pid

    # Add a cheaper lookalike variant (128GB)
    r3 = client.post(
        "/api/observations",
        json={
            "retailer": "flipkart",
            "product_title": "OnePlus Nord 6 (Pitch Black, 128 GB) 8 GB RAM",
            "brand": "OnePlus",
            "category": "Smartphones",
            "price": 26999.0,
            "mrp": 29999.0,
            "availability": "in_stock",
            "product_url": "https://www.flipkart.com/nord-6-128/p/NORD6_128",
            "external_product_id": "FK-NORD6-128",
            "collection_event_id": "ev_fk_nord6_128",
        },
        headers=headers,
    )
    assert r3.status_code == 201
    assert r3.json()["product_id"] != pid

    # Deal Score
    ds = client.get(f"/api/products/{pid}/deal-score")
    assert ds.status_code == 200
    assert ds.json()["score"] >= 70
    assert ds.json()["cross_store_savings"] == 3000.0

    # Hot Deals feed
    deals = client.get("/api/deals", params={"multi_store_only": True})
    assert deals.status_code == 200
    assert deals.json()["multi_store_count"] == 1
    assert deals.json()["deals"][0]["best_retailer"] == "flipkart"
    assert deals.json()["deals"][0]["cross_store_savings"] == 3000.0

    # Lookalike alternatives
    alts = client.get(f"/api/products/{pid}/alternatives")
    assert alts.status_code == 200
    assert len(alts.json()) == 1
    assert alts.json()[0]["price_difference"] == -3000.0

    # Spend Lens CRUD & summary
    sp_add = client.post(
        "/api/spend-lens",
        json={
            "product_id": pid,
            "retailer": "flipkart",
            "item_title": "OnePlus Nord 6 (Pitch Black, 256 GB)",
            "category": "Smartphones",
            "amount_paid": 29999.0,
            "mrp": 35999.0,
        },
        headers=headers,
    )
    assert sp_add.status_code == 201
    rec_id = sp_add.json()["id"]
    assert sp_add.json()["savings"] == 6000.0

    sp_summary = client.get("/api/spend-lens", headers=headers)
    assert sp_summary.status_code == 200
    assert sp_summary.json()["total_spent"] == 29999.0
    assert sp_summary.json()["total_saved"] == 6000.0
    assert sp_summary.json()["order_count"] == 1

    sp_del = client.delete(f"/api/spend-lens/{rec_id}", headers=headers)
    assert sp_del.status_code == 204


def test_quickcommerce_search_cache_prevents_duplicate_credit_burn(client, monkeypatch):
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "sk_test_budget_guard")
    get_settings.cache_clear()

    api_call_count = 0
    requests = []
    payload = {
        "status": "success",
        "results": {
            "BlinkIt": [
                {
                    "id": "blk-100",
                    "name": "Amul Taaza Toned Milk",
                    "brand": "Amul",
                    "quantity": "1 L",
                    "available": True,
                    "mrp": 70,
                    "offer_price": 68,
                    "deeplink": "https://blinkit.com/prn/amul/prid/blk-100",
                }
            ],
            "Zepto": [
                {
                    "id": "zp-100",
                    "name": "Amul Taaza Milk",
                    "brand": "Amul",
                    "quantity": "1 L",
                    "available": True,
                    "mrp": 70,
                    "offer_price": 66,
                    "deeplink": "https://www.zeptonow.com/pn/amul/pvid/zp-100",
                }
            ],
        },
    }

    class MockResp:
        def raise_for_status(self):
            return None

        def json(self):
            return payload

    async def mock_get(*_args, **_kwargs):
        nonlocal api_call_count
        api_call_count += 1
        requests.append(_kwargs["params"])
        return MockResp()

    monkeypatch.setattr(httpx.AsyncClient, "get", mock_get)

    # First live search hits QuickCommerceAPI once (2 platforms = 2 credits)
    r1 = client.get(
        "/api/search",
        params={"q": "amul taaza 1l", "live": "true", "platforms": "blinkit,zepto"},
    )
    assert r1.status_code == 200
    assert api_call_count == 1
    assert r1.json()["cache_hit"] is False
    assert r1.json()["credits_spent"] == 2
    assert len(r1.json()["results"]) == 1
    assert r1.json()["results"][0]["offer_count"] == 2

    # Second identical search within TTL must serve from SQLite cache at 0 credits!
    r2 = client.get(
        "/api/search",
        params={"q": "amul taaza 1l", "live": "true", "platforms": "blinkit,zepto"},
    )
    assert r2.status_code == 200
    assert api_call_count == 1
    assert r2.json()["cache_hit"] is True
    assert r2.json()["credits_spent"] == 0

    # Expanding the comparison only queries the newly added store.
    expanded = {"q": "amul taaza 1l", "live": "true", "platforms": "blinkit,zepto,amazon"}
    third = client.get("/api/search", params=expanded)
    assert third.status_code == 200
    assert third.json()["credits_spent"] == 1
    assert requests[-1]["platform"] == "Amazon"
    fourth = client.get("/api/search", params=expanded)
    assert fourth.json()["cache_hit"] is True
    assert fourth.json()["credits_spent"] == 0
    assert api_call_count == 2

    get_settings.cache_clear()


def test_single_store_search_and_model_specific_cache(client, monkeypatch):
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "test-search")
    get_settings.cache_clear()
    calls = []

    async def mock_get(_client, url, **kwargs):
        calls.append(kwargs["params"]["platform"])
        return httpx.Response(
            200, request=httpx.Request("GET", url),
            json={"data": {"products": [
                {"id": "phone16", "name": "iPhone 16 128 GB", "price": 50000},
                {"id": "phone17", "name": "iPhone 17 128 GB", "price": 60000},
            ]}},
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", mock_get)
    params = {"q": "iPhone 16", "platforms": "amazon", "live": True}
    first = client.get("/api/search", params=params).json()
    assert [item["canonical_name"] for item in first["results"]] == ["iPhone 16 128 GB"]
    assert first["credits_spent"] == 1
    repeat = client.get("/api/search", params=params).json()
    assert repeat["cache_hit"] and repeat["credits_spent"] == 0
    missing = client.get("/api/search", params={"q": "iPhone 15", "live": False}).json()
    assert missing["results"] == []
    assert calls == ["Amazon"]


def test_partial_failure_only_retries_failed_store(client, monkeypatch):
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "test-search")
    get_settings.cache_clear()
    calls = []

    async def mock_get(_client, url, **kwargs):
        params = kwargs["params"]
        calls.append(params.get("platform", "group"))
        payload = (
            {"results": {"Amazon": []}, "errors": {"Flipkart": "Unavailable"}}
            if "platforms" in params else {"products": []}
        )
        return httpx.Response(200, request=httpx.Request("GET", url), json=payload)

    monkeypatch.setattr(httpx.AsyncClient, "get", mock_get)
    params = {"q": "audio", "platforms": "amazon,flipkart", "live": True}
    first = client.get("/api/search", params=params).json()
    assert first["live_connector_errors"][0]["retailer"] == "flipkart"
    assert first["credits_spent"] == 1
    assert client.get("/api/search", params=params).json()["credits_spent"] == 1
    assert client.get("/api/search", params=params).json()["cache_hit"]
    assert calls == ["group", "Flipkart"]
