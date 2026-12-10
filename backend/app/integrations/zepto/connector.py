"""Zepto connector powered by QuickCommerceAPI."""

from backend.app.integrations.quickcommerce_base import QuickCommercePlatformConnector


class ZeptoConnector(QuickCommercePlatformConnector):
    retailer_key = "zepto"
    display_name = "Zepto"
    platform_type = "quick-commerce"
    supports_keyword_search = True
