"""Tests for retailer connectors, QuickCommerceAPI integration, and status reporting."""

import asyncio
import httpx
import pytest

from backend.app.core.config import get_settings
from backend.app.integrations.base import ConnectorUnavailableError, IntegrationState
from backend.app.integrations.flipkart.connector import FlipkartConnector
from backend.app.integrations.quickcommerce_client import QuickCommerceClient, normalize_qc_product
from backend.app.integrations.registry import registry


def test_all_six_integrations_report_pending_without_keys(client, monkeypatch):
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "")
    monkeypatch.setenv("AMAZON_CLIENT_ID", "")
    monkeypatch.setenv("FLIPKART_AFFILIATE_ID", "")
    get_settings.cache_clear()

    resp = client.get("/api/integrations")
    assert resp.status_code == 200
    items = resp.json()
    retailers = {item["retailer"]: item for item in items}

    assert set(retailers.keys()) == {"amazon", "flipkart", "croma", "blinkit", "zepto", "instamart"}
    for key in ("amazon", "flipkart", "croma", "blinkit", "zepto", "instamart"):
        assert retailers[key]["status"] == "PENDING_APPROVAL"

    get_settings.cache_clear()


def test_all_six_integrations_active_with_quickcommerce_key(client, monkeypatch):
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "sk_live_test_key")
    get_settings.cache_clear()

    resp = client.get("/api/integrations")
    assert resp.status_code == 200
    retailers = {item["retailer"]: item for item in resp.json()}
    for key in ("amazon", "flipkart", "croma", "blinkit", "zepto", "instamart"):
        assert retailers[key]["status"] == "ACTIVE"

    get_settings.cache_clear()


def test_unconfigured_connector_raises_explicit_error(monkeypatch):
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "")
    get_settings.cache_clear()

    blinkit = registry.get("blinkit")
    with pytest.raises(ConnectorUnavailableError) as exc_info:
        asyncio.run(blinkit.search_products("milk"))
    assert exc_info.value.status == IntegrationState.PENDING_APPROVAL

    get_settings.cache_clear()


def test_quickcommerce_groupsearch_and_item_normalization(monkeypatch):
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "sk_live_test_key")
    get_settings.cache_clear()

    sample_group_payload = {
        "status": "success",
        "credit_cost": 3,
        "results": {
            "BlinkIt": [
                {
                    "id": "36961",
                    "name": "Amul Salted Butter",
                    "brand": "Amul",
                    "quantity": "100 g",
                    "available": True,
                    "mrp": 62,
                    "offer_price": 60,
                    "deeplink": "https://blinkit.com/prn/x/prid/36961",
                    "images": ["https://cdn.example.com/butter.jpg"],
                }
            ],
            "Zepto": [
                {
                    "id": "zp-991",
                    "name": "Amul Pasteurised Butter",
                    "brand": "Amul",
                    "quantity": "100 g",
                    "available": True,
                    "mrp": 62,
                    "offer_price": 59,
                    "deeplink": "https://www.zeptonow.com/pn/amul-butter/pvid/zp-991",
                    "images": [],
                }
            ],
            "Swiggy": [],
        },
    }

    class MockResponse:
        def __init__(self, json_data, status_code=200):
            self._json = json_data
            self.status_code = status_code

        def raise_for_status(self):
            if self.status_code >= 400:
                raise httpx.HTTPStatusError("err", request=None, response=None)

        def json(self):
            return self._json

    async def mock_get(*_args, **_kwargs):
        return MockResponse(sample_group_payload)

    monkeypatch.setattr(httpx.AsyncClient, "get", mock_get)
    listings, errors = asyncio.run(
        QuickCommerceClient.group_search(["blinkit", "zepto", "instamart"], "amul butter")
    )
    assert errors == []
    assert len(listings) == 2
    assert listings[0].retailer == "blinkit"
    assert listings[0].product_name == "Amul Salted Butter 100 g"
    assert listings[0].price == 60.0
    assert listings[0].source == "quickcommerceapi:BlinkIt"
    assert listings[1].retailer == "zepto"
    assert listings[1].price == 59.0

    get_settings.cache_clear()


@pytest.mark.parametrize(
    "payload, expected",
    [
        ({"image_url": "https://cdn.example.com/direct.jpg"}, "https://cdn.example.com/direct.jpg"),
        ({"images": [{"url": "https://cdn.example.com/list.jpg"}]}, "https://cdn.example.com/list.jpg"),
        ({"images": {"primary": {"url": "https://cdn.example.com/primary.jpg"}}}, "https://cdn.example.com/primary.jpg"),
        ({"media": {"image": "https://cdn.example.com/media.jpg"}}, "https://cdn.example.com/media.jpg"),
    ],
)
def test_quickcommerce_normalizes_supported_image_payload_shapes(payload, expected):
    listing = normalize_qc_product(
        "croma",
        {
            "id": "TEST-IMAGE",
            "name": "Test Product",
            "offer_price": 999,
            **payload,
        },
    )
    assert listing.image_url == expected


def test_flipkart_connector_normalizes_official_payload_and_handles_http_error(monkeypatch):
    monkeypatch.setenv("FLIPKART_AFFILIATE_ID", "test-id")
    monkeypatch.setenv("FLIPKART_AFFILIATE_TOKEN", "test-token")
    get_settings.cache_clear()

    connector = FlipkartConnector()
    assert connector.get_integration_status().status == IntegrationState.ACTIVE

    sample_fk_payload = {
        "products": [
            {
                "productBaseInfoV1": {
                    "productId": "MOBTEST123",
                    "title": "Samsung Galaxy S24 5G (Onyx Black, 256 GB)",
                    "productBrand": "Samsung",
                    "categoryPath": "Mobiles",
                    "flipkartSpecialPrice": {"amount": 72999.0},
                    "maximumRetailPrice": {"amount": 79999.0},
                    "inStock": True,
                    "productUrl": "https://www.flipkart.com/samsung-galaxy-s24/p/MOBTEST123",
                    "imageUrls": {"400x400": "https://rukminim2.flixcart.com/test.jpg"},
                }
            }
        ]
    }

    class MockResponse:
        def __init__(self, json_data, status_code=200):
            self._json = json_data
            self.status_code = status_code

        def raise_for_status(self):
            if self.status_code >= 400:
                raise httpx.HTTPStatusError("err", request=None, response=None)

        def json(self):
            return self._json

    async def mock_get(*_args, **_kwargs):
        return MockResponse(sample_fk_payload)

    monkeypatch.setattr(httpx.AsyncClient, "get", mock_get)
    listings = asyncio.run(connector.search_products("Samsung Galaxy S24"))
    assert len(listings) == 1
    assert listings[0].retailer == "flipkart"
    assert listings[0].price == 72999.0
    assert listings[0].mrp == 79999.0
    assert listings[0].source == "flipkart_affiliate_api"

    get_settings.cache_clear()
