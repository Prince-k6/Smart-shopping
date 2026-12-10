"""Croma connector powered by QuickCommerceAPI item/URL lookup."""

from backend.app.integrations.quickcommerce_base import QuickCommercePlatformConnector


class CromaConnector(QuickCommercePlatformConnector):
    retailer_key = "croma"
    display_name = "Croma"
    platform_type = "e-commerce"
    supports_keyword_search = False
