# Setup Guide

## Requirements

- macOS, Linux, or Windows with Python 3.11+
- Node.js 20+
- npm
- No external database server is required

The repository includes SQLite storage at `backend/smart_shopping.db`.

## 1. Create the environment file

From the repository root:

```bash
cp .env.example .env
```

The minimum local setup only needs the existing defaults.

To enable live searches, set:

```dotenv
QUICKCOMMERCE_API_KEY=your_api_key
```

For production, also replace `SECRET_KEY` with a long random value and restrict `CORS_ORIGINS`.

## 2. Install backend dependencies

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
```

On Windows PowerShell, activate/use the equivalent virtualenv executable under `backend\.venv\Scripts\`.

## 3. Install frontend dependencies

```bash
cd frontend
npm install
cd ..
```

## 4. Start the backend

From the repository root:

```bash
backend/.venv/bin/python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify:

```bash
curl http://127.0.0.1:8000/api/health
```

Expected response:

```json
{"status":"ok"}
```

Interactive API documentation:

- http://127.0.0.1:8000/docs
- http://127.0.0.1:8000/redoc

## 5. Start the frontend

In a second terminal:

```bash
cd frontend
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173.

## Environment settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `SECRET_KEY` | Development value | JWT signing key |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | Login session length |
| `DATABASE_URL` | `sqlite:///./backend/smart_shopping.db` | SQLite database |
| `CORS_ORIGINS` | Localhost ports 5173/5174 | Browser origins allowed to call the API |
| `QUICKCOMMERCE_API_KEY` | Empty | Enables live retailer search |
| `QUICKCOMMERCE_BASE_URL` | QuickCommerceAPI URL | Provider endpoint |
| `CUSTOM_FEED_TIMEOUT_SECONDS` | `25` | Connector timeout |
| `MATCH_ACCEPT_THRESHOLD` | `0.78` | Minimum product-match confidence |
| `MATCH_AMBIGUOUS_THRESHOLD` | `0.60` | Uncertain-match threshold |

## Across India behavior

The search UI does not display or send a city or pincode. Provider calls that require coordinates use neutral India coordinates internally. Pincode data is not a required frontend parameter.

## CSV observation import

Required columns:

```text
retailer,product_title,price,product_url
```

Useful optional columns:

```text
brand,model,variant,category,mrp,delivery_charge,availability,location,
external_product_id,collected_at,collection_event_id,image_url
```

Run:

```bash
backend/.venv/bin/python scripts/import_observations.py path/to/observations.csv
```

## Test and build commands

Frontend:

```bash
cd frontend
npm test
npm run build
```

Backend:

```bash
backend/.venv/bin/python -m pytest -v backend/tests
```
