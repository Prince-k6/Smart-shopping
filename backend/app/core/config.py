"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DB_PATH = PROJECT_ROOT / "backend" / "smart_shopping.db"
MODEL_ARTIFACTS_DIR = PROJECT_ROOT / "ml" / "models"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "PriceLens India"
    app_env: str = "development"
    secret_key: str = "dev-local-secret-change-me-before-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    database_url: str = f"sqlite:///{DEFAULT_DB_PATH}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Matching thresholds
    match_accept_threshold: float = 0.78
    match_ambiguous_threshold: float = 0.60

    # QuickCommerceAPI (https://quickcommerceapi.com/)
    quickcommerce_api_key: str = ""
    quickcommerce_base_url: str = "https://api.quickcommerceapi.com"
    qc_cache_ttl_hours: int = 12
    default_lat: float = 12.9116
    default_lon: float = 77.6389
    default_pincode: str = "560102"
    default_location_name: str = "Bengaluru HSR (560102)"

    # Amazon India Creators API (OAuth 2.0)
    amazon_client_id: str = ""
    amazon_client_secret: str = ""
    amazon_partner_tag: str = ""
    amazon_marketplace: str = "IN"

    # Flipkart Affiliate API
    flipkart_affiliate_id: str = ""
    flipkart_affiliate_token: str = ""

    # Connector networking
    custom_feed_timeout_seconds: float = 25.0

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
