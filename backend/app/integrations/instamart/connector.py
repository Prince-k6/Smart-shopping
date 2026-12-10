"""Swiggy Instamart connector powered by QuickCommerceAPI."""

from backend.app.integrations.quickcommerce_base import QuickCommercePlatformConnector


class InstamartConnector(QuickCommercePlatformConnector):
    retailer_key = "instamart"
    display_name = "Swiggy Instamart"
    platform_type = "quick-commerce"
    supports_keyword_search = True
