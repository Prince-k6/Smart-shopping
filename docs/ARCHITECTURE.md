# PriceLens Architecture

## Overview

PriceLens is a modular full-stack application:

```text
React user interface
        │
        ▼
FastAPI REST API
        │
        ├── Retailer connectors
        ├── Product matching
        ├── Price history and analytics
        ├── Forecasting and recommendations
        └── Authentication and watchlists
        │
        ▼
SQLite database
```

The frontend and backend are separate processes. The backend owns data integrity, matching, API calls, authentication, and recommendation logic.

## Frontend

The React application is in `frontend/src/`:

- `App.tsx`: route and application layout
- `intro/`: visual entry experience
- `pages/`: shopping, search, deals, product, dashboard, spend, integrations, auth, and methodology screens
- `components/`: navbar and reusable status formatting
- `charts/`: Recharts price-history visualization
- `context/`: authentication state
- `services/api.ts`: typed API client
- `hooks/`: debouncing and shared behavior

The search screen:

- Searches stored products locally by default.
- Uses live retailer requests only when explicitly requested or after a catalog miss in auto-search mode.
- Uses category, platform, and search state together.
- Has no city/pincode selector.

## Backend

Main backend areas:

```text
backend/app/
  api/routes.py          HTTP routes
  core/                 Settings and security
  database/             SQLAlchemy setup
  integrations/         Retailer/QuickCommerce connectors
  models/entities.py    Database models
  schemas/api.py        Request and response schemas
  services/             Domain and ML services
```

Important services include search, matching, retailer access, price persistence, aggregation, history, forecasting, recommendations, watchlists, alerts, and spend analysis.

## Retailer integration flow

```text
Search request
  → select requested retailer/platforms
  → check SQLite live-search cache
  → call active connectors when needed
  → normalize returned listings
  → match or create canonical products
  → persist unique observations
  → aggregate current and historical prices
  → return catalog summaries
```

Live QuickCommerceAPI calls use neutral India coordinates internally because some provider endpoints require latitude/longitude fields. The frontend and public search API do not expose city or pincode selection.

## Matching flow

1. Clean product title and unit formatting.
2. Extract brand, model, storage, RAM, pack size, color, and variant.
3. Compare similar title and attribute combinations.
4. Reject conflicting variants rather than merging them incorrectly.
5. Persist listings against one canonical product only when the match is safe.

## Historical data flow

Each observation can include:

- Retailer
- Product and listing identity
- Price and MRP
- Availability
- Delivery charge
- Source and timestamp
- Optional location metadata

Identical collection events are deduplicated. Existing observations are retained as an append-only history rather than overwritten.

## Forecast and recommendation flow

```text
Verified observations
  → chronological preprocessing
  → recent/lagged features
  → chronological evaluation
  → model or baseline selection
  → short-term forecast
  → Buy / Wait / insufficient-data decision
```

Recommendations are suppressed when there is not enough reliable history.

## Database

SQLite is the default and requires no separate server. Core entities include users, products, retailer listings, observations, search cache, watchlists, alerts, and platform status.
