import {
  AlertTriangle,
  ArrowLeft,
  BellPlus,
  BrainCircuit,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react'
import React, { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PriceHistoryChart } from '../charts/PriceHistoryChart'
import { DecisionBadge, formatINR, IntegrationBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  api,
  ForecastOut,
  OffersComparison,
  ProductAnalytics,
  ProductDetail,
  ProductHistory,
  RecommendationOut,
} from '../services/api'

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const productId = Number(id)
  const { user } = useAuth()

  const [detail, setDetail] = useState<ProductDetail | null>(null)
  const [comparison, setComparison] = useState<OffersComparison | null>(null)
  const [history, setHistory] = useState<ProductHistory | null>(null)
  const [analytics, setAnalytics] = useState<ProductAnalytics | null>(null)
  const [forecast, setForecast] = useState<ForecastOut | null>(null)
  const [recommendation, setRecommendation] = useState<RecommendationOut | null>(null)
  const [days, setDays] = useState<number | undefined>(30)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [targetPrice, setTargetPrice] = useState('')
  const [watchlistMsg, setWatchlistMsg] = useState<string | null>(null)
  const [retraining, setRetraining] = useState(false)

  const loadAll = useCallback(async () => {
    if (!productId || Number.isNaN(productId)) {
      setError('Invalid product ID.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [d, comp, hist, ana, pred, rec] = await Promise.all([
        api.getProductDetail(productId),
        api.getProductOffers(productId),
        api.getProductHistory(productId, days),
        api.getProductAnalytics(productId),
        api.getProductPrediction(productId),
        api.getProductRecommendation(productId),
      ])
      setDetail(d)
      setComparison(comp)
      setHistory(hist)
      setAnalytics(ana)
      setForecast(pred)
      setRecommendation(rec)
      if (!targetPrice && comp.cheapest_offer?.price) {
        setTargetPrice(String(Math.round(comp.cheapest_offer.price * 0.95)))
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg || 'Failed to load product intelligence.')
    } finally {
      setLoading(false)
    }
  }, [productId, days])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleHistoryPeriod = async (nextDays: number | undefined) => {
    setDays(nextDays)
    try {
      const hist = await api.getProductHistory(productId, nextDays)
      setHistory(hist)
    } catch {
      // handled by existing state
    }
  }

  const handleAddWatchlist = async (e: React.FormEvent) => {
    e.preventDefault()
    setWatchlistMsg(null)
    const numericTarget = Number(targetPrice)
    if (!numericTarget || numericTarget <= 0) {
      setWatchlistMsg('Enter a valid target price greater than ₹0.')
      return
    }
    try {
      await api.addToWatchlist(productId, numericTarget)
      setWatchlistMsg(`Added to watchlist with target ${formatINR(numericTarget)}.`)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setWatchlistMsg(msg || 'Please sign in to save products to your watchlist.')
    }
  }

  const handleRetrain = async () => {
    setRetraining(true)
    try {
      const [pred, rec] = await Promise.all([
        api.getProductPrediction(productId, true),
        api.getProductRecommendation(productId),
      ])
      setForecast(pred)
      setRecommendation(rec)
    } finally {
      setRetraining(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    )
  }

  if (error || !detail || !comparison) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
        <p className="font-bold">{error || 'Product not found'}</p>
        <Link to="/search" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold underline">
          <ArrowLeft className="h-4 w-4" /> Back to search
        </Link>
      </div>
    )
  }

  const allOffers = [
    ...(comparison.cheapest_offer ? [comparison.cheapest_offer] : []),
    ...comparison.other_offers,
  ]

  return (
    <div className="space-y-6 pb-16">
      <Link to="/search" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Back to search results
      </Link>

      {/* Product Header + Watchlist */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex flex-col gap-5 sm:flex-row">
            <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-100">
              {detail.image_url ? (
                <img src={detail.image_url} alt={detail.canonical_name} className="h-full w-full object-contain" />
              ) : (
                <span className="text-xs font-bold text-slate-400">NO IMAGE</span>
              )}
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {detail.brand && (
                  <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                    {detail.brand}
                  </span>
                )}
                {detail.category && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    {detail.category}
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{detail.canonical_name}</h1>
              {detail.variant && <p className="mt-1 text-sm text-slate-600">Variant: {detail.variant}</p>}

              {comparison.cheapest_offer ? (
                <div className="mt-4 flex flex-wrap items-baseline gap-4 rounded-xl bg-emerald-50 p-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                      Lowest Available Verified Offer
                    </div>
                    <div className="text-3xl font-extrabold text-emerald-800">
                      {formatINR(comparison.cheapest_offer.price)}
                    </div>
                  </div>
                  <div className="text-sm text-emerald-900">
                    on <span className="font-bold">{comparison.cheapest_offer.retailer_display_name}</span>
                    {comparison.price_spread !== null && comparison.price_spread > 0 && (
                      <span className="ml-2 text-xs text-emerald-700">
                        (saves up to {formatINR(comparison.price_spread)})
                      </span>
                    )}
                  </div>
                  <a
                    href={comparison.cheapest_offer.product_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Visit Store <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No verified priced offers available yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Watchlist & Target Price Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <BellPlus className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-bold text-slate-900">Track & Set Target Price</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Receive an in-app alert whenever a verified observation drops to or below your target price.
          </p>

          {user ? (
            <form onSubmit={handleAddWatchlist} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Target Price (INR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Save to Watchlist
              </button>
              {watchlistMsg && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {watchlistMsg}
                </p>
              )}
            </form>
          ) : (
            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
              <Link to="/auth" className="font-bold text-brand-600 underline">
                Sign in or create a free account
              </Link>{' '}
              to add this product to your watchlist and configure target-price alerts.
            </div>
          )}
        </div>
      </div>

      {/* Recommendation + ML Forecast */}
      <div className="grid gap-6 lg:grid-cols-2">
        {recommendation && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">Explainable Buy / Wait Recommendation</h2>
              <DecisionBadge decision={recommendation.decision} />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{recommendation.explanation}</p>
            <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                <div className="text-slate-500">Observed Points</div>
                <div className="font-bold text-slate-900">{recommendation.observations_used}</div>
              </div>
              <div>
                <div className="text-slate-500">Lowest Recorded</div>
                <div className="font-bold text-slate-900">{formatINR(recommendation.lowest_observed_price)}</div>
              </div>
              <div>
                <div className="text-slate-500">Model Test MAE</div>
                <div className="font-bold text-slate-900">
                  {recommendation.model_mae !== null ? formatINR(recommendation.model_mae) : '—'}
                </div>
              </div>
            </div>
          </div>
        )}

        {forecast && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-5 w-5 text-brand-600" />
                <h2 className="text-base font-bold text-slate-900">ML Price Forecasting</h2>
              </div>
              <button
                type="button"
                onClick={handleRetrain}
                disabled={retraining}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
                Re-evaluate
              </button>
            </div>

            {forecast.status === 'INSUFFICIENT_DATA' ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Forecast Suppressed (Insufficient Data)</p>
                  <p className="mt-1">{forecast.message}</p>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-brand-50 p-4">
                  <div>
                    <div className="text-xs font-semibold text-brand-700">
                      Next-Step Predicted Price ({forecast.selected_model})
                    </div>
                    <div className="text-2xl font-extrabold text-brand-900">{formatINR(forecast.predicted_price)}</div>
                  </div>
                  <div className="text-right text-xs text-brand-800">
                    <div>MAE: {formatINR(forecast.mae)} • RMSE: {formatINR(forecast.rmse)}</div>
                    <div>Baseline MAE: {formatINR(forecast.baseline_mae)}</div>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{forecast.message}</p>
                {forecast.model_evaluations.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5">Model</th>
                          <th className="py-1.5">MAE</th>
                          <th className="py-1.5">RMSE</th>
                          <th className="py-1.5">Train / Test</th>
                        </tr>
                      </thead>
                      <tbody>
                        {forecast.model_evaluations.map((ev) => (
                          <tr key={ev.model_name} className="border-b border-slate-100">
                            <td className="py-1.5 font-medium text-slate-800">{ev.model_name}</td>
                            <td className="py-1.5">{formatINR(ev.mae)}</td>
                            <td className="py-1.5">{formatINR(ev.rmse)}</td>
                            <td className="py-1.5">
                              {ev.train_samples} / {ev.test_samples}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Historical Stats + Chart */}
      {analytics && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">Lowest Ever</div>
            <div className="mt-1 text-base font-bold text-emerald-700">{formatINR(analytics.lowest_price)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">Highest Ever</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.highest_price)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">All-Time Avg</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.average_price)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">7-Day Avg</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.avg_7d)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">30-Day Avg</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.avg_30d)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">90-Day Avg</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.avg_90d)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">Volatility (SD)</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.volatility_std)}</div>
          </div>
        </div>
      )}

      {history && (
        <PriceHistoryChart
          points={history.points}
          retailers={history.retailers}
          lowestPrice={analytics?.lowest_price ?? null}
          currentPrice={comparison.cheapest_offer?.price ?? null}
          selectedDays={days}
          onSelectDays={handleHistoryPeriod}
        />
      )}

      {/* Cross-Retailer Offer Comparison Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Verified Retailer Offer Comparison</h2>
        <p className="mt-1 text-xs text-slate-500">{comparison.coverage_note}</p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5">Retailer</th>
                <th className="py-2.5">Price</th>
                <th className="py-2.5">Verified MRP</th>
                <th className="py-2.5">Delivery</th>
                <th className="py-2.5">Final Price</th>
                <th className="py-2.5">Availability</th>
                <th className="py-2.5">Source & Checked</th>
                <th className="py-2.5 text-right">Link</th>
              </tr>
            </thead>
            <tbody>
              {allOffers.map((offer) => (
                <tr key={offer.listing_id} className="border-b border-slate-100">
                  <td className="py-3 font-semibold text-slate-900">{offer.retailer_display_name}</td>
                  <td className="py-3 font-bold text-slate-900">{formatINR(offer.price)}</td>
                  <td className="py-3 text-slate-500">
                    {offer.mrp ? (
                      <span>
                        {formatINR(offer.mrp)}
                        {offer.discount_pct ? ` (-${offer.discount_pct}%)` : ''}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 text-slate-500">
                    {offer.delivery_charge !== null ? formatINR(offer.delivery_charge) : 'Unknown'}
                  </td>
                  <td className="py-3 font-bold text-emerald-700">{formatINR(offer.final_price)}</td>
                  <td className="py-3 capitalize text-slate-700">{offer.availability.replace('_', ' ')}</td>
                  <td className="py-3 text-xs text-slate-500">
                    <div>{offer.source}</div>
                    <div>{new Date(offer.last_checked_at).toLocaleString('en-IN')}</div>
                  </td>
                  <td className="py-3 text-right">
                    <a
                      href={offer.product_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-brand-600 hover:bg-brand-50"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {comparison.unavailable_retailers.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Platforms Without Live Coverage for This Product
            </h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {comparison.unavailable_retailers.map((u) => (
                <div key={u.retailer} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-medium text-slate-700">{u.display_name}</span>
                  <IntegrationBadge status={u.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
