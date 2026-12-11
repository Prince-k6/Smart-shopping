# PriceLens India

PriceLens is a full-stack price comparison and shopping intelligence application for Indian consumers. It combines a verified product catalog, retailer comparisons, historical price charts, deal analysis, watchlists, and conservative Buy/Wait guidance.

The application is designed to avoid fabricated prices or fake history. Results come from stored observations and configured retailer integrations.

## What users can do

- Start with a visual product introduction page.
- Search products by name or paste a retailer product link.
- Compare offers across Amazon, Flipkart, Blinkit, Zepto, and Swiggy Instamart.
- Filter category choices without entering a city or pincode.
- View lowest prices, available offers, price history, analytics, forecasts, and alternatives.
- Track products, set target prices, and receive in-app alerts.
- Record a personal price observation or import a CSV/JSON price dataset.
- Explore the methodology through a visual, user-friendly guide.

## Current application routes

| Route | Purpose |
| --- | --- |
| `/` | Product introduction and feature gallery |
| `/home` | Shopping tools, category discovery, and hot deals |
| `/search` | Product search and live/catalog comparison |
| `/deals` | Hot-deal discovery |
| `/products/:id` | Product detail, offers, history, forecast, and recommendation |
| `/watchlist` or `/dashboard` | Saved products and target prices |
| `/spend-lens` | Spending and savings analysis |
| `/integrations` | Retailer and credit status |
| `/methodology` | Visual explanation of matching, history, forecasting, and guidance |
| `/auth` | Sign in or register |

## Technology

- Frontend: React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide icons
- Backend: Python, FastAPI, SQLAlchemy, SQLite, Pydantic
- Authentication: JWT and bcrypt
- Live data: QuickCommerceAPI
- Matching and forecasting: RapidFuzz, scikit-learn, NumPy, pandas, joblib

## Prerequisites

- Python 3.11 or newer
- Node.js 20 or newer
- npm
- Optional: `QUICKCOMMERCE_API_KEY` for live retailer requests

## Setup

Create the environment file:

```bash
cp .env.example .env
```

Create and populate the backend environment:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
```

Install frontend dependencies:

```bash
cd frontend
npm install
cd ..
```

## Run the application

Start the backend from the repository root:

```bash
backend/.venv/bin/python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Start the frontend in a second terminal:

```bash
cd frontend
npm run dev -- --host 127.0.0.1
```

Open:

- Frontend: http://127.0.0.1:5173
- Backend health: http://127.0.0.1:8000/api/health
- API documentation: http://127.0.0.1:8000/docs

## Live retailer configuration

Add this to `.env` to enable QuickCommerceAPI:

```dotenv
QUICKCOMMERCE_API_KEY=your_api_key
```

The UI is not tied to a city or pincode selector. Live connector calls use neutral India coordinates internally where the provider requires coordinates. The API cache is reusable for 12 hours by default.

Without a live key, catalog and user-observation features can still work. Retailer integrations report their real availability instead of fabricated listings.

## Testing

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

## Documentation

- [Setup guide](docs/SETUP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API reference](docs/API_DOCUMENTATION.md)
- [Data sources and compliance](docs/DATA_SOURCES.md)
- [ML and recommendation methodology](docs/ML_METHODOLOGY.md)
- [Team implementation tasks](docs/TEAM_TASKS.md)
