# System Architecture

PriceLens India uses a modular monolithic architecture backed by SQLite and local ML model artifacts.

## Directory Layout

- `backend/app/api/`: FastAPI route definitions (`routes.py`) and JWT auth dependencies (`deps.py`).
- `backend/app/core/`: Environment configuration (`config.py`) and password/JWT security (`security.py`).
- `backend/app/database/`: SQLAlchemy engine, PRAGMA foreign keys setup, and `init_db()`.
- `backend/app/models/`: SQLAlchemy ORM tables (`users`, `products`, `retailer_listings`, `price_observations`, `watchlists`, `alerts`, `recommendations`, `platform_status`).
- `backend/app/integrations/`: Independent retailer connectors (`amazon`, `flipkart`, `croma`, `blinkit`, `zepto`, `instamart`) sharing `BaseRetailerConnector` and registered in `registry.py`.
- `backend/app/services/`: 10+ decoupled services (`auth_service`, `retailer_service`, `matching_service`, `price_persistence_service`, `price_aggregation_service`, `historical_service`, `ml_forecasting_service`, `recommendation_service`, `watchlist_service`, `notification_service`, `search_service`).
- `ml/`: Standalone product matching (`normalizer.py`, `attribute_extractor.py`, `matcher.py`), preprocessing (`pipeline.py`), forecasting (`forecaster.py`), evaluation (`metrics.py`), and recommendation (`engine.py`).
- `frontend/`: React + TypeScript + Vite SPA with Tailwind CSS and Recharts.

## End-to-End Data Flow

```text
User Search / Observation Input
  → FastAPI Routes
  → Search Service / Ingestion Endpoint
  → Concurrent Retailer Connectors (Active only; isolated error handling)
  → Normalization & 4-Stage Product Matching (RapidFuzz + TF-IDF + Variant Validation)
  → Append-Only SQLite Persistence (deduplicated PriceObservation + Alert Evaluation)
  → Price Aggregation & Historical Analytics
  → Chronological ML Forecasting (MovingAvg vs LinearRegression vs RandomForest)
  → Explainable Recommendation Engine (BUY NOW / WAIT / INSUFFICIENT DATA)
  → React Frontend + Recharts Dashboard
```
