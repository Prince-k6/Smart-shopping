"""Blinkit connector powered by QuickCommerceAPI."""

from backend.app.integrations.quickcommerce_base import QuickCommercePlatformConnector


class BlinkitConnector(QuickCommercePlatformConnector):
    retailer_key = "blinkit"
    display_name = "Blinkit"
    platform_type = "quick-commerce"
    supports_keyword_search = True
