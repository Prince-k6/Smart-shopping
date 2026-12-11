# API Reference

The interactive API is available at `http://127.0.0.1:8000/docs`.

All application routes use the `/api` prefix.

## Health and integrations

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Confirm the backend is running |
| `GET` | `/api/integrations` | List retailer status and connectivity |
| `GET` | `/api/integrations/credits` | Return provider credit and cache information |
| `POST` | `/api/integrations/lookup-url` | Resolve and fetch a supported retailer product URL |

## Search and catalog

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/categories` | Group stored products by category |
| `GET` | `/api/search` | Search the catalog and optionally selected live platforms |
| `GET` | `/api/deals` | Return filtered hot-deal results |
| `GET` | `/api/products/{product_id}` | Return a canonical product and its offers |
| `GET` | `/api/products/{product_id}/offers` | Compare offers across retailers |
| `GET` | `/api/products/{product_id}/history` | Return timestamped price observations |
| `GET` | `/api/products/{product_id}/analytics` | Return price and volatility analytics |
| `GET` | `/api/products/{product_id}/prediction` | Run or retrieve a price forecast |
| `GET` | `/api/products/{product_id}/recommendation` | Return Buy Now, Wait, or insufficient-data guidance |
| `GET` | `/api/products/{product_id}/deal-score` | Return the product deal score |
| `GET` | `/api/products/{product_id}/alternatives` | Return similar catalog products |

### Search parameters

`GET /api/search`

| Parameter | Type | Description |
| --- | --- | --- |
| `q` | string | Product name or search keywords |
| `retailer` | string | Optional exact retailer filter |
| `category` | string | Optional partial, case-insensitive category filter |
| `platforms` | string | Comma-separated live platforms |
| `live` | boolean | Whether to use live connectors |
| `force_refresh` | boolean | Whether to bypass the live-search cache |

Example:

```text
GET /api/search?q=iPhone%2015&category=Smartphones&live=false
```

City and pincode are not search parameters. Provider integrations that require coordinates receive neutral India coordinates internally.

## Authentication

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create a user and return a JWT |
| `POST` | `/api/auth/login` | Authenticate and return a JWT |
| `GET` | `/api/user/profile` | Return the current authenticated user |

Send authenticated requests with:

```text
Authorization: Bearer <access_token>
```

## Observations

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/observations` | Record one verified observed price |
| `POST` | `/api/observations/import` | Import multiple JSON observations |
| `POST` | `/api/observations/import-csv` | Upload a UTF-8 CSV observation file |

CSV import requires:

```text
retailer,product_title,price,product_url
```

## Watchlists and alerts

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/watchlist` | List watchlist entries |
| `POST` | `/api/watchlist` | Add or update a watchlist entry |
| `PATCH` | `/api/watchlist/{watchlist_id}` | Update target price or status |
| `DELETE` | `/api/watchlist/{watchlist_id}` | Remove an entry |
| `GET` | `/api/alerts` | List alerts |
| `PATCH` | `/api/alerts/{alert_id}/read` | Mark an alert read or unread |

## Spend Lens

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/spend-lens` | Return a user's spending and savings summary |
| `POST` | `/api/spend-lens` | Add a spending record |
| `DELETE` | `/api/spend-lens/{record_id}` | Delete a spending record |
