# PriceLens India — Smart Shopping & Price Intelligence Platform

PriceLens India is a zero-cost, full-stack, compliance-first Smart Shopping and Price Recommendation web application for Indian e-commerce and quick-commerce platforms (**Amazon India**, **Flipkart**, **Croma**, **Blinkit**, **Zepto**, and **Swiggy Instamart**).

It enforces strict data integrity: **no hardcoded products, no fabricated prices, no fake historical charts, and no invented ML predictions**. Every price, offer, chart point, and recommendation is derived exclusively from active official APIs or explicitly user-submitted observations persisted in SQLite.

## Key Capabilities

- **Multi-Platform Connector Architecture:** Independent connectors for all 6 target platforms with live `ACTIVE` / `PENDING_APPROVAL` / `UNAVAILABLE` / `ERROR` status reporting.
- **4-Stage Variant-Safe Product Matching:** Normalizes titles and units, extracts structured attributes (brand, model, RAM, storage, color, pack size, variant tier, GTIN), scores with RapidFuzz + TF-IDF cosine similarity + rules, and hard-rejects incompatible variants (e.g., `128GB` vs `256GB`, standard vs `Pro`).
- **Append-Only Historical Price Tracking:** Stores timestamped observations in SQLite with deduplication, analytics (lowest, highest, all-time/7d/30d/90d averages, volatility, recent change), and interactive Recharts visualizations.
- **Evaluated ML Price Forecasting:** Chronological train/test split comparing Moving Average baseline, Linear Regression, and Random Forest Regressor using MAE and RMSE, with local `joblib` model persistence and strict `INSUFFICIENT_DATA` handling.
- **Explainable Recommendations:** Transparent `BUY NOW`, `WAIT`, or `INSUFFICIENT DATA` decisions with explicit reasoning and uncertainty suppression.
- **User Accounts, Watchlists & In-App Price Alerts:** JWT authentication, bcrypt password hashing, personal watchlists with editable target prices, and automatic price-drop alerts.
- **User-Submitted Observations & CSV Import:** Authenticated users can record real observed prices or bulk-import historical CSV/JSON files through the dashboard or CLI.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, React Router, Axios, Vitest
- **Backend:** Python 3.13, FastAPI, Pydantic v2, SQLAlchemy 2.x, SQLite, httpx, PyJWT, Passlib/bcrypt
- **ML & Matching:** Pandas, NumPy, RapidFuzz, Scikit-learn, joblib

## Exact Setup & Run Commands

### 1. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and add `QUICKCOMMERCE_API_KEY` (you get 100 free credits with no credit card at https://quickcommerceapi.com/auth/signup) to activate live search and item pricing across Amazon India, Flipkart, Blinkit, Zepto, Swiggy Instamart, and Croma item lookup. Without keys, unconfigured connectors report `PENDING_APPROVAL` and you can still record or import observations.

### 2. Backend Setup & Startup

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
backend/.venv/bin/uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

FastAPI interactive docs will be available at `http://127.0.0.1:8000/docs`.

### 3. Frontend Setup & Startup (in a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 4. Running Automated Tests

```bash
# Backend, ML, Matching, and End-to-End API Journey tests
backend/.venv/bin/python -m pytest -v backend/tests

# Frontend TypeScript check, production build, and Vitest suite
cd frontend && npm run build && npm test
```

## Documentation Index

- [Setup Guide](docs/SETUP.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Retailer Data Sources & Compliance](docs/DATA_SOURCES.md)
- [ML & Recommendation Methodology](docs/ML_METHODOLOGY.md)
- [Team Tasks Breakdown](docs/TEAM_TASKS.md)
