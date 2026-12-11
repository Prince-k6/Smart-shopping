# Data Sources and Platform Compliance

## Live source

PriceLens uses QuickCommerceAPI as the unified live gateway for search and product lookup. When configured, the backend can access supported Amazon, Flipkart, Blinkit, Zepto, Swiggy Instamart, and Croma flows.

The application does not scrape storefront websites or fabricate prices.

## Platform status

| Platform | Live search | URL/item lookup | Main fallback |
| --- | --- | --- | --- |
| Amazon | Supported through the unified gateway | Supported | Stored catalog and observations |
| Flipkart | Supported through the unified gateway | Supported | Stored catalog and observations |
| Blinkit | Supported through the unified gateway | Supported | Stored catalog and observations |
| Zepto | Supported through the unified gateway | Supported | Stored catalog and observations |
| Swiggy Instamart | Supported through the unified gateway | Supported | Stored catalog and observations |
| Croma | Catalog-only keyword search is not supported | Supported through item lookup | Stored catalog and observations |

Integration statuses are:

- `ACTIVE`: live connector is configured and available
- `PENDING_APPROVAL`: credentials or setup are incomplete
- `UNAVAILABLE`: the source does not expose the requested capability
- `ERROR`: the configured source returned an error

## Credit usage

Live requests may consume provider credits. Search caching reduces repeated live calls:

- Stored catalog searches use zero live credits.
- Cached live searches do not repeat provider requests until cache expiry.
- The default cache lifetime is 12 hours.
- Force refresh intentionally bypasses the cache.

Users should not assume a live search is free. The UI and API should always expose the real credit/provider status.

## Across India

The UI no longer asks for city or pincode. Provider endpoints that require latitude and longitude receive neutral India coordinates internally. Pincode headers and city dropdown parameters are not part of the normal search request.

## User observations

Authenticated users can submit a real observed price, CSV file, or JSON batch. Observation sources are tagged as:

- `user_submitted`
- `user_csv_import`
- `user_json_import`

Each observation is timestamped and deduplicated. Missing or unavailable live data is never replaced with random or hardcoded values.
