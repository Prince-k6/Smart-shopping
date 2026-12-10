# Data Sources & Platform Compliance Report

PriceLens India supports **QuickCommerceAPI** (`https://api.quickcommerceapi.com`) as a unified gateway for live product search, pricing, availability, and URL resolution across all six target Indian platforms, while also retaining optional direct official connector support for Amazon Creators API and Flipkart Affiliate API.

## Platform Matrix

| Platform | Connector Key | QuickCommerceAPI Platform | Keyword Search | Item / URL Lookup | Status When `QUICKCOMMERCE_API_KEY` Unset |
| --- | --- | --- | --- | --- | --- |
| **Amazon India** | `amazon` | `Amazon` | Yes (`/v1/search`, `/v1/groupsearch`) | Yes (`/v1/item`) | `PENDING_APPROVAL` (or active via Amazon Creators API OAuth 2.0) |
| **Flipkart** | `flipkart` | `Flipkart` | Yes (`/v1/search`, `/v1/groupsearch`) | Yes (`/v1/item`) | `PENDING_APPROVAL` (or active via Flipkart Affiliate API) |
| **Blinkit** | `blinkit` | `BlinkIt` | Yes (`/v1/search`, `/v1/groupsearch`) | Yes (`/v1/item`) | `PENDING_APPROVAL` |
| **Zepto** | `zepto` | `Zepto` | Yes (`/v1/search`, `/v1/groupsearch`) | Yes (`/v1/item`) | `PENDING_APPROVAL` |
| **Swiggy Instamart** | `instamart` | `Swiggy` | Yes (`/v1/search`, `/v1/groupsearch`) | Yes (`/v1/item`) | `PENDING_APPROVAL` |
| **Croma** | `croma` | `Croma` | No (Item-only on QuickCommerceAPI) | Yes (`/v1/item`, `/v1/item/resolve`) | `PENDING_APPROVAL` |

## Credits & Zero-Cost Usage Notes

- Signing up at [quickcommerceapi.com](https://quickcommerceapi.com/auth/signup) provides **100 free credits** with no credit card required.
- `GET /v1/credits` and `GET /v1/item/resolve` are free (`0` credits).
- `GET /v1/search` and `GET /v1/item` cost `1` credit; `GET /v1/groupsearch` costs `1` credit per queried platform.
- On the frontend, incremental typing searches already-stored SQLite records at `0` credit cost; live API calls fire only when you click **Live Search**, press Enter, or use **Track Product by Store URL**.

## User-Provided Observations (`user_submitted`, `user_csv_import`, `user_json_import`)

Authenticated users can also submit observed prices manually or upload historical CSV/JSON files via the Dashboard or `scripts/import_observations.py`.
