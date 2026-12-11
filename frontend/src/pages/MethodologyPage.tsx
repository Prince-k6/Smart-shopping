export function MethodologyPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-slate-900">Methodology & Data Integrity</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          PriceLens India is built around strict zero-fabrication principles: every offer, chart point, ML
          evaluation metric, and recommendation is derived exclusively from verified API responses or
          explicitly user-submitted observations persisted in SQLite.
        </p>
      </div>

      <div className="space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">1. Four-Stage Product Matching</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
            <li>
              <strong>Stage 1 (Normalization):</strong> Lowercasing, punctuation cleanup, brand alias mapping
              (e.g. iPhone → Apple, Galaxy → Samsung), and unit normalization (256 GB → 256gb, 1 TB → 1024gb,
              1 kg → 1000g).
            </li>
            <li>
              <strong>Stage 2 (Attribute Extraction):</strong> Rule-based extraction of brand, model number,
              generation tokens, RAM, storage capacity, pack size, color, variant tier (Pro, Pro Max, Plus, Ultra,
              FE, Lite, Mini), and GTIN when present.
            </li>
            <li>
              <strong>Stage 3 (Hybrid Scoring):</strong> Combines RapidFuzz token-sort/token-set ratios, TF-IDF
              cosine similarity, and attribute agreement scoring.
            </li>
            <li>
              <strong>Stage 4 (Variant Safety Validation):</strong> Hard-rejects merges when storage, RAM,
              variant tier, generation, brand, or pack size conflict. Ambiguous matches remain unmatched rather
              than forcing an incorrect comparison.
            </li>
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">2. Append-Only Historical Price Collection</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Each observation is appended to the <code>price_observations</code> table with its source,
            availability, optional delivery charge, location, and timestamp. Existing observations are never
            overwritten, and identical collection events are deduplicated via unique event hashes.
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">3. ML Forecasting & Chronological Evaluation</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            When at least 10 valid historical observations exist, lagged features (<code>lag_1</code>,{' '}
            <code>lag_2</code>, <code>lag_3</code>, <code>lag_7</code>), strictly past rolling averages/volatility,
            and calendar features are built without future leakage. Models are evaluated on a chronological
            train/test split using MAE and RMSE against a 7-point Moving Average baseline, comparing Linear
            Regression and Random Forest Regressor (when ≥15 training rows exist). Models are persisted locally
            with <code>joblib</code> and retrained only when ≥5 new observations arrive.
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">4. Recommendation Rules & Known Limitations</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
            <li>
              <strong>INSUFFICIENT DATA:</strong> Returned whenever fewer than 5 observations exist or when ML
              forecast error (MAE) exceeds 18% of current price.
            </li>
            <li>
              <strong>BUY NOW:</strong> Current verified price is within 3% of the historical low and at/below
              recent averages without a statistically meaningful forecasted drop, or ≥3% below the 30-day average.
            </li>
            <li>
              <strong>WAIT:</strong> Current price is ≥5% above the 30-day average or the evaluated ML model
              predicts a decline larger than its test MAE.
            </li>
            <li>
              <strong>Platform Access & Credit Governance:</strong> When <code>QUICKCOMMERCE_API_KEY</code> is
              configured, all six target platforms (Amazon India, Flipkart, Blinkit, Zepto, Swiggy Instamart, and Croma
              URL lookup) are <code>ACTIVE</code> via QuickCommerceAPI, backed by a 12-hour SQLite{' '}
              <code>SearchCache</code> to avoid duplicate credit consumption. Without keys, connectors honestly report{' '}
              <code>PENDING_APPROVAL</code> or <code>UNAVAILABLE</code> rather than scraping or fabricating data.
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}
