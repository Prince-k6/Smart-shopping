# API Documentation

Interactive OpenAPI/Swagger documentation is served automatically at `http://127.0.0.1:8000/docs`.

## Endpoints Summary

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Backend health check |
| `GET` | `/api/integrations` | Public | Live status and credential/compliance notes for all 6 platforms |
| `GET` | `/api/categories` | Public | Dynamically grouped categories from stored canonical products |
| `GET` | `/api/search?q=&retailer=&category=` | Public | Queries active connectors concurrently and searches stored canonical products |
| `GET` | `/api/products/{product_id}` | Public | Canonical product metadata and latest verified offers |
| `GET` | `/api/products/{product_id}/offers` | Public | Cross-retailer offer comparison, price spread, and coverage gaps |
| `GET` | `/api/products/{product_id}/history?days=` | Public | Chronological timestamped price observations |
| `GET` | `/api/products/{product_id}/analytics` | Public | Min, max, all-time/7d/30d/90d averages, volatility, recent change |
| `GET` | `/api/products/{product_id}/prediction?horizon_days=7&retrain=false` | Public | ML forecast and chronological test MAE/RMSE comparison |
| `GET` | `/api/products/{product_id}/recommendation` | Public | Explainable `BUY NOW` / `WAIT` / `INSUFFICIENT DATA` decision |
| `POST` | `/api/observations` | Bearer JWT | Record an explicitly user-submitted retailer price observation |
| `POST` | `/api/observations/import` | Bearer JWT | Bulk import JSON observations |
| `POST` | `/api/observations/import-csv` | Bearer JWT | Upload UTF-8 CSV file of observed prices |
| `POST` | `/api/auth/register` | Public | Register a new user account and receive JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and receive JWT |
| `GET` | `/api/user/profile` | Bearer JWT | Current authenticated user profile |
| `GET` | `/api/watchlist` | Bearer JWT | List user's tracked products and target status |
| `POST` | `/api/watchlist` | Bearer JWT | Add or update a product in watchlist |
| `PATCH` | `/api/watchlist/{id}` | Bearer JWT | Update target price for a watchlist entry |
| `DELETE` | `/api/watchlist/{id}` | Bearer JWT | Remove a watchlist entry |
| `GET` | `/api/alerts?unread_only=false` | Bearer JWT | List user's price-drop alerts |
| `PATCH` | `/api/alerts/{id}/read?is_read=true` | Bearer JWT | Mark an alert as read or unread |
