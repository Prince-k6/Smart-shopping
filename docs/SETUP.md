# Setup Guide

## Prerequisites

- Python 3.11+ (verified with Python 3.13.2)
- Node.js 20+ and npm (verified with Node v24.14.0, npm 11.9.0)
- No credit card, cloud account, Docker, or external database server required.

## Environment Variables (`.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SECRET_KEY` | Recommended | dev secret | JWT signing secret for auth tokens |
| `DATABASE_URL` | No | `sqlite:///./backend/smart_shopping.db` | SQLite database path |
| `CORS_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins |
| `MATCH_ACCEPT_THRESHOLD` | No | `0.78` | Minimum hybrid score to merge into canonical product |
| `MATCH_AMBIGUOUS_THRESHOLD` | No | `0.60` | Ambiguous band below which listings remain unmatched |
| `QUICKCOMMERCE_API_KEY` | Recommended | `""` | API key from quickcommerceapi.com (`sk_live_...`; 100 free credits, no card required) |
| `DEFAULT_LAT` | No | `12.9116` | Default delivery latitude for quick-commerce pricing |
| `DEFAULT_LON` | No | `77.6389` | Default delivery longitude for quick-commerce pricing |
| `DEFAULT_PINCODE` | No | `560102` | Default 6-digit pincode header (`x-geolocation-pincode`) |
| `AMAZON_CLIENT_ID` | Optional | `""` | Direct Amazon Creators API OAuth 2.0 Client ID |
| `AMAZON_CLIENT_SECRET` | Optional | `""` | Amazon Creators API OAuth 2.0 Client Secret |
| `AMAZON_PARTNER_TAG` | Optional | `""` | Amazon India Associates Partner Tag |
| `AMAZON_MARKETPLACE` | No | `IN` | Amazon marketplace code |
| `FLIPKART_AFFILIATE_ID` | Optional | `""` | Flipkart Affiliate Tracking ID (`Fk-Affiliate-Id`) |
| `FLIPKART_AFFILIATE_TOKEN` | Optional | `""` | Flipkart Affiliate API Token (`Fk-Affiliate-Token`) |

## Importing User-Observed CSV History via CLI

You can import your own UTF-8 CSV of observed prices directly into SQLite:

```bash
backend/.venv/bin/python scripts/import_observations.py path/to/your_observations.csv
```

Required CSV columns: `retailer,product_title,price,product_url`.
Optional columns: `brand,model,variant,category,mrp,delivery_charge,availability,location,external_product_id,collected_at,collection_event_id`.
